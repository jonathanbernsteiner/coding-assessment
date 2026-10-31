/** The candidate dashboard as plain data: every invite for one email, in Ongoing or Previous. Pure. */
import { candidatePath, COMPANY } from "../assessment.ts";
import { challengeTimeLimitMs, type ClockOverrides } from "../challenges/clocks.ts";
import { challengeById } from "../challenges/registry.ts";
import type { Challenge } from "../challenges/schema.ts";
import { formatDeadline } from "../invite/deadline.ts";
import { hasStatus, type Invite } from "../invite/schema.ts";
import { isExpired, stageOf } from "../invite/stage.ts";
import { formatTimeLimit } from "../invite/timer.ts";
import { isVideoMissing } from "../walkthrough/resume.ts";
import { formatSubmittedAt } from "../format/dates.ts";
import { isVideoExpired } from "../walkthrough/window.ts";
import { formatDate } from "../format/dates.ts";

/** English possessive of a company name: "Coding Assessment's", "Acme Robotics'". */
export function possessive(name: string): string {
  return /s$/i.test(name.trim()) ? `${name.trim()}'` : `${name.trim()}'s`;
}

export const DASHBOARD_TABS = ["ongoing", "previous"] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];

export const DASHBOARD_TEXT = {
  welcome: (firstName: string) => `Welcome, ${firstName}`,
  tabs: { ongoing: "Ongoing", previous: "Previous" } satisfies Record<DashboardTab, string>,
  /** "Coding Assessment's Assessment"; a name ending in s takes the apostrophe alone: "Acme Robotics' Assessment". */
  company: (company: string) => `${possessive(company)} Assessment`,
  due: (day: string) => `Due ${day}`,
  submitted: (at: Date) => `Submitted ${formatSubmittedAt(at)}`,
  /** Ours lets the candidate come back for the walkthrough: the card says it is still due. */
  videoMissing: (at: Date) => `Code submitted ${formatSubmittedAt(at)}. Your video walkthrough is still missing.`,
  /** The reopened window closed without a recording: nothing left to do. */
  videoExpired: (until: Date) => `Code submitted. The window to record your video walkthrough closed ${formatDeadline(until)}.`,
  open: "Open Assessment",
  continueWalkthrough: "Continue walkthrough",
  /** An expired invite has nothing to do: a plain link to its page, no primary button. */
  view: "View",
  emptyOngoing: "You have no open assessments.",
  emptyPrevious: "No previous assessments yet.",
} as const;

const DASHBOARD_CHIPS = {
  notStarted: "Not started",
  inProgress: "In progress",
  submitted: "Submitted",
  videoMissing: "Video missing",
  expired: "Expired",
} as const;
export type DashboardChip = (typeof DASHBOARD_CHIPS)[keyof typeof DASHBOARD_CHIPS];

/** The colour of each chip (app/c/[token]/dashboard/dashboard.css; the rest are the slate default). */
export const CHIP_TONES: Readonly<Record<DashboardChip, string>> = {
  "Not started": "neutral",
  "In progress": "progress",
  Submitted: "done",
  "Video missing": "missing",
  Expired: "expired",
};

/** A line under the facts: green once everything is in, amber while the video walkthrough is missing. */
export interface CardNote {
  readonly text: string;
  readonly tone: "done" | "missing";
}

/** The card's one link: a primary button, or a plain link where there is nothing left to do. */
export interface CardAction {
  readonly label: string;
  readonly isPrimary: boolean;
}

export interface DashboardCard {
  readonly token: string;
  readonly href: string;
  readonly title: string;
  readonly company: string;
  readonly due: string;
  readonly timeLimit: string;
  readonly chip: DashboardChip;
  /** "Submitted Oct 23, 2026 at 2:45 PM PDT" once everything is in, the missing video before; else null. */
  readonly note: CardNote | null;
  readonly action: CardAction;
}

export type Dashboard = Readonly<Record<DashboardTab, readonly DashboardCard[]>>;

/** "Ada" from "Ada Lovelace"; the whole name when it is one word. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** The tab asked for, else `fallback` (the tab the link's own assessment sits in). */
export function dashboardTabOf(raw: unknown, fallback: DashboardTab): DashboardTab {
  return DASHBOARD_TABS.find((tab) => tab === raw) ?? fallback;
}

/** The video is still due but its reopened window closed. */
const isVideoWindowClosed = (invite: Invite, now: Date) => hasStatus(invite, "submitted") && isVideoExpired(invite.state, now);

function chipOf(invite: Invite, now: Date): DashboardChip {
  if (isExpired(invite, now) || isVideoWindowClosed(invite, now)) return DASHBOARD_CHIPS.expired;
  if (isVideoMissing(invite)) return DASHBOARD_CHIPS.videoMissing;
  const stage = stageOf(invite);
  if (stage === "not_started") return DASHBOARD_CHIPS.notStarted;
  return stage === "in_progress" ? DASHBOARD_CHIPS.inProgress : DASHBOARD_CHIPS.submitted;
}

/** Fully submitted and expired assessments are done with: Previous. Everything else, a missing video too, is Ongoing. */
export function tabOf(invite: Invite, now: Date): DashboardTab {
  if (isVideoWindowClosed(invite, now)) return "previous";
  if (isVideoMissing(invite)) return "ongoing";
  return stageOf(invite) === "completed" || isExpired(invite, now) ? "previous" : "ongoing";
}

/** Nothing left to do: expired, the video window closed, or everything submitted. */
function actionOf(invite: Invite, now: Date): CardAction {
  if (isExpired(invite, now) || isVideoWindowClosed(invite, now)) return { label: DASHBOARD_TEXT.view, isPrimary: false };
  if (isVideoMissing(invite)) return { label: DASHBOARD_TEXT.continueWalkthrough, isPrimary: true };
  if (stageOf(invite) === "completed") return { label: DASHBOARD_TEXT.view, isPrimary: false };
  return { label: DASHBOARD_TEXT.open, isPrimary: true };
}

/** Each card shows its own challenge: title and time limit. */
function cardOf(invite: Invite, challenges: readonly Challenge[], clocks: ClockOverrides, now: Date, company: string): DashboardCard {
  const challenge = challengeById(challenges, invite.challengeId);
  return {
    token: invite.token,
    href: candidatePath(invite.token),
    title: challenge.title,
    company: DASHBOARD_TEXT.company(company),
    due: DASHBOARD_TEXT.due(formatDate(invite.deadline)),
    timeLimit: formatTimeLimit(challengeTimeLimitMs(challenge, clocks)),
    chip: chipOf(invite, now),
    note: noteOf(invite, now),
    action: actionOf(invite, now),
  };
}

/** When the walkthrough went in; while it is missing, when the code did and that the video is still due. */
function noteOf(invite: Invite, now: Date): CardNote | null {
  if (!hasStatus(invite, "submitted")) return null;
  const { submittedAt, walkthrough, reopen } = invite.state;
  if (reopen !== null && isVideoExpired(invite.state, now)) return { text: DASHBOARD_TEXT.videoExpired(new Date(reopen.until)), tone: "missing" };
  if (isVideoMissing(invite)) return { text: DASHBOARD_TEXT.videoMissing(new Date(submittedAt)), tone: "missing" };
  return { text: DASHBOARD_TEXT.submitted(new Date(walkthrough?.submittedAt ?? submittedAt)), tone: "done" };
}

/** Ongoing: soonest deadline first. Previous: latest deadline first. Removed invites are left out. */
/** `company`: who assigns them (Settings > Organisation), "Coding Assessment's Assessment" on each card. */
export function dashboardOf(invites: readonly Invite[], challenges: readonly Challenge[], clocks: ClockOverrides, now: Date, company: string = COMPANY): Dashboard {
  const listed = invites.filter((invite) => invite.removedAt === null && invite.withdrawn === null && invite.state.status !== "uploaded");
  const byDeadline = (a: Invite, b: Invite) => Date.parse(a.deadline) - Date.parse(b.deadline);
  const inTab = (tab: DashboardTab) => listed.filter((invite) => tabOf(invite, now) === tab);
  return {
    ongoing: inTab("ongoing").toSorted(byDeadline).map((invite) => cardOf(invite, challenges, clocks, now, company)),
    previous: inTab("previous").toSorted((a, b) => byDeadline(b, a)).map((invite) => cardOf(invite, challenges, clocks, now, company)),
  };
}

/** Without a tab, the dashboard opens on the tab of the link's own assessment. */
export function dashboardPath(token: string, tab: DashboardTab | null = null): string {
  const path = `${candidatePath(token)}/dashboard`;
  return tab === null ? path : `${path}?tab=${tab}`;
}
