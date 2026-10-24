/** Session and setup-link tokens: 32 random bytes for the browser or the URL, only their SHA-256 in the store. */
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

const TOKEN_BYTES = 32;
/** 32 bytes in base64url without padding. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const secretTokenSchema = z.string().regex(TOKEN_PATTERN);

export const newSecretToken = (): string => randomBytes(TOKEN_BYTES).toString("base64url");

export const isSecretToken = (value: string): boolean => TOKEN_PATTERN.test(value);

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");
