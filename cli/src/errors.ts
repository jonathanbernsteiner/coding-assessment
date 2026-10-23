/** An error the candidate can act on: printed without a stack trace. */
export class ClientError extends Error {
  name = "ClientError";
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
