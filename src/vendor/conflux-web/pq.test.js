import { webcrypto } from 'crypto'
import { TextEncoder, TextDecoder } from 'util'
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder
Object.defineProperty(global, 'crypto', { value: webcrypto, configurable: true })
const { ml_dsa44 } = require('@noble/post-quantum/ml-dsa.js')
const { address } = require('js-conflux-sdk/dist/js-conflux-sdk.umd.min.js')
const {
  createPqAccount,
  decryptPqAccount,
  pqAddress,
  pqGasLimit,
  signPqTransaction,
  inspectPqTransaction,
  PQ_PRIVATE_KEY_PREFIX,
} = require('./pq')
const { decryptAccount, cfx } = require('./index')
const { sendCfxTransfer, estimateCfxTransfer, getTransferCostInCFX } = require('./transfer')
const vector = require('./pq-vector.json')
const networkId = 8888
// Public, unfunded fixture seeds only; these are never used on chain.
const account = createPqAccount(networkId, new Uint8Array(32).fill(7))
const to = address.encodeCfxAddress('0x1000000000000000000000000000000000000001', networkId)

it('verifies the Rust branch Core vector, hash and sender with Noble ML-DSA-44', () => {
  const tx = inspectPqTransaction(vector.core.raw)
  expect(tx.valid).toBe(true)
  expect(tx.hash).toBe(vector.core.hash)
  expect(
    '0x' + address.decodeCfxAddress(pqAddress(tx.publicKey, 10)).hexAddress.toString('hex')
  ).toBe(vector.core.sender)
  expect(tx.publicKey.length).toBe(1312)
  expect(tx.signature.length).toBe(2420)
  const input = Buffer.from(vector.precompile_input.slice(2), 'hex')
  expect(
    ml_dsa44.verify(input.slice(32 + 1312), input.slice(0, 32), input.slice(32, 32 + 1312))
  ).toBe(true)
})

it('round-trips encrypted PQ backup and rejects wrong password, metadata tampering and network', async () => {
  const store = await account.encrypt('test-password-only')
  expect(JSON.stringify(store)).not.toContain(
    account.privateKey.slice(PQ_PRIVATE_KEY_PREFIX.length)
  )
  const restored = await decryptAccount(JSON.stringify(store), 'test-password-only')
  expect(restored.address).toBe(account.address)
  expect(restored.privateKey).toBe(account.privateKey)
  expect((await restored.encrypt('second-password')).address).toBe(account.address)
  await expect(decryptAccount(store, 'wrong')).rejects.toThrow()
  await expect(
    decryptPqAccount({ ...store, address: to }, 'test-password-only', networkId)
  ).rejects.toThrow()
  await expect(decryptPqAccount(store, 'test-password-only', 1)).rejects.toThrow('network')
})

it('keeps randomized key generation distinct and address derivation deterministic', () => {
  expect(createPqAccount(networkId).address).not.toBe(createPqAccount(networkId).address)
  expect(createPqAccount(networkId, new Uint8Array(32).fill(7)).address).toBe(account.address)
})

it('includes worst-case PQ authentication and CIP-130 gas in the fee estimate', async () => {
  const client = {
    networkId,
    estimateGasAndCollateral: jest
      .fn()
      .mockResolvedValue({ gasLimit: 21000, storageCollateralized: 0 }),
  }
  const tx = await estimateCfxTransfer(
    { from: account.address, to, amount: '1', gasPrice: '1', pq: true },
    client
  )
  expect(tx.gas).toBe('373200')
  expect(getTransferCostInCFX(tx).toFixed()).toBe('0.0003732')
  expect(pqGasLimit('500000')).toBe('649280')
})

function populated(tx) {
  return {
    ...tx,
    gasPrice: undefined,
    nonce: '3',
    epochHeight: '100',
    chainId: networkId,
    maxPriorityFeePerGas: tx.gasPrice,
    maxFeePerGas: tx.gasPrice,
  }
}

it('estimates before PQ signing, fills nonce and broadcasts a valid typed transaction', async () => {
  const order = []
  const client = {
    networkId,
    estimateGasAndCollateral: jest.fn(async () => {
      order.push('estimate')
      return { gasLimit: 21000, storageCollateralized: 0 }
    }),
    cfx: {
      populateTransaction: jest.fn(async tx => {
        order.push('populate')
        return populated(tx)
      }),
      populateAndSignTransaction: jest.fn(),
    },
    sendRawTransaction: jest.fn(async raw => {
      order.push('broadcast')
      const tx = inspectPqTransaction(raw)
      expect(tx.valid).toBe(true)
      expect(tx.fields[0].toString('hex')).toBe('03')
      expect(tx.fields[8].toString('hex')).toBe('22b8')
      expect(pqAddress(tx.publicKey, networkId)).toBe(account.address)
      return tx.hash
    }),
  }
  const hash = await sendCfxTransfer(
    { privateKey: account.privateKey, to, amount: '0.1', gasPrice: '1' },
    client
  )
  expect(hash).toMatch(/^0x[0-9a-f]{64}$/)
  expect(order).toEqual(['estimate', 'populate', 'broadcast'])
  expect(client.cfx.populateAndSignTransaction).not.toHaveBeenCalled()
})

it('never broadcasts when PQ estimation fails', async () => {
  const client = {
    networkId,
    estimateGasAndCollateral: jest.fn().mockRejectedValue(new Error('not funded')),
    cfx: { populateTransaction: jest.fn() },
    sendRawTransaction: jest.fn(),
  }
  await expect(
    sendCfxTransfer({ privateKey: account.privateKey, to, amount: '1', gasPrice: '1' }, client)
  ).rejects.toThrow('not funded')
  expect(client.cfx.populateTransaction).not.toHaveBeenCalled()
  expect(client.sendRawTransaction).not.toHaveBeenCalled()
})

it('rejects sender mismatch, wrong network and insufficient PQ gas before encoding', () => {
  const tx = populated({
    from: account.address,
    to,
    gas: '373200',
    storageLimit: '0',
    value: '1',
    gasPrice: '1000000000',
  })
  expect(() => signPqTransaction({ ...tx, from: to }, account.privateKey)).toThrow('sender')
  expect(() => signPqTransaction({ ...tx, chainId: 1 }, account.privateKey)).toThrow()
  expect(() => signPqTransaction({ ...tx, gas: '21000' }, account.privateKey)).toThrow('gas')
  const raw = signPqTransaction(tx, account.privateKey)
  expect(inspectPqTransaction(raw).valid).toBe(true)
  cfx.wallet.clear()
})
