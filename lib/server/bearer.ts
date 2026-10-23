import { timingSafeEqual } from "node:crypto";

const BEARER_PREFIX = "Bearer ";

/** Compares an Authorization header with `Bearer <secret>` in constant time. */
export function hasBearerSecret(authorization: string | null, secret: string): boolean {
  if (authorization === null || !authorization.startsWith(BEARER_PREFIX)) return false;
  const given = Buffer.from(authorization.slice(BEARER_PREFIX.length));
  const expected = Buffer.from(secret);
  return given.byteLength === expected.byteLength && timingSafeEqual(given, expected);
}
