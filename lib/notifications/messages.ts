/** What the team gets: one line for Slack, a short email. Every candidate value is escaped. */
import { DEADLINE_TIME_ZONE } from "../invite/deadline.ts";
import type { ReopenKind } from "../invite/schema.ts";
import type { EmailSettings } from "../mail/email-settings.ts";
import { escapeHtml } from "../mail/html.ts";
import type { MailMessage } from "../mail/mailer.ts";
import type { TeamEvent } from "./events.ts";
import { escapeSlack } from "./slack.ts";

const OPEN_REVIEW = "Open review";
const AUTO_SUBMITTED = " (auto-submitted when the time ran out)";
const TEST_PREFIX = "Test notification: ";

const timeFormatter = new Intl.DateTimeFormat("en-US", { timeZone: DEADLINE_TIME_ZONE, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });

/** What the candidate did, before the assessment's title; a walkthrough after a reopen says which. */
const WALKTHROUGH_VERBS: Readonly<Record<ReopenKind | "first", string>> = {
  first: "finished the video walkthrough for",
  re_record: "re-recorded the video walkthrough for",
  missing_video: "recorded the missing video walkthrough for",
};

function verbOf(event: Pick<TeamEvent, "kind" | "reopenKind">): string {
  return event.kind === "submitted" ? "submitted" : WALKTHROUGH_VERBS[event.reopenKind ?? "first"];
}

/** "Ada Lovelace submitted Library Loans", "Ada Lovelace re-recorded the video walkthrough for Library Loans" */
export function headlineOf(event: Pick<TeamEvent, "kind" | "candidateName" | "challengeTitle" | "reopenKind">): string {
  return `${event.candidateName} ${verbOf(event)} ${event.challengeTitle}`;
}

export interface MessageOptions {
  /** A sample from the Test button: says so up front. */
  readonly isTest: boolean;
}

export function slackText(event: TeamEvent, options: MessageOptions): string {
  const prefix = options.isTest ? TEST_PREFIX : "";
  const who = `*${escapeSlack(event.candidateName)}* (${escapeSlack(event.candidateEmail)})`;
  const what = `${verbOf(event)} *${escapeSlack(event.challengeTitle)}*`;
  return `${prefix}${who} ${what}${event.isAutoSubmitted ? AUTO_SUBMITTED : ""}. <${event.reviewUrl}|${OPEN_REVIEW}>`;
}

function textLines(event: TeamEvent): readonly string[] {
  return [`${headlineOf(event)}${event.isAutoSubmitted ? AUTO_SUBMITTED : ""}.`, `${event.candidateEmail}, ${timeFormatter.format(event.at)}`];
}

function htmlOf(event: TeamEvent, subject: string): string {
  const paragraph = (inner: string) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#18181b">${inner}</p>`;
  const link = `<a href="${escapeHtml(event.reviewUrl)}" style="color:#18181b;font-weight:600">${OPEN_REVIEW}</a>`;
  return [
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>`,
    `<body style="margin:0;padding:24px 16px;font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif">`,
    ...textLines(event).map((line) => paragraph(escapeHtml(line))),
    paragraph(link),
    `</body></html>`,
  ].join("");
}

/** The team email for one event and one team member, from the invite email's sender name, the company (Settings > Organisation) in the subject. */
export function teamEmail(event: TeamEvent, to: string, sender: Pick<EmailSettings, "senderName" | "replyTo" | "organisation">, options: MessageOptions): MailMessage {
  const subject = `[${sender.organisation.companyName}] ${options.isTest ? TEST_PREFIX : ""}${headlineOf(event)}`.replace(/\s+/g, " ");
  const text = `${[...textLines(event), `${OPEN_REVIEW}: ${event.reviewUrl}`].join("\n\n")}\n`;
  return { to, subject, html: htmlOf(event, subject), text, replyTo: sender.replyTo, fromName: sender.senderName };
}
