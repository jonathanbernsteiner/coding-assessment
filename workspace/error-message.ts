/** An error's message, or the value as text. Pure: lib/log.ts (which client components reach) imports it without the sandbox code. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
