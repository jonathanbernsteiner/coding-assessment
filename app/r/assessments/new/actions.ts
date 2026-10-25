"use server";

import { z } from "zod";
import { ADMIN_MESSAGES } from "../../../../lib/admin/errors.ts";
import { challengePath } from "../../../../lib/challenges/catalog.ts";
import { STARTER_ZIP_MESSAGES, StarterZipError } from "../../../../lib/challenges/starter-zip.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { logError } from "../../../../lib/log.ts";
import { hasReviewerSession } from "../../../../lib/server/reviewer-session.ts";
import { beginDirectUpload, finishDirectUpload, UPLOAD_MESSAGES, UploadError, uploadFieldsSchema } from "../../../../lib/services/challenge-upload.ts";
import { createStores } from "../../../../lib/storage/stores.ts";

export type BeginUploadResult = { readonly ok: true; readonly uploadId: string; readonly url: string; readonly headers: Readonly<Record<string, string>> } | { readonly ok: false; readonly message: string };
export type FinishUploadResult = { readonly ok: true; readonly href: string } | { readonly ok: false; readonly message: string };

/** The message a refused zip or form carries; anything else is logged and answered with the generic line. */
function messageOf(error: unknown, label: string): string {
  if (error instanceof StarterZipError || error instanceof UploadError) return error.message;
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? STARTER_ZIP_MESSAGES.notZip;
  logError(label, error);
  return ADMIN_MESSAGES.unexpected;
}

/** Direct upload, step one (hosted storage): checks the fields and the size, returns where the browser PUTs the zip. */
export async function beginUploadAction(rawFields: unknown): Promise<BeginUploadResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  try {
    const { artifacts } = createStores(loadConfig().storage);
    const direct = await beginDirectUpload(artifacts, rawFields);
    if (direct === null) return { ok: false, message: UPLOAD_MESSAGES.noDirect };
    return { ok: true, uploadId: direct.uploadId, url: direct.url, headers: direct.headers };
  } catch (error: unknown) {
    return { ok: false, message: messageOf(error, "Begin a challenge upload") };
  }
}

/** Direct upload, step two: the zip is read back from storage, checked and registered; answers with the Setup tab. */
export async function finishUploadAction(rawUploadId: unknown, rawFields: unknown): Promise<FinishUploadResult> {
  if (!(await hasReviewerSession())) return { ok: false, message: ADMIN_MESSAGES.loggedOut };
  const fields = uploadFieldsSchema.safeParse(rawFields);
  if (!fields.success) return { ok: false, message: fields.error.issues[0]?.message ?? STARTER_ZIP_MESSAGES.notZip };
  try {
    const stores = createStores(loadConfig().storage);
    const challenge = await finishDirectUpload({ challenges: stores.challenges, roles: stores.roles, artifacts: stores.artifacts, now: () => new Date() }, rawUploadId, fields.data);
    return { ok: true, href: challengePath(challenge.id, "configuration") };
  } catch (error: unknown) {
    return { ok: false, message: messageOf(error, "Finish a challenge upload") };
  }
}
