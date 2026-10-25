/** The moments the team hears about, and what a notice about one says. */
import type { Invite, ReopenKind } from "../invite/schema.ts";

export const NOTIFICATION_EVENTS = ["submitted", "walkthroughDone"] as const;
export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number];

export const EVENT_LABELS: Readonly<Record<NotificationEvent, string>> = {
  submitted: "A candidate submits the assessment",
  walkthroughDone: "A candidate finishes the video walkthrough",
};

/** What the services report (lib/services/deps.ts `notify`): the event and the invite as just saved. */
export interface TeamTrigger {
  readonly kind: NotificationEvent;
  readonly invite: Invite;
}

/** One notice, with everything the email and the Slack message say. */
export interface TeamEvent {
  readonly kind: NotificationEvent;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly challengeTitle: string;
  /** The candidate's review page (/r/<reviewId>). */
  readonly reviewUrl: string;
  readonly at: Date;
  /** Submitted by the clock running out, not by the candidate. */
  readonly isAutoSubmitted: boolean;
  /**
   * A walkthrough recorded after the company reopened the video step: a re-record or the missing
   * video. The notice says so, so a second "walkthrough is in" never comes without a reason. Null
   * for the first walkthrough and for submits.
   */
  readonly reopenKind?: ReopenKind | null;
}
