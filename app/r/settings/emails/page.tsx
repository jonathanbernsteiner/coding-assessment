import type { Metadata } from "next";
import Link from "next/link";
import { SenderCard } from "../../../../components/settings/emails/sender-card.tsx";
import { StatusBanner } from "../../../../components/settings/emails/status-banner.tsx";
import { TemplateCard } from "../../../../components/settings/emails/template-card.tsx";
import { EMAILS_TEXT } from "../../../../components/settings/emails/texts.ts";
import { settingsPath } from "../../../../lib/admin/settings.ts";
import { DEFAULT_TEMPLATES } from "../../../../lib/mail/email-defaults.ts";
import { EMAIL_TYPE_INFO, EMAIL_TYPES } from "../../../../lib/mail/email-types.ts";
import { senderAddressOfStatus } from "../../../../lib/mail/mail-status.ts";
import { EMAIL_FRAME } from "../../../../lib/mail/typed-email.ts";
import { requireSettingsPage } from "../../../../lib/server/settings-access.ts";
import { loadEmailsPage, SAMPLE_NAME } from "./load.ts";
import "../settings-forms.css";
import "./emails.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: EMAILS_TEXT.title };

/** Settings > Emails: the sending status, the Sender card, and one card per email type with its live preview and a test send. */
export default async function EmailsSettingsPage() {
  const { canEdit } = await requireSettingsPage("emails");
  const { settings, samples, mail } = await loadEmailsPage();
  const sender = { senderName: settings.senderName, replyTo: settings.replyTo };
  const senderAddress = senderAddressOfStatus(mail);
  return (
    <div className="emails-page">
      <h1 className="dx-settings-title">{EMAILS_TEXT.title}</h1>
      <p className="settings-intro">{EMAILS_TEXT.intro}</p>
      <StatusBanner status={mail} />
      <SenderCard saved={sender} senderAddress={senderAddress} canEdit={canEdit} />
      {EMAIL_TYPES.map((type) => (
        <TemplateCard
          key={type}
          type={type}
          info={EMAIL_TYPE_INFO[type]}
          saved={settings.templates[type]}
          defaults={DEFAULT_TEMPLATES[type]}
          sample={samples[type]}
          sampleName={SAMPLE_NAME}
          sender={sender}
          frame={EMAIL_FRAME}
          senderAddress={senderAddress}
          canEdit={canEdit}
        />
      ))}
      <p className="settings-note emails-footnote">
        {EMAILS_TEXT.teamNotices} <Link className="ui-link" href={settingsPath("notifications")}>{EMAILS_TEXT.teamNoticesLink}</Link>.
      </p>
    </div>
  );
}
