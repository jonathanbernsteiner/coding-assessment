/** Download zip: the assessment's starter as a file download, for a logged-in reviewer only. */
import type { NextRequest } from "next/server";
import { challengeIdSchema } from "../../../../../lib/challenges/schema.ts";
import { starterZipName, starterZipOf } from "../../../../../lib/challenges/starter-download.ts";
import { logError } from "../../../../../lib/log.ts";
import { reviewerStores } from "../../../../../lib/server/review-page.ts";
import { actorOfRequest } from "../../../../../lib/server/reviewer-session.ts";
import { ROUTE_TEXT } from "../../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(request: NextRequest, { params }: { readonly params: Promise<{ id: string }> }): Promise<Response> {
  if ((await actorOfRequest(request)) === null) return text(HTTP_UNAUTHORIZED, ROUTE_TEXT.loggedOutStarter);
  const id = challengeIdSchema.safeParse((await params).id);
  if (!id.success) return text(HTTP_NOT_FOUND, ROUTE_TEXT.noAssessment);
  const stores = reviewerStores();
  const challenge = await stores.challenges.find(id.data);
  if (challenge === null) return text(HTTP_NOT_FOUND, ROUTE_TEXT.noAssessment);
  try {
    const zip = await starterZipOf(challenge, stores.artifacts);
    return new Response(new Uint8Array(zip), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${starterZipName(challenge.id)}"`, "Cache-Control": "no-store" },
    });
  } catch (error: unknown) {
    logError(`Download the starter of ${challenge.id}`, error);
    return text(HTTP_SERVER_ERROR, ROUTE_TEXT.starterUnreadable);
  }
}
