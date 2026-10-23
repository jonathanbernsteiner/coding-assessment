import { z } from "zod";

const KEY_TYPE = "ssh-ed25519";
const ED25519_KEY_BYTES = 32;
const LENGTH_BYTES = 4;
/** string "ssh-ed25519" + string <32 bytes>. */
const BLOB_BYTES = LENGTH_BYTES + KEY_TYPE.length + LENGTH_BYTES + ED25519_KEY_BYTES;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_LINE_LENGTH = 200;

/** True for exactly "ssh-ed25519 <base64 blob>" whose blob is a well formed ed25519 public key. */
export function isEd25519PublicKey(line: string): boolean {
  const parts = line.split(" ");
  if (parts.length !== 2 || parts[0] !== KEY_TYPE || !BASE64.test(parts[1])) return false;
  const blob = Buffer.from(parts[1], "base64");
  if (blob.length !== BLOB_BYTES || blob.toString("base64") !== parts[1]) return false;
  const typeLength = blob.readUInt32BE(0);
  const keyOffset = LENGTH_BYTES + typeLength;
  return (
    typeLength === KEY_TYPE.length &&
    blob.subarray(LENGTH_BYTES, keyOffset).toString("latin1") === KEY_TYPE &&
    blob.readUInt32BE(keyOffset) === ED25519_KEY_BYTES
  );
}

/** The one key shape the workspace accepts; anything else could smuggle options into authorized_keys. */
export const ed25519PublicKeySchema = z
  .string()
  .max(MAX_LINE_LENGTH)
  .transform((line) => line.trim())
  .refine(isEd25519PublicKey, "Expected an ssh-ed25519 public key");

export const registerKeyBodySchema = z.object({ publicKey: ed25519PublicKeySchema });
