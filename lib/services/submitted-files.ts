import type { InviteIn } from "../invite/schema.ts";
import { logError } from "../log.ts";
import { type SubmittedFile, submittedFiles } from "../submission/files.ts";
import { attempt, tokenHint } from "./common.ts";
import type { Deps } from "./deps.ts";

/**
 * The submitted repo for the record page's viewer, read from the stored tarball.
 * Null when nothing was collected or the tarball cannot be read; the walkthrough still runs.
 */
export async function loadSubmittedFiles(
  deps: Pick<Deps, "artifacts">,
  invite: InviteIn<"submitted">,
): Promise<readonly SubmittedFile[] | null> {
  const key = invite.state.submission?.tarball.key;
  if (key === undefined) return null;
  const loaded = await attempt(async () => {
    const tarball = await deps.artifacts.get(key);
    if (tarball === null) throw new Error(`Tarball ${key} is missing`);
    return submittedFiles(tarball);
  });
  if (loaded.ok) return loaded.value;
  logError(`Read submitted files of invite ${tokenHint(invite.token)}`, loaded.error);
  return null;
}
