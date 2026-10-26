import { logError } from "../../../../lib/log.ts";
import { downloadFileName, submissionZip } from "../../../../lib/review/download.ts";
import { reviewIdSchema } from "../../../../lib/review/identity.ts";
import { currentReviewer } from "../../../../lib/server/current-reviewer.ts";
import { findInviteByReviewId, reviewerStores } from "../../../../lib/server/review-page.ts";
import { hasStatus } from "../../../../lib/invite/schema.ts";
import { ROUTE_TEXT } from "../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const MESSAGES = { loggedOut: ROUTE_TEXT.loggedOut, notFound: ROUTE_TEXT.noRepo, unreadable: ROUTE_TEXT.repoUnreadable } as const;

interface RouteProps {
  readonly params: Promise<{ reviewId: string }>;
}

const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** "Download submission": the submitted repo as a zip, for logged in reviewers only. */
export async function GET(_request: Request, { params }: RouteProps): Promise<Response> {
  if ((await currentReviewer()) === null) return text(HTTP_UNAUTHORIZED, MESSAGES.loggedOut);
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) return text(HTTP_NOT_FOUND, MESSAGES.notFound);
  const stores = reviewerStores();
  const invite = await findInviteByReviewId(stores, id.data);
  const key = invite !== null && hasStatus(invite, "submitted") ? (invite.state.submission?.tarball.key ?? null) : null;
  if (invite === null || key === null) return text(HTTP_NOT_FOUND, MESSAGES.notFound);
  try {
    const tarball = await stores.artifacts.get(key);
    if (tarball === null) return text(HTTP_NOT_FOUND, MESSAGES.notFound);
    const zip = submissionZip(tarball);
    // A view, not a copy: the zip can be tens of megabytes (lib/submission/limits.ts caps it).
    return new Response(new Uint8Array(zip.buffer as ArrayBuffer, zip.byteOffset, zip.byteLength), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${downloadFileName(invite.name)}"`,
        "Content-Length": String(zip.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error: unknown) {
    logError("Download submission", error);
    return text(HTTP_SERVER_ERROR, MESSAGES.unreadable);
  }
}
