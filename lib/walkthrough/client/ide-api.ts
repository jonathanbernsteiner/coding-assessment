/** The record page's call to the IDE route. The answer is validated, never trusted. */
import { ideApiPath, ideResponseSchema, type IdeState } from "../ide.ts";

/** Starting an IDE takes seconds; a request that hangs past this counts as a failed one. */
const IDE_REQUEST_TIMEOUT_MS = 90_000;

/** Thrown when the IDE cannot be had at all (a closed walkthrough, an unknown link): no point asking again. */
export class IdeRefusedError extends Error {
  name = "IdeRefusedError";
}

const HTTP_CLIENT_ERROR = 400;
const HTTP_SERVER_ERROR = 500;

/** Asks for the invite's IDE: started or reused by the server. Throws on network errors, 5xx and odd answers. */
export async function requestIde(token: string, fetcher: typeof fetch = fetch): Promise<IdeState> {
  const response = await fetcher(ideApiPath(token), { method: "POST", signal: AbortSignal.timeout(IDE_REQUEST_TIMEOUT_MS) });
  if (response.status >= HTTP_CLIENT_ERROR && response.status < HTTP_SERVER_ERROR) {
    throw new IdeRefusedError(`The IDE route answered ${response.status}`);
  }
  if (!response.ok) throw new Error(`The IDE route answered ${response.status}`);
  const parsed = ideResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new Error("The IDE route sent an unexpected answer");
  return parsed.data.ide;
}
