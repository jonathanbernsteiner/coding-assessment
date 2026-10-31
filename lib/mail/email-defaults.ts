/**
 * Reset to default brings these back. The company and the contact address are placeholders, filled from
 * Settings > Organisation, so the defaults follow a change there. Pure.
 */
import { COMPANY } from "../assessment.ts";
import { EMAIL_TYPE_INFO, type EmailTemplate, type EmailType } from "./email-types.ts";

const QUESTIONS_LINE = "Questions? Reach out to {{contactEmail}}.";
const LINK_HOURS_LINE = "The link works for {{linkHours}} hours.";

const template = (type: EmailType, subject: string, ...paragraphs: readonly string[]): EmailTemplate => ({ subject, body: paragraphs.join("\n\n"), buttonLabel: EMAIL_TYPE_INFO[type].buttonLabel });

/** The others in the same voice. */
export const DEFAULT_TEMPLATES: Readonly<Record<EmailType, EmailTemplate>> = {
  invitation: template(
    "invitation",
    "[{{company}}] Assessment invitation",
    "Hi {{name}},",
    "{{company}} would like you to do the {{assessmentTitle}} assessment by {{deadline}}. Plan {{timeLimit}} for the task and some extra time for a recorded video walkthrough.",
    "{{link}}",
    QUESTIONS_LINE,
  ),
  deadline_extended: template(
    "deadline_extended",
    "[{{company}}] More time for your assessment",
    "Hi {{name}},",
    "You have more time for {{assessmentTitle}} at {{company}}: the new deadline is {{deadline}}.",
    "{{link}}",
    QUESTIONS_LINE,
  ),
  re_record: template(
    "re_record",
    "[{{company}}] Record your walkthrough once more",
    "Hi {{name}},",
    "Please record the video for {{assessmentTitle}} at {{company}} again. Your code stays as you submitted it. You can record until {{deadline}}.",
    "{{link}}",
    QUESTIONS_LINE,
  ),
  missing_video: template(
    "missing_video",
    "[{{company}}] Your walkthrough video is missing",
    "Hi {{name}},",
    "We have your code for {{assessmentTitle}} at {{company}}, but not the video that goes with it. Please record it by {{deadline}}.",
    "{{link}}",
    QUESTIONS_LINE,
  ),
  teammate_invitation: template("teammate_invitation", "[{{company}}] Join the review team", "Hi {{name}},", "{{inviter}} added you to {{company}}'s assessment reviews as {{role}}.", "{{link}}", LINK_HOURS_LINE),
  password_reset: template(
    "password_reset",
    "[{{company}}] Choose a new password",
    "Hi {{name}},",
    "{{inviter}} sent you a link to set a new password for {{company}}'s assessment reviews.",
    "{{link}}",
    `${LINK_HOURS_LINE} Your current password keeps working until you use it.`,
  ),
};

/** A default's subject and text as an earlier version of the app wrote it. */
export type FormerDefault = Pick<EmailTemplate, "subject" | "body">;

const OLD_QUESTIONS = "Questions? Reach out to support@example.org.";
const former = (subject: string, ...paragraphs: readonly string[]): FormerDefault => ({ subject, body: paragraphs.join("\n\n") });

/** Every default an earlier version shipped. */
export const FORMER_DEFAULTS: Readonly<Record<EmailType, readonly FormerDefault[]>> = {
  invitation: [
    former("[Coding Assessment] Assessment invitation", "Hi {{name}},", "You've been invited to complete an assessment from Coding Assessment, due {{deadline}}.", "{{link}}", OLD_QUESTIONS),
    former("[{{company}}] Assessment invitation", "Hi {{name}},", "{{company}} would like you to do an assessment by {{deadline}}.", "{{link}}", QUESTIONS_LINE),
  ],
  deadline_extended: [
    former("[Coding Assessment] More time for your assessment", "Hi {{name}},", "You have more time for {{challengeTitle}}: the new deadline is {{deadline}}.", "{{link}}", OLD_QUESTIONS),
  ],
  re_record: [
    former(
      "[Coding Assessment] Record your walkthrough once more",
      "Hi {{name}},",
      "Please record the video for {{challengeTitle}} again. You can record until {{deadline}}.",
      "{{link}}",
      OLD_QUESTIONS,
    ),
  ],
  missing_video: [
    former("[Coding Assessment] Your walkthrough video is missing", "Hi {{name}},", "We have your code for {{challengeTitle}}, but not the video. Please record it by {{deadline}}.", "{{link}}", OLD_QUESTIONS),
  ],
  teammate_invitation: [former("[Coding Assessment] Join the reviewers", "Hi {{name}},", "{{inviter}} added you to Coding Assessment's challenge reviews as {{role}}.", "{{link}}", LINK_HOURS_LINE)],
  password_reset: [
    former("[Coding Assessment] Choose a new password", "Hi {{name}},", "{{inviter}} sent you a link to set a new password for Coding Assessment's challenge reviews.", "{{link}}", `${LINK_HOURS_LINE} Your current password keeps working until you use it.`),
  ],
};

/** The line under every email until changed (the frame, Settings > Emails > Sender). */
export const DEFAULT_FOOTER = "Sent by {{company}}";

/** The sender every email shows until changed: the company's name and the footer. Replies go to the candidate contact (Organisation). */
export const DEFAULT_SENDER = { senderName: COMPANY, footer: DEFAULT_FOOTER } as const;
