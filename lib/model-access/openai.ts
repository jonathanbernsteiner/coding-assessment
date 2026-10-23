/**
 * The OpenAI client for transcription. Reads OPENAI_API_KEY (from .env.local for
 * scripts and next dev); the key never leaves this module, never lands in logs or stored records.
 */
import OpenAI from "openai";

/** Retries on 408, 409, 429 and 5xx with backoff, on top of the first attempt. */
const OPENAI_MAX_RETRIES = 2;
const HTTP_PAYMENT_REQUIRED = 402;
const QUOTA_CODE = "insufficient_quota";

export class MissingApiKeyError extends Error {
  name = "MissingApiKeyError";
  constructor() {
    super("OPENAI_API_KEY is not set. Add it to .env.local (never commit it) and transcribe again.");
  }
}

/** Whether a key is configured, without reading it out. */
export function hasOpenAiKey(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return (env.OPENAI_API_KEY ?? "").trim() !== "";
}

export function createOpenAiClient(env: Readonly<Record<string, string | undefined>> = process.env): OpenAI {
  const apiKey = (env.OPENAI_API_KEY ?? "").trim();
  if (apiKey === "") throw new MissingApiKeyError();
  return new OpenAI({ apiKey, maxRetries: OPENAI_MAX_RETRIES });
}

function describeApiError(error: InstanceType<typeof OpenAI.APIError>): string {
  if (error instanceof OpenAI.AuthenticationError) return "OpenAI rejected OPENAI_API_KEY. Check the key in .env.local.";
  if (error instanceof OpenAI.PermissionDeniedError) return "This OpenAI key may not use the configured model or endpoint.";
  if (error instanceof OpenAI.NotFoundError) return "The configured OpenAI model does not exist or this key cannot use it.";
  if (error.code === QUOTA_CODE || error.status === HTTP_PAYMENT_REQUIRED) {
    return "The OpenAI account is out of credit or over its spending limit.";
  }
  if (error instanceof OpenAI.RateLimitError) return "OpenAI rate-limited the request. Try again in a few minutes.";
  if (error instanceof OpenAI.BadRequestError) return `OpenAI rejected the request: ${error.message}`;
  if (error instanceof OpenAI.APIConnectionError) return "Could not reach OpenAI. Check the network and try again.";
  return `OpenAI failed (${error.status ?? "no status"}). Try again later.`;
}

/** A reviewer-facing sentence for a failed OpenAI call; null when the error did not come from OpenAI. */
export function describeOpenAiError(error: unknown): string | null {
  if (error instanceof MissingApiKeyError) return error.message;
  if (error instanceof OpenAI.APIError) return describeApiError(error);
  return null;
}
