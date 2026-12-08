// Runtime crypto stays in Noble. This small boundary lets the legacy TS 3.x
// checker avoid parsing Noble's TS 5.x declarations; compatibility is tested.
declare const mlDsa44: {
  keygen(seed?: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array }
  sign(message: Uint8Array, secretKey: Uint8Array): Uint8Array
  verify(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array): boolean
}
export { mlDsa44 as ml_dsa44 }
export function keccak_256(message: Uint8Array): Uint8Array
export function bytesToHex(bytes: Uint8Array): string
export function hexToBytes(hex: string): Uint8Array
export function concatBytes(...arrays: Uint8Array[]): Uint8Array
export function randomBytes(length: number): Uint8Array
