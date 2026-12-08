/* global globalThis */
// Wire format and address derivation follow conflux-rust pq-signatures-poc,
// commit 8d264dc6795fa26c43df087deb1524df1a21d153.
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesToHex, hexToBytes, concatBytes, randomBytes } from '@noble/hashes/utils.js'
import { address as coreAddress } from 'js-conflux-sdk/dist/js-conflux-sdk.umd.min.js'
import { encode, decode } from 'rlp'
import BigNumber from 'bignumber.js'

export const PQ_SCHEME = 'ML-DSA-44'
export const PQ_PRIVATE_KEY_PREFIX = 'pq:ml-dsa-44:'
export const PQ_AUTH_BYTES = 1312 + 2420
const PREFIX = new Uint8Array([0x63, 0x66, 0x78, 0x02])
const KDF_ITERATIONS = 310000
const text = value => new TextEncoder().encode(value)
const hex = bytes => `0x${bytesToHex(bytes)}`
const unhex = value => hexToBytes(value.replace(/^0x/, ''))

export function isPqPrivateKey(privateKey) {
  return typeof privateKey === 'string' && privateKey.startsWith(PQ_PRIVATE_KEY_PREFIX)
}

export function pqAddress(publicKey, networkId) {
  if (publicKey.length !== 1312) throw new Error('Invalid ML-DSA-44 public key')
  const raw = keccak_256(concatBytes(new Uint8Array([1]), publicKey)).slice(12)
  raw[0] = (raw[0] & 0x0f) | 0x10
  return coreAddress.encodeCfxAddress(hex(raw), networkId)
}

export function createPqAccount(networkId, seed = randomBytes(32)) {
  if (seed.length !== 32) throw new Error('ML-DSA-44 seed must be 32 bytes')
  seed = new Uint8Array(seed)
  const { publicKey, secretKey } = ml_dsa44.keygen(seed)
  // Re-derive the expanded key only while signing, rather than keeping it in Redux.
  secretKey.fill(0)
  return {
    address: pqAddress(publicKey, networkId),
    publicKey: hex(publicKey),
    privateKey: PQ_PRIVATE_KEY_PREFIX + hex(seed),
    encrypt: password => encryptPqAccount(seed, publicKey, networkId, password),
  }
}

export function pqAccountFromPrivateKey(privateKey, networkId) {
  if (!isPqPrivateKey(privateKey)) throw new Error('Expected an ML-DSA-44 private seed')
  return createPqAccount(networkId, unhex(privateKey.slice(PQ_PRIVATE_KEY_PREFIX.length)))
}

function additionalData(store) {
  return text(`conflux-pq:1:${store.scheme}:${store.networkId}:${store.address}:${store.publicKey}`)
}

async function encryptionKey(password, salt, iterations) {
  if (!globalThis.crypto || !globalThis.crypto.subtle)
    throw new Error('Web Crypto requires localhost or HTTPS')
  const baseKey = await globalThis.crypto.subtle.importKey('raw', text(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

export async function encryptPqAccount(seed, publicKey, networkId, password) {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const store = {
    type: 'conflux-pq',
    version: 1,
    scheme: PQ_SCHEME,
    networkId,
    address: pqAddress(publicKey, networkId),
    publicKey: hex(publicKey),
  }
  const key = await encryptionKey(password, salt, KDF_ITERATIONS)
  const encrypted = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: additionalData(store) },
    key,
    seed
  )
  return {
    ...store,
    crypto: {
      cipher: 'aes-256-gcm',
      ciphertext: hex(new Uint8Array(encrypted)),
      iv: hex(iv),
      kdf: 'pbkdf2',
      kdfparams: { salt: hex(salt), c: KDF_ITERATIONS, dklen: 32, prf: 'hmac-sha256' },
    },
  }
}

export async function decryptPqAccount(store, password, networkId) {
  const params = store.crypto && store.crypto.kdfparams
  if (
    store.type !== 'conflux-pq' ||
    store.version !== 1 ||
    store.scheme !== PQ_SCHEME ||
    store.networkId !== networkId ||
    !params ||
    store.crypto.cipher !== 'aes-256-gcm' ||
    store.crypto.kdf !== 'pbkdf2' ||
    params.prf !== 'hmac-sha256' ||
    params.dklen !== 32 ||
    !Number.isSafeInteger(params.c) ||
    params.c < KDF_ITERATIONS ||
    params.c > 1000000
  ) {
    throw new Error('Unsupported PQ keystore or incorrect network')
  }
  const salt = unhex(params.salt)
  const iv = unhex(store.crypto.iv)
  const encrypted = unhex(store.crypto.ciphertext)
  if (salt.length !== 16 || iv.length !== 12 || encrypted.length !== 48)
    throw new Error('Invalid PQ keystore')
  const key = await encryptionKey(password, salt, params.c)
  const seed = new Uint8Array(
    await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: additionalData(store) },
      key,
      encrypted
    )
  )
  try {
    const account = createPqAccount(networkId, seed)
    if (account.address !== store.address || account.publicKey !== store.publicKey)
      throw new Error('PQ keystore address mismatch')
    return account
  } finally {
    seed.fill(0)
  }
}

// Worst-case nonzero-byte prices cover any randomized signature. CIP-130
// requires 100 gas of limit per authentication byte until align_evm activates.
export function pqGasLimit(estimatedGas) {
  return BigNumber.maximum(
    new BigNumber(estimatedGas).plus(16 * PQ_AUTH_BYTES + 12000),
    new BigNumber(estimatedGas).plus(40 * PQ_AUTH_BYTES),
    100 * PQ_AUTH_BYTES
  ).toFixed(0)
}

function integer(value) {
  const n = new BigNumber(value.toString())
  if (!n.isFinite() || !n.isInteger() || n.isNegative())
    throw new Error('Invalid transaction integer')
  let encoded = n.toString(16)
  if (n.isZero()) return Buffer.alloc(0)
  if (encoded.length % 2) encoded = '0' + encoded
  return Buffer.from(encoded, 'hex')
}

export function pqTransactionFields(tx) {
  const decoded = coreAddress.decodeCfxAddress(tx.to)
  if (decoded.netId !== Number(tx.chainId))
    throw new Error('Recipient network does not match transaction chain')
  return [tx.nonce, tx.maxPriorityFeePerGas, tx.maxFeePerGas, tx.gas]
    .map(integer)
    .concat([
      Buffer.from(decoded.hexAddress),
      integer(tx.value),
      integer(tx.storageLimit),
      integer(tx.epochHeight),
      integer(tx.chainId),
      Buffer.alloc(0),
      [],
    ])
}

export function pqSigningDigest(fields) {
  return keccak_256(concatBytes(PREFIX, encode(fields)))
}

export function signPqTransaction(tx, privateKey) {
  const seed = unhex(privateKey.slice(PQ_PRIVATE_KEY_PREFIX.length))
  if (!isPqPrivateKey(privateKey) || seed.length !== 32) throw new Error('Invalid PQ signing seed')
  const { publicKey, secretKey } = ml_dsa44.keygen(seed)
  seed.fill(0)
  try {
    if (tx.from.toLowerCase() !== pqAddress(publicKey, Number(tx.chainId)).toLowerCase())
      throw new Error('PQ signer does not match sender')
    if (new BigNumber(tx.gas).isLessThan(100 * PQ_AUTH_BYTES))
      throw new Error('Insufficient PQ gas limit')
    const fields = pqTransactionFields(tx)
    const digest = pqSigningDigest(fields)
    const signature = ml_dsa44.sign(digest, secretKey)
    if (!ml_dsa44.verify(signature, digest, publicKey))
      throw new Error('PQ signature verification failed')
    return hex(
      concatBytes(
        PREFIX,
        encode([fields, [Buffer.from([1]), Buffer.from(publicKey), Buffer.from(signature)]])
      )
    )
  } finally {
    secretKey.fill(0)
  }
}

// Also used to verify the Rust branch's integration vectors and node responses.
export function inspectPqTransaction(raw) {
  const bytes = unhex(raw)
  if (bytesToHex(bytes.slice(0, 4)) !== bytesToHex(PREFIX))
    throw new Error('Expected a Core CIP-1559 transaction')
  const [fields, signature] = decode(Buffer.from(bytes.slice(4)))
  if (!Array.isArray(signature) || signature.length !== 3 || signature[0].toString('hex') !== '01')
    throw new Error('Unsupported PQ signature')
  return {
    fields,
    publicKey: signature[1],
    signature: signature[2],
    digest: pqSigningDigest(fields),
    hash: hex(keccak_256(bytes)),
    valid: ml_dsa44.verify(signature[2], pqSigningDigest(fields), signature[1]),
  }
}
