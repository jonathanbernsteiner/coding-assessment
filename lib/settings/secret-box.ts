/**
 * Secrets the owner pastes (the Slack webhook) are stored sealed with AES-256-GCM under
 * SETTINGS_ENCRYPTION_KEY, which lives only in the server's environment: the database alone
 * never holds a usable webhook.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";

export const SETTINGS_KEY_ENV = "SETTINGS_ENCRYPTION_KEY";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const CIPHER = "aes-256-gcm";
const FORMAT_VERSION = "v1";
const SEPARATOR = ".";

/** Ready to seal and open, or why not. The problem names the variable, never its value. */
export type SecretKeySetup = { readonly isReady: true; readonly key: Buffer } | { readonly isReady: false; readonly problem: string };

const keySchema = z
  .string()
  .trim()
  .transform((value) => Buffer.from(value, "base64"))
  .refine((key) => key.byteLength === KEY_BYTES, `${SETTINGS_KEY_ENV} must be ${KEY_BYTES} random bytes, base64 (openssl rand -base64 32)`);

export function secretKeySetup(env: Readonly<Record<string, string | undefined>> = process.env): SecretKeySetup {
  const raw = env[SETTINGS_KEY_ENV] ?? "";
  if (raw.trim() === "") return { isReady: false, problem: `${SETTINGS_KEY_ENV} not set` };
  const parsed = keySchema.safeParse(raw);
  return parsed.success ? { isReady: true, key: parsed.data } : { isReady: false, problem: parsed.error.issues[0]?.message ?? `${SETTINGS_KEY_ENV} is invalid` };
}

/** A sealed secret cannot be opened: another key, or the text was changed. */
export class SecretUnreadableError extends Error {
  name = "SecretUnreadableError";
}

/** "v1.<iv>.<tag>.<ciphertext>", base64url. `purpose` is bound in, so a sealed value only opens for what it was sealed for. */
export function sealSecret(plain: string, key: Buffer, purpose: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, key, iv).setAAD(Buffer.from(purpose, "utf8"));
  const sealed = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [FORMAT_VERSION, iv, cipher.getAuthTag(), sealed].map((part) => (typeof part === "string" ? part : part.toString("base64url"))).join(SEPARATOR);
}

export function openSecret(sealed: string, key: Buffer, purpose: string): string {
  const [version, iv, tag, data, ...rest] = sealed.split(SEPARATOR);
  if (version !== FORMAT_VERSION || iv === undefined || tag === undefined || data === undefined || rest.length > 0) throw new SecretUnreadableError("Not a sealed secret");
  const ivBytes = Buffer.from(iv, "base64url");
  const tagBytes = Buffer.from(tag, "base64url");
  if (ivBytes.byteLength !== IV_BYTES || tagBytes.byteLength !== TAG_BYTES) throw new SecretUnreadableError("Not a sealed secret");
  try {
    const decipher = createDecipheriv(CIPHER, key, ivBytes).setAAD(Buffer.from(purpose, "utf8")).setAuthTag(tagBytes);
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch (error: unknown) {
    throw new SecretUnreadableError("The secret does not open with this key", { cause: error });
  }
}
