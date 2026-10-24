/**
 * Password hashing with scrypt from node:crypto: memory hard, no native dependency. A stored hash
 * reads `scrypt$<N>$<r>$<p>$<salt>$<key>` (salt and key base64url), so the cost can rise later
 * without breaking older hashes.
 */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export interface ScryptParams {
  /** N, a power of two. */
  readonly cost: number;
  /** r */
  readonly blockSize: number;
  /** p */
  readonly parallelization: number;
}

/** OWASP's scrypt setting: N = 2^17, r = 8, p = 1 (128 MiB, about a quarter second). */
export const DEFAULT_SCRYPT_PARAMS: ScryptParams = { cost: 2 ** 17, blockSize: 8, parallelization: 1 };
/** Ceilings for hashes read back from the store, so a bad row cannot make one check eat the server. */
const MAX_COST = 2 ** 20;
const MAX_BLOCK_SIZE = 32;
const MAX_PARALLELIZATION = 16;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const SCHEME = "scrypt";
const SEPARATOR = "$";
/** scrypt needs 128 * N * r bytes; Node refuses anything above maxmem, so allow twice that. */
const MEMORY_FACTOR = 256;

const isPowerOfTwo = (value: number) => Number.isInteger(Math.log2(value));

const storedHashSchema = z.tuple([
  z.literal(SCHEME),
  z.coerce.number().int().min(2).max(MAX_COST).refine(isPowerOfTwo, "N must be a power of two"),
  z.coerce.number().int().min(1).max(MAX_BLOCK_SIZE),
  z.coerce.number().int().min(1).max(MAX_PARALLELIZATION),
  z.base64url().min(1),
  z.base64url().min(1),
]);

function derive(password: string, salt: Buffer, params: ScryptParams, keyBytes: number): Promise<Buffer> {
  const options = { N: params.cost, r: params.blockSize, p: params.parallelization, maxmem: MEMORY_FACTOR * params.cost * params.blockSize };
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, keyBytes, options, (error, key) => (error === null ? resolve(key) : reject(error)));
  });
}

export async function hashPassword(password: string, params: ScryptParams = DEFAULT_SCRYPT_PARAMS): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, params, KEY_BYTES);
  const parts = [SCHEME, params.cost, params.blockSize, params.parallelization, salt.toString("base64url"), key.toString("base64url")];
  return parts.join(SEPARATOR);
}

/** Throws on a stored hash that is not ours: a broken row is a bug to see, never a silent "wrong password". */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = storedHashSchema.safeParse(stored.split(SEPARATOR));
  if (!parsed.success) throw new Error("A stored password hash is not in the scrypt format");
  const [, cost, blockSize, parallelization, salt, key] = parsed.data;
  const expected = Buffer.from(key, "base64url");
  const given = await derive(password, Buffer.from(salt, "base64url"), { cost, blockSize, parallelization }, expected.byteLength);
  return timingSafeEqual(given, expected);
}

const DUMMY_PASSWORD = "coding-assessment timing filler";
const dummyHashes = new Map<string, Promise<string>>();

/**
 * A hash to check against when the email is unknown or has no password yet, so those answers take
 * as long as a wrong password and the timing gives nothing away. One per cost setting, made once.
 */
export function dummyHash(params: ScryptParams): Promise<string> {
  const key = `${params.cost}/${params.blockSize}/${params.parallelization}`;
  const cached = dummyHashes.get(key);
  if (cached !== undefined) return cached;
  const made = hashPassword(DUMMY_PASSWORD, params);
  dummyHashes.set(key, made);
  return made;
}
