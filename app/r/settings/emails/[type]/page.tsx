import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TemplateEditor } from "../../../../../components/settings/emails/template-editor.tsx";
import { SETTINGS_TEXT } from "../../../../../components/settings/texts.ts";
import { DEFAULT_TEMPLATES } from "../../../../../lib/mail/email-defaults.ts";
import { EMAIL_TYPE_INFO, isEmailType } from "../../../../../lib/mail/email-types.ts";
import { senderAddressOfStatus } from "../../../../../lib/mail/mail-status.ts";
import { requireSettingsPage } from "../../../../../lib/server/settings-access.ts";
import { loadEmailsPage, SAMPLE_NAME } from "../load.ts";
import "../emails.css";

export const dynamic = "force-dynamic";

interface EmailEditorPageProps {
  readonly params: Promise<{ type: string }>;
}

export async function generateMetadata({ params }: EmailEditorPageProps): Promise<Metadata> {
  const { type } = await params;
  return { title: isEmailType(type) ? `${EMAIL_TYPE_INFO[type].label} · Emails` : "Emails" };
}

/** Settings > Emails > <email>: its editor beside the live preview, "Send a test to me" at the top right. */
export default async function EmailEditorPage({ params }: EmailEditorPageProps) {
  const { type } = await params;
  if (!isEmailType(type)) notFound();
  const { canEdit } = await requireSettingsPage("emails");
  const { settings, samples, mail, isIntact } = await loadEmailsPage();
  return (
    <>
      {isIntact ? null : <p className="settings-failed" role="alert">{SETTINGS_TEXT.unreadable}</p>}
      <TemplateEditor
        type={type}
        info={EMAIL_TYPE_INFO[type]}
        settings={settings}
        defaults={DEFAULT_TEMPLATES[type]}
        sample={samples[type]}
        sampleName={SAMPLE_NAME}
        senderAddress={senderAddressOfStatus(mail)}
        canEdit={canEdit}
      />
    </>
  );
}
