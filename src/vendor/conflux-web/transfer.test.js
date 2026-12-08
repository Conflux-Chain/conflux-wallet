import { webcrypto } from 'crypto'
import { TextEncoder, TextDecoder } from 'util'
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder
Object.defineProperty(global, 'crypto', { value: webcrypto, configurable: true })
const { Account, cfx, formatCoreAddress, getSigningAccount, decryptAccount } = require('./index')
const { estimateCfxTransfer, getTransferCostInCFX, sendCfxTransfer } = require('./transfer')

const privateKey = `0x${'01'.repeat(32)}` // Public test fixture; never funded or broadcast.
const account = new Account(privateKey, 8888)
const recipient = formatCoreAddress('0x1000000000000000000000000000000000000001')

afterEach(() => cfx.wallet.clear())

function mockClient() {
  return {
    networkId: 8888,
    wallet: cfx.wallet,
    estimateGasAndCollateral: jest.fn().mockResolvedValue({
      gasUsed: BigInt(21000),
      gasLimit: BigInt(36000),
      storageCollateralized: BigInt(64),
    }),
    cfx: { populateAndSignTransaction: jest.fn().mockResolvedValue('0x1234') },
    sendRawTransaction: jest.fn().mockResolvedValue('0xtransactionHash'),
  }
}

it('uses SDK 2.7.1 and base32 addresses for the configured Core network', () => {
  expect(cfx.version).toBe('2.7.1')
  expect(account.address).toMatch(/^net8888:/)
  expect(formatCoreAddress(account.address.toUpperCase())).toBe(account.address)
  expect(formatCoreAddress('0x1000000000000000000000000000000000000001')).toBe(recipient)
})

it('rejects wrong-network addresses instead of silently re-encoding them', () => {
  expect(() => formatCoreAddress(new Account(privateKey, 1029).address)).toThrow(/8888/)
  expect(() => formatCoreAddress(new Account(privateKey, 1).address)).toThrow(/8888/)
  expect(() => formatCoreAddress('not-an-address')).toThrow()
})

it('imports object and JSON keystores with the Core base32 address', () => {
  const keystore = account.encrypt('test-password-123')
  expect(decryptAccount(keystore, 'test-password-123').address).toBe(account.address)
  expect(decryptAccount(JSON.stringify(keystore), 'test-password-123').privateKey).toBe(privateKey)
  expect(() => decryptAccount(keystore, 'wrong-password')).toThrow()
})

it('reuses a registered local signing account', () => {
  const first = getSigningAccount(privateKey)
  expect(getSigningAccount(privateKey)).toBe(first)
  expect(cfx.wallet.size).toBe(1)
})

it('estimates the exact CFX value and uses the RPC gas limit and collateral', async () => {
  const client = mockClient()
  const tx = await estimateCfxTransfer(
    { from: account.address, to: recipient, amount: '0.000000001234567890', gasPrice: '1.5' },
    client
  )
  expect(client.estimateGasAndCollateral).toHaveBeenCalledWith({
    from: account.address,
    to: recipient,
    value: '1234567890',
    gasPrice: '1500000000',
  })
  expect(tx.gas).toBe('36000')
  expect(tx.storageLimit).toBe('64')
  expect(getTransferCostInCFX(tx).toString()).toBe('0.062554')
})

it('estimates before local signing, then broadcasts only the signed raw transaction', async () => {
  const client = mockClient()
  const calls = []
  client.estimateGasAndCollateral.mockImplementation(async () => {
    calls.push('estimate')
    return { gasLimit: BigInt(36000), storageCollateralized: BigInt(64) }
  })
  client.cfx.populateAndSignTransaction.mockImplementation(async tx => {
    calls.push('sign')
    expect(tx).toMatchObject({ from: account.address, gas: '36000', storageLimit: '64' })
    expect(client.wallet.has(account.address)).toBe(true)
    return '0xsigned'
  })
  client.sendRawTransaction.mockImplementation(async raw => {
    calls.push('broadcast')
    expect(raw).toBe('0xsigned')
    return '0xhash'
  })
  await expect(
    sendCfxTransfer({ privateKey, to: recipient, amount: '1', gasPrice: '10' }, client)
  ).resolves.toBe('0xhash')
  expect(calls).toEqual(['estimate', 'sign', 'broadcast'])
})

it('does not sign or broadcast when estimation fails', async () => {
  const client = mockClient()
  client.estimateGasAndCollateral.mockRejectedValue(new Error('RPC estimate failed'))
  await expect(
    sendCfxTransfer({ privateKey, to: recipient, amount: '1', gasPrice: '10' }, client)
  ).rejects.toThrow('RPC estimate failed')
  expect(client.cfx.populateAndSignTransaction).not.toHaveBeenCalled()
  expect(client.sendRawTransaction).not.toHaveBeenCalled()
})

it('rejects invalid amounts and gas limits before broadcasting', async () => {
  const client = mockClient()
  await expect(
    sendCfxTransfer({ privateKey, to: recipient, amount: '-1', gasPrice: '10' }, client)
  ).rejects.toThrow('amount')
  client.estimateGasAndCollateral.mockResolvedValue({
    gasLimit: BigInt(0),
    storageCollateralized: BigInt(0),
  })
  await expect(
    sendCfxTransfer({ privateKey, to: recipient, amount: '1', gasPrice: '10' }, client)
  ).rejects.toThrow('invalid gas')
  expect(client.sendRawTransaction).not.toHaveBeenCalled()
})

it.each([0, 2])(
  'signs a type %s Core transaction offline using the configured chain',
  async type => {
    const fees =
      type === 2
        ? { maxFeePerGas: '10000000000', maxPriorityFeePerGas: '1000000000' }
        : { gasPrice: '10000000000' }
    const signed = await account.signTransaction({
      type,
      ...fees,
      nonce: 0,
      gas: '36000',
      storageLimit: '64',
      value: '1',
      to: recipient,
      epochHeight: 100,
      chainId: 8888,
    })
    expect(signed.from).toBe(account.address)
    expect(signed.serialize()).toMatch(/^0x[0-9a-f]+$/)
  }
)

it('creates new random accounts with the Core base32 prefix', () => {
  expect(Account.random(undefined, 8888).address).toMatch(/^net8888:/)
})
