import type { Metadata } from "next";
import { ConfigRow, SettingsCard } from "../../../../components/admin/settings/settings-rows.tsx";
import { EmailSettingsForm } from "../../../../components/settings/email-settings-form.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { requireSettingsPage } from "../../../../lib/server/settings-access.ts";
import { loadEmailForm } from "../email/load.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Organisation" };

const TEXT = SETTINGS_TEXT.organisation;
const RETENTION = SETTINGS_TEXT.retention;

/** Settings > Organisation: the Email settings card (the former Email page) and the Retention card (the former Retention page). */
export default async function OrganisationSettingsPage() {
  const { canEdit } = await requireSettingsPage("organisation");
  return (
    <>
      <h1 className="dx-settings-title">{TEXT.title}</h1>
      <p className="settings-intro">{TEXT.intro}</p>
      <EmailSettingsForm {...await loadEmailForm(canEdit)} />
      <h2 className="dx-settings-heading">{RETENTION.heading}</h2>
      <SettingsCard>
        <ConfigRow label={RETENTION.rule} hint={RETENTION.detail}>
          <span className="settings-value">{RETENTION.automatic}</span>
        </ConfigRow>
      </SettingsCard>
    </>
  );
}
