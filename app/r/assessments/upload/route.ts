/**
 * The zip upload behind /r/assessments/new: multipart with `file` (the zip) and
 * `role` (a role title). Answers { ok: true, href } with the new challenge's Configuration tab, or
 * { ok: false, message } with the rule the zip broke. Only a logged-in reviewer may call it.
 */
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ADMIN_MESSAGES } from "../../../../lib/admin/errors.ts";
import { challengePath } from "../../../../lib/challenges/catalog.ts";
import { MAX_STARTER_ZIP_BYTES, STARTER_ZIP_MESSAGES, StarterZipError } from "../../../../lib/challenges/starter-zip.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { logError } from "../../../../lib/log.ts";
import { actorOfRequest } from "../../../../lib/server/reviewer-session.ts";
import { createChallengeFromUpload, UploadError, uploadFieldsSchema } from "../../../../lib/services/challenge-upload.ts";
import { createStores } from "../../../../lib/storage/stores.ts";

export const dynamic = "force-dynamic";

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_LARGE = 413;
const HTTP_SERVER_ERROR = 500;

type UploadResponse = { readonly ok: true; readonly href: string } | { readonly ok: false; readonly message: string };

const refuse = (message: string, status: number) => NextResponse.json<UploadResponse>({ ok: false, message }, { status });

/** The two fields of the form; the file is checked apart. */
function fieldsOf(form: FormData): { readonly file: File; readonly roleTitle: string; readonly title: string } | string {
  const file = form.get("file");
  const role = form.get("role");
  if (!(file instanceof File)) return STARTER_ZIP_MESSAGES.notZip;
  const fields = uploadFieldsSchema.safeParse({ fileName: file.name, roleTitle: typeof role === "string" ? role : "", title: form.get("title") });
  if (!fields.success) return fields.error.issues[0]?.message ?? STARTER_ZIP_MESSAGES.notZip;
  return { file, roleTitle: fields.data.roleTitle, title: fields.data.title };
}

export async function POST(request: NextRequest): Promise<NextResponse<UploadResponse>> {
  if ((await actorOfRequest(request)) === null) return refuse(ADMIN_MESSAGES.loggedOut, HTTP_UNAUTHORIZED);
  const form = await request.formData().catch((error: unknown) => {
    logError("Read the upload form", error);
    return null;
  });
  if (form === null) return refuse(STARTER_ZIP_MESSAGES.notZip, HTTP_BAD_REQUEST);
  const fields = fieldsOf(form);
  if (typeof fields === "string") return refuse(fields, HTTP_BAD_REQUEST);
  if (fields.file.size > MAX_STARTER_ZIP_BYTES) return refuse(STARTER_ZIP_MESSAGES.tooBig, HTTP_TOO_LARGE);
  try {
    const stores = createStores(loadConfig().storage);
    const zip = Buffer.from(await fields.file.arrayBuffer());
    const challenge = await createChallengeFromUpload({ challenges: stores.challenges, roles: stores.roles, artifacts: stores.artifacts, now: () => new Date() }, { zip, fileName: fields.file.name, roleTitle: fields.roleTitle, title: fields.title });
    return NextResponse.json<UploadResponse>({ ok: true, href: challengePath(challenge.id, "configuration") });
  } catch (error: unknown) {
    if (error instanceof StarterZipError || error instanceof UploadError || error instanceof z.ZodError) {
      return refuse(error instanceof z.ZodError ? (error.issues[0]?.message ?? STARTER_ZIP_MESSAGES.notZip) : error.message, HTTP_BAD_REQUEST);
    }
    logError("Upload a challenge", error);
    return refuse(ADMIN_MESSAGES.unexpected, HTTP_SERVER_ERROR);
  }
}
