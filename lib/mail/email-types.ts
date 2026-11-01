/**
 * The emails the app sends, one editable template each (Settings > Emails): what each is called,
 * when it goes out, which placeholders its text may use and what its button says by default. Pure.
 */
import type { Placeholder } from "./template.ts";

export const EMAIL_TYPES = ["invitation", "deadline_extended", "re_record", "missing_video", "teammate_invitation", "password_reset"] as const;
export type EmailType = (typeof EMAIL_TYPES)[number];

/** Every visible text of one email type, with {{placeholders}} in the subject and the text. */
export interface EmailTemplate {
  readonly subject: string;
  readonly body: string;
  /** What the {{link}} button says. */
  readonly buttonLabel: string;
}

export interface EmailTypeInfo {
  readonly label: string;
  /** When it goes out, for the list and the editor. */
  readonly when: string;
  /** Who gets it. */
  readonly to: "candidate" | "teammate";
  /** The placeholders offered as chips; the schema refuses any other (but the legacy ones). */
  readonly placeholders: readonly Placeholder[];
  /** Still accepted in saved texts, not offered: {{challengeTitle}}, now {{assessmentTitle}}. */
  readonly legacyPlaceholders: readonly Placeholder[];
  readonly buttonLabel: string;
}

const CANDIDATE_PLACEHOLDERS: readonly Placeholder[] = ["name", "firstName", "assessmentTitle", "deadline", "timeLimit", "link", "company", "contactEmail"];
const TEAMMATE_PLACEHOLDERS: readonly Placeholder[] = ["name", "firstName", "inviter", "link", "linkHours", "company"];
const CANDIDATE_LEGACY: readonly Placeholder[] = ["challengeTitle"];

const candidate = (label: string, when: string, buttonLabel: string): EmailTypeInfo => ({ label, when, to: "candidate", placeholders: CANDIDATE_PLACEHOLDERS, legacyPlaceholders: CANDIDATE_LEGACY, buttonLabel });

export const EMAIL_TYPE_INFO: Readonly<Record<EmailType, EmailTypeInfo>> = {
  invitation: candidate("Invitation", "When a candidate is invited, when the invitation is resent, and as the reminder to candidates who have not started.", "Start Assessment"),
  deadline_extended: candidate("Deadline extended", "When a deadline is extended with \"Email the candidate\" ticked, to candidates who have not started.", "Start Assessment"),
  re_record: candidate("Record the walkthrough again", "When a walkthrough is reopened with \"Email the candidate\" ticked.", "Record walkthrough"),
  missing_video: candidate("Missing video", "When a missing video is requested with \"Email the candidate\" ticked.", "Record walkthrough"),
  teammate_invitation: {
    label: "Teammate invitation",
    when: "When a teammate is invited under Settings, Team, and when the invitation is resent.",
    to: "teammate",
    placeholders: [...TEAMMATE_PLACEHOLDERS, "role"],
    legacyPlaceholders: [],
    buttonLabel: "Set password",
  },
  password_reset: {
    label: "Password reset",
    when: "When an owner sends a teammate a reset link under Settings, Team.",
    to: "teammate",
    placeholders: TEAMMATE_PLACEHOLDERS,
    legacyPlaceholders: [],
    buttonLabel: "Set new password",
  },
};

/** What a saved text of this type may use: the offered placeholders and the legacy ones. */
export const allowedPlaceholders = (type: EmailType): readonly Placeholder[] => [...EMAIL_TYPE_INFO[type].placeholders, ...EMAIL_TYPE_INFO[type].legacyPlaceholders];

export const isEmailType = (raw: unknown): raw is EmailType => (EMAIL_TYPES as readonly unknown[]).includes(raw);

/** The editor of one email: Settings > Emails > <label>. */
export const emailEditorPath = (type: EmailType): string => `/r/settings/emails/${type}`;
