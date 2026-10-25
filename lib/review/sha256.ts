/**
 * SHA-256 in plain TypeScript (FIPS 180-4), for the ids derived from secrets (review ids, walkthrough
 * versions) in code that view modules import: node:crypto would drag a 130 KB polyfill into every
 * client bundle that touches them. test/sha256.test.ts checks it against node:crypto.
 */
const BLOCK_BYTES = 64;
const LENGTH_BYTES = 8;
const WORD_BITS = 32;
const HEX_PAD = 8;

/** The first 32 bits of the fractional parts of the cube roots of the first 64 primes. */
const ROUND_CONSTANTS = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** The first 32 bits of the fractional parts of the square roots of the first 8 primes. */
const INITIAL_HASH = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);

const rotateRight = (value: number, bits: number) => (value >>> bits) | (value << (WORD_BITS - bits));

/** The message, a 0x80 byte, zeros, and the bit length as a 64 bit big-endian number, in whole blocks. */
function padded(message: Uint8Array): Uint8Array {
  const blocks = Math.ceil((message.length + 1 + LENGTH_BYTES) / BLOCK_BYTES);
  const out = new Uint8Array(blocks * BLOCK_BYTES);
  out.set(message);
  out[message.length] = 0x80;
  const view = new DataView(out.buffer);
  const bitLength = BigInt(message.length) * 8n;
  view.setBigUint64(out.length - LENGTH_BYTES, bitLength);
  return out;
}

function compress(state: Uint32Array, block: DataView, offset: number, schedule: Uint32Array): Uint32Array {
  for (let index = 0; index < 16; index += 1) schedule[index] = block.getUint32(offset + index * 4);
  for (let index = 16; index < 64; index += 1) {
    const w15 = schedule[index - 15]!;
    const w2 = schedule[index - 2]!;
    const s0 = rotateRight(w15, 7) ^ rotateRight(w15, 18) ^ (w15 >>> 3);
    const s1 = rotateRight(w2, 17) ^ rotateRight(w2, 19) ^ (w2 >>> 10);
    schedule[index] = (schedule[index - 16]! + s0 + schedule[index - 7]! + s1) >>> 0;
  }
  let [a, b, c, d, e, f, g, h] = state as unknown as [number, number, number, number, number, number, number, number];
  for (let index = 0; index < 64; index += 1) {
    const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
    const choose = (e & f) ^ (~e & g);
    const temp1 = (h + s1 + choose + ROUND_CONSTANTS[index]! + schedule[index]!) >>> 0;
    const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const temp2 = (s0 + majority) >>> 0;
    h = g;
    g = f;
    f = e;
    e = (d + temp1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (temp1 + temp2) >>> 0;
  }
  return new Uint32Array([state[0]! + a, state[1]! + b, state[2]! + c, state[3]! + d, state[4]! + e, state[5]! + f, state[6]! + g, state[7]! + h]);
}

/** The SHA-256 of the text (UTF-8) as 64 lower case hex characters, the same as node:crypto's. */
export function sha256Hex(text: string): string {
  const message = padded(new TextEncoder().encode(text));
  const view = new DataView(message.buffer);
  const schedule = new Uint32Array(64);
  const offsets = Array.from({ length: message.length / BLOCK_BYTES }, (_, index) => index * BLOCK_BYTES);
  const state = offsets.reduce<Uint32Array>((current, offset) => compress(current, view, offset, schedule), INITIAL_HASH);
  return [...state].map((word) => (word >>> 0).toString(16).padStart(HEX_PAD, "0")).join("");
}
