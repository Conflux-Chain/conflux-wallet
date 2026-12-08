import BigNumber from 'bignumber.js'
import { isPqPrivateKey, pqAccountFromPrivateKey, pqGasLimit, signPqTransaction } from './pq'
import { cfx, Drip, formatCoreAddress, getSigningAccount } from './index'

export async function estimateCfxTransfer(
  { from, to, amount, gasPrice, pq = false },
  client = cfx
) {
  const transaction = {
    from: formatCoreAddress(from, client.networkId),
    to: formatCoreAddress(to, client.networkId),
    value: Drip.fromCFX(amount).toString(),
    gasPrice: Drip.fromGDrip(gasPrice).toString(),
  }
  if (!new BigNumber(transaction.gasPrice).isGreaterThan(0)) {
    throw new Error('Gas price must be greater than zero')
  }
  const estimate = await client.estimateGasAndCollateral(transaction)
  const gas = new BigNumber(estimate.gasLimit.toString())
  const storage = new BigNumber(estimate.storageCollateralized.toString())
  if (
    !gas.isFinite() ||
    !gas.isInteger() ||
    !gas.isGreaterThan(0) ||
    !storage.isFinite() ||
    !storage.isInteger() ||
    storage.isLessThan(0)
  ) {
    throw new Error('RPC returned an invalid gas or storage estimate')
  }
  return {
    ...transaction,
    gas: pq ? pqGasLimit(gas.toFixed(0)) : gas.toFixed(0),
    storageLimit: storage.toFixed(0),
  }
}

export function getTransferCostInCFX(transaction) {
  const gasFee = new BigNumber(transaction.gas).multipliedBy(transaction.gasPrice)
  const storageFee = new BigNumber(transaction.storageLimit)
    .multipliedBy('1000000000000000000')
    .dividedBy(1024)
  return gasFee.plus(storageFee).dividedBy('1000000000000000000')
}

export async function sendCfxTransfer({ privateKey, to, amount, gasPrice }, client = cfx) {
  if (!new BigNumber(amount).isFinite() || !new BigNumber(amount).isGreaterThan(0)) {
    throw new Error('Transfer amount must be greater than zero')
  }
  const pq = isPqPrivateKey(privateKey)
  const account = pq
    ? pqAccountFromPrivateKey(privateKey, client.networkId)
    : getSigningAccount(privateKey, client)
  // Always estimate, including transfers to user accounts: SDK auto-population
  // otherwise shortcuts these to a fixed 21,000 gas and zero storage.
  const transaction = await estimateCfxTransfer(
    { from: account.address, to, amount, gasPrice, pq },
    client
  )
  // This fills nonce/chainId/epochHeight and signs locally with the wallet key.
  let rawTransaction
  if (pq) {
    // Only RPC population uses the SDK. PQ signing and wire encoding are local.
    const populated = await client.cfx.populateTransaction({ ...transaction, type: 2 })
    rawTransaction = signPqTransaction(populated, privateKey)
  } else {
    rawTransaction = await client.cfx.populateAndSignTransaction(transaction)
  }
  return client.sendRawTransaction(rawTransaction)
}
