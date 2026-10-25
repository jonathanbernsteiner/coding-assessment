import type { Metadata } from "next";
import Link from "next/link";
import { SenderCard } from "../../../../components/settings/emails/sender-card.tsx";
import { StatusBanner } from "../../../../components/settings/emails/status-banner.tsx";
import { TemplateList } from "../../../../components/settings/emails/template-list.tsx";
import { EMAILS_TEXT } from "../../../../components/settings/emails/texts.ts";
import { settingsPath } from "../../../../lib/admin/settings.ts";
import { DEFAULT_TEMPLATES } from "../../../../lib/mail/email-defaults.ts";
import { emailEditorPath } from "../../../../lib/mail/email-types.ts";
import { senderAddressOfStatus } from "../../../../lib/mail/mail-status.ts";
import { requireSettingsPage } from "../../../../lib/server/settings-access.ts";
import { loadEmailsPage } from "./load.ts";
import "./emails.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: EMAILS_TEXT.title };

export default async function EmailsSettingsPage() {
  const { canEdit } = await requireSettingsPage("emails");
  const { settings, mail } = await loadEmailsPage();
  return (
    <div className="emails-page">
      <h1 className="dx-settings-title">{EMAILS_TEXT.title}</h1>
      <p className="settings-intro">{EMAILS_TEXT.intro}</p>
      <StatusBanner status={mail} />
      <SenderCard saved={{ senderName: settings.senderName, replyTo: settings.replyTo, footer: settings.footer }} senderAddress={senderAddressOfStatus(mail)} canEdit={canEdit} />
      <TemplateList saved={settings.templates} defaults={DEFAULT_TEMPLATES} hrefOf={emailEditorPath} />
      <p className="settings-note emails-footnote">
        {EMAILS_TEXT.teamNotices} <Link className="ui-link" href={settingsPath("notifications")}>{EMAILS_TEXT.teamNoticesLink}</Link>.
      </p>
    </div>
  );
}
