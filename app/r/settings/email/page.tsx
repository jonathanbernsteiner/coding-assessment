import { EmailSettingsForm } from "../../../../components/settings/email-settings-form.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { candidatePath } from "../../../../lib/assessment.ts";
import { DEFAULT_CHALLENGE_ID } from "../../../../lib/challenges/registry.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { loadConfig } from "../../../../lib/config.ts";
import { inviteDeadline } from "../../../../lib/invite/deadline.ts";
import { DEFAULT_EMAIL_SETTINGS, loadEmailSettings } from "../../../../lib/mail/email-settings.ts";
import { INVITE_FRAME, placeholderValuesOf } from "../../../../lib/mail/invite-email.ts";
import { senderAddressOf } from "../../../../lib/mail/sender.ts";
import { mailSetup } from "../../../../lib/mail/setup.ts";
import { requestOrigin } from "../../../../lib/server/request-origin.ts";
import { requireSettingsPage, settingsRepository } from "../../../../lib/server/settings-access.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";

const SAMPLE_NAME = "Ada Lovelace";
const SAMPLE_TOKEN = "0".repeat(64);

/** Email settings: sender name, reply-to, the invitation's subject and text, with a live preview. */
export default async function EmailSettingsPage() {
  const { canEdit } = await requireSettingsPage("email");
  const mail = mailSetup();
  const [settings, origin, challenge] = await Promise.all([loadEmailSettings(settingsRepository()), requestOrigin(loadConfig().appBaseUrl), reviewerStores().challenges.get(DEFAULT_CHALLENGE_ID)]);
  const sample = placeholderValuesOf({ name: SAMPLE_NAME, link: `${origin}${candidatePath(SAMPLE_TOKEN)}`, deadline: inviteDeadline(new Date(), challenge.deadlineDays), challengeTitle: challenge.title });
  return (
    <>
      <h1 className="dx-settings-title">{SETTINGS_TEXT.email.title}</h1>
      <p className="settings-intro">{SETTINGS_TEXT.email.intro}</p>
      <EmailSettingsForm
        saved={settings}
        defaults={DEFAULT_EMAIL_SETTINGS}
        sample={sample}
        frame={INVITE_FRAME}
        senderAddress={mail.isReady ? senderAddressOf(mail.from) : null}
        canEdit={canEdit}
      />
    </>
  );
}
