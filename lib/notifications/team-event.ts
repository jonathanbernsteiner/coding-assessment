import { challengeOf, DEFAULT_CHALLENGE_ID } from "../challenges/registry.ts";
import { reviewIdFor } from "../review/identity.ts";
import { REVIEWER_HOME } from "../server/reviewer-auth.ts";
import type { TeamEvent, TeamTrigger } from "./events.ts";

/** The notice for an invite that just submitted or finished its walkthrough, linking its review page. */
export function teamEventOf(trigger: TeamTrigger, origin: string, now: Date): TeamEvent {
  const { invite } = trigger;
  return {
    kind: trigger.kind,
    candidateName: invite.name,
    candidateEmail: invite.email,
    challengeTitle: challengeOf(invite.challengeId).title,
    reviewUrl: `${origin}/r/${reviewIdFor(invite.token)}`,
    at: now,
    isAutoSubmitted: trigger.kind === "submitted" && invite.state.status === "submitted" && invite.state.reason === "time_up",
  };
}

/** What the Test button sends: a made up submission linking the submissions list. */
export function sampleTeamEvent(origin: string, now: Date): TeamEvent {
  return {
    kind: "submitted",
    candidateName: "Ada Lovelace",
    candidateEmail: "ada@example.com",
    challengeTitle: challengeOf(DEFAULT_CHALLENGE_ID).title,
    reviewUrl: `${origin}${REVIEWER_HOME}`,
    at: now,
    isAutoSubmitted: false,
  };
}
