/**
 * "Forgot password?" on the login page. The answer never says whether the email belongs to anyone:
 * the same words, and the same time, because the link is issued and emailed after the response
 * (`defer`). Only teammates with a password get one (an invited teammate's setup link stays as it
 * is); with email off nothing is issued and the page says to ask an owner. Rate limited per email
 * and per address, so nobody can flood a mailbox.
 */
import type { TeamDeps } from "./deps.ts";
import { SELF_RESET_LINK_HOURS } from "./policy.ts";
import { isResetLimited, recordResetRequest } from "./rate-limit.ts";
import { hasPassword, type TeamMember } from "./schema.ts";
import { type IssuedLink, issueLink } from "./setup-links.ts";

const HOUR_MS = 3_600_000;
export const SELF_RESET_LINK_MS = SELF_RESET_LINK_HOURS * HOUR_MS;

export interface ResetRequest {
  /** Trimmed and lower case. */
  readonly email: string;
  readonly address: string;
}

export interface ResetDelivery {
  /** RESEND_API_KEY and INVITE_FROM (or the local outbox) are set. */
  readonly isMailReady: boolean;
  /** Where the link points: the app the request came to, if it is one of ours. */
  readonly origin: string;
  /** Emails the link; throws when sending fails. */
  readonly send: (member: TeamMember, link: IssuedLink) => Promise<void>;
  /** Runs the work after the answer went out (next/server's after()); tests run it at once. */
  readonly defer: (work: () => Promise<void>) => void;
}

/** What the page says: "sent" also when nobody has that email. */
export type ResetAnswer = "sent" | "rate-limited" | "mail-off";

export async function requestPasswordReset(deps: TeamDeps, request: ResetRequest, delivery: ResetDelivery): Promise<ResetAnswer> {
  if (!delivery.isMailReady) return "mail-off";
  if (await isResetLimited(deps, request)) return "rate-limited";
  await recordResetRequest(deps, request);
  delivery.defer(async () => {
    const member = await deps.store.members.findByEmail(request.email);
    if (member === null || !hasPassword(member)) return;
    await delivery.send(member, await issueLink(deps, member, "reset", delivery.origin, SELF_RESET_LINK_MS));
  });
  return "sent";
}
