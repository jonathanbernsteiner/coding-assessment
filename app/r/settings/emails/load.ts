/** What Settings > Emails needs: the saved settings, a sample recipient per email type for the previews and tests, and how sending is set up. */
import { candidatePath } from "../../../../lib/assessment.ts";
import { DEFAULT_CHALLENGE_ID } from "../../../../lib/challenges/registry.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { firstNameOf } from "../../../../lib/dashboard/cards.ts";
import { formatDeadline, inviteDeadline } from "../../../../lib/invite/deadline.ts";
import { type EmailSettings, loadEmailSettingsForPage } from "../../../../lib/mail/email-settings.ts";
import { EMAIL_TYPE_INFO, EMAIL_TYPES, type EmailType } from "../../../../lib/mail/email-types.ts";
import { timeLimitText } from "../../../../lib/mail/invite-email.ts";
import { type MailStatus, mailStatusOf } from "../../../../lib/mail/mail-status.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import type { PlaceholderValues } from "../../../../lib/mail/template.ts";
import { requestOrigin } from "../../../../lib/server/request-origin.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { currentActor } from "../../../../lib/server/reviewer-session.ts";
import { settingsRepository } from "../../../../lib/server/settings-access.ts";
import { loadOrganisation } from "../../../../lib/settings/organisation.ts";
import { SETUP_LINK_HOURS } from "../../../../lib/team/policy.ts";
import { ROLE_LABELS, type Actor } from "../../../../lib/team/schema.ts";
import { setupUrl } from "../../../../lib/team/setup-links.ts";

export const SAMPLE_NAME = "Ada Lovelace";
const SAMPLE_TOKEN = "0".repeat(64);

export type Samples = Readonly<Record<EmailType, PlaceholderValues>>;

export interface EmailsPageData {
  readonly settings: EmailSettings;
  /** False when the defaults stand in for saved settings that could not be read: the page says so. */
  readonly isIntact: boolean;
  readonly samples: Samples;
  readonly mail: MailStatus;
}

/** The signed-in owner's name for {{inviter}}; the company for the shared password. */
const inviterOf = (actor: Actor | null, company: string): string => (actor !== null && actor.kind === "member" ? actor.member.name : company);

/** The sample values every email type renders with: a candidate on the default challenge, a teammate invited by the signed-in owner. */
export async function loadSamples(): Promise<Samples> {
  const [origin, challenge, actor, organisation] = await Promise.all([requestOrigin(loadConfig().appBaseUrl), reviewerStores().challenges.get(DEFAULT_CHALLENGE_ID), currentActor(), loadOrganisation(settingsRepository())]);
  const person = { name: SAMPLE_NAME, firstName: firstNameOf(SAMPLE_NAME) };
  const candidate: PlaceholderValues = { ...person, assessmentTitle: challenge.title, deadline: formatDeadline(inviteDeadline(new Date(), challenge.deadlineDays)), timeLimit: timeLimitText(challenge.timeLimitMinutes), link: `${origin}${candidatePath(SAMPLE_TOKEN)}` };
  const teammate: PlaceholderValues = { ...person, inviter: inviterOf(actor, organisation.companyName), link: setupUrl(origin, SAMPLE_TOKEN), linkHours: String(SETUP_LINK_HOURS), role: ROLE_LABELS.reviewer };
  return Object.fromEntries(EMAIL_TYPES.map((type) => [type, EMAIL_TYPE_INFO[type].to === "candidate" ? candidate : teammate])) as Record<EmailType, PlaceholderValues>;
}

export async function loadEmailsPage(): Promise<EmailsPageData> {
  const [loaded, samples] = await Promise.all([loadEmailSettingsForPage(settingsRepository()), loadSamples()]);
  return { ...loaded, samples, mail: mailStatusOf(mailSetup()) };
}
