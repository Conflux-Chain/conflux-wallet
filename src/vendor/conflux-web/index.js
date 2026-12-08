import {
  Conflux,
  PrivateKeyAccount,
  Drip,
  format,
  address,
} from 'js-conflux-sdk/dist/js-conflux-sdk.umd.min.js'
import config from '../../config'
import { decryptPqAccount, isPqPrivateKey } from './pq'

const compiledContract = require('./FC.json')
const abi = compiledContract.abi
const cfx = new Conflux({
  url: config.rpcUrl,
  networkId: config.networkId,
})

// Keep the existing Account import name for the login and keystore flows.
const Account = PrivateKeyAccount

export function formatCoreAddress(value, networkId = cfx.networkId) {
  const input = value.trim()
  // The SDK formatter can re-encode an address from another network. Reject it
  // before formatting so a pasted mainnet/testnet address cannot change networks.
  if (input.includes(':') && address.decodeCfxAddress(input).netId !== networkId) {
    throw new Error(`Address must belong to Core network ${networkId}`)
  }
  return format.address(input, networkId)
}

export function getSigningAccount(privateKey, client = cfx) {
  if (isPqPrivateKey(privateKey)) throw new Error('This operation requires a legacy ECDSA account')
  const account = new PrivateKeyAccount(privateKey, client.networkId)
  return client.wallet.has(account.address)
    ? client.wallet.get(account.address)
    : client.wallet.addPrivateKey(privateKey)
}

export function decryptAccount(keystore, password) {
  const data = typeof keystore === 'string' ? JSON.parse(keystore) : keystore
  return data.type === 'conflux-pq'
    ? decryptPqAccount(data, password, cfx.networkId)
    : Account.decrypt(data, password, cfx.networkId)
}

export { abi, cfx, Account, Drip }
