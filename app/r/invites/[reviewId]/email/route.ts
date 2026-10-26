import type { NextRequest } from "next/server";
import { findListedByReviewId } from "../../../../../lib/admin/find.ts";
import { defaultRolePath } from "../../../../../lib/challenges/roles.ts";
import { candidateLink } from "../../../../../lib/invite/new-invite.ts";
import { logError } from "../../../../../lib/log.ts";
import { loadEmailSettings } from "../../../../../lib/mail/email-settings.ts";
import { inviteEmailFor } from "../../../../../lib/mail/invite-email.ts";
import { reopenEmailFor } from "../../../../../lib/mail/walkthrough-emails.ts";
import { DEFAULT_REOPEN_DAYS, REOPEN_KINDS, type ReopenKind } from "../../../../../lib/invite/schema.ts";
import { reopenWindowEnd } from "../../../../../lib/walkthrough/window.ts";
import { reviewIdSchema } from "../../../../../lib/review/identity.ts";
import { adminContext } from "../../../../../lib/server/admin-context.ts";
import { requestOrigin } from "../../../../../lib/server/request-origin.ts";
import { loginPath } from "../../../../../lib/server/reviewer-auth.ts";
import { actorOfRequest } from "../../../../../lib/server/reviewer-session.ts";
import { ROUTE_TEXT } from "../../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";

const HTTP_FOUND = 302;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;

interface RouteProps {
  readonly params: Promise<{ reviewId: string }>;
}

const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

const reopenKindOf = (raw: string | null): ReopenKind | null => REOPEN_KINDS.find((kind) => kind === raw) ?? null;

/**
 * The invitation email exactly as it is (or would be) sent for this candidate, for reviewers to check;
 * with ?kind=re_record or ?kind=missing_video the email of a reopened video step (a 5 day window from now).
 */
export async function GET(request: NextRequest, { params }: RouteProps): Promise<Response> {
  if ((await actorOfRequest(request)) === null) {
    return new Response(null, { status: HTTP_FOUND, headers: { Location: loginPath(defaultRolePath()) } });
  }
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) return text(HTTP_NOT_FOUND, ROUTE_TEXT.unknownCandidate);
  const context = adminContext();
  try {
    const invite = await findListedByReviewId(context.deps.invites, id.data);
    if (invite === null) return text(HTTP_NOT_FOUND, ROUTE_TEXT.unknownCandidate);
    const link = candidateLink(await requestOrigin(context.config.appBaseUrl), invite.token);
    const [challenge, settings] = await Promise.all([context.deps.challenges.get(invite.challengeId), loadEmailSettings(context.deps.settings)]);
    const kind = reopenKindOf(request.nextUrl.searchParams.get("kind"));
    const until = reopenWindowEnd(context.deps.now(), DEFAULT_REOPEN_DAYS);
    const email = kind === null ? inviteEmailFor(invite, challenge, link, settings) : reopenEmailFor({ kind, invite, challenge, link, until }, settings);
    // The email is shown on our own origin: sandboxed, so nothing in a template could ever run as a script here.
    return new Response(email.html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "sandbox" } });
  } catch (error: unknown) {
    logError("Email preview", error);
    return text(HTTP_SERVER_ERROR, ROUTE_TEXT.emailUnshown);
  }
}
