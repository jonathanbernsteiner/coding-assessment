/**
 * Time-based one-time codes (RFC 6238 over RFC 4226): HMAC-SHA1, 30 second steps, 6 digits, the
 * settings every authenticator app reads from an otpauth:// link. node:crypto only.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BITS_PER_CHAR = 5;
const BITS_PER_BYTE = 8;
/** 160 bits, the size RFC 4226 recommends for an HMAC-SHA1 key. */
const SECRET_BYTES = 20;
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const MS_PER_SECOND = 1000;
/** One step either side: a phone clock a little off, or a code typed as it rolled over. */
const DRIFT_STEPS = 1;
const DIGIT_MODULUS = 10 ** TOTP_DIGITS;
const COUNTER_BYTES = 8;
const LOW_NIBBLE = 0x0f;
const LOW_31_BITS = 0x7fffffff;
export const TOTP_CODE_PATTERN = /^\d{6}$/;

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = ((value << BITS_PER_BYTE) | byte) & 0xffff;
    bits += BITS_PER_BYTE;
    while (bits >= BITS_PER_CHAR) {
      out += BASE32_ALPHABET[(value >>> (bits - BITS_PER_CHAR)) & 31];
      bits -= BITS_PER_CHAR;
    }
  }
  return bits > 0 ? out + BASE32_ALPHABET[(value << (BITS_PER_CHAR - bits)) & 31] : out;
}

/** Spaces, dashes and letter case are ignored, as apps show the key in groups. Throws on any other character. */
export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Not a base32 key");
    value = ((value << BITS_PER_CHAR) | index) & 0xffff;
    bits += BITS_PER_CHAR;
    if (bits >= BITS_PER_BYTE) {
      out.push((value >>> (bits - BITS_PER_BYTE)) & 0xff);
      bits -= BITS_PER_BYTE;
    }
  }
  return Buffer.from(out);
}

/** A fresh secret as the base32 setup key an app takes. */
export const newTotpSecret = (): string => base32Encode(randomBytes(SECRET_BYTES));

export const stepAt = (now: Date): number => Math.floor(now.getTime() / MS_PER_SECOND / TOTP_STEP_SECONDS);

/** The code for one 30 second step. */
export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(COUNTER_BYTES);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = (mac[mac.length - 1] ?? 0) & LOW_NIBBLE;
  const number = (mac.readUInt32BE(offset) & LOW_31_BITS) % DIGIT_MODULUS;
  return String(number).padStart(TOTP_DIGITS, "0");
}

const sameCode = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The step a code belongs to (now, or one either side), or null when it matches none. */
export function matchingStep(secret: string, code: string, now: Date): number | null {
  if (secret === "" || !TOTP_CODE_PATTERN.test(code)) return null;
  const current = stepAt(now);
  for (let step = current - DRIFT_STEPS; step <= current + DRIFT_STEPS; step += 1) {
    if (sameCode(totpCode(secret, step), code)) return step;
  }
  return null;
}

export interface OtpauthInput {
  /** What the app lists the entry under, "Coding Assessment reviews". */
  readonly issuer: string;
  /** The login email. */
  readonly account: string;
  readonly secret: string;
}

/** The link the QR code holds: otpauth://totp/<issuer>:<account>?secret=…&issuer=… */
export function otpauthUri({ issuer, account, secret }: OtpauthInput): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const query = new URLSearchParams({ secret, issuer, algorithm: "SHA1", digits: String(TOTP_DIGITS), period: String(TOTP_STEP_SECONDS) });
  return `otpauth://totp/${label}?${query.toString()}`;
}

/** "JBSW Y3DP …": the setup key in groups of four, easier to type. */
export const groupedKey = (secret: string): string => secret.match(/.{1,4}/g)?.join(" ") ?? secret;
