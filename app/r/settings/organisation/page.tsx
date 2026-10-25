import type { Metadata } from "next";
import { ConfigRow, SettingsCard } from "../../../../components/admin/settings/settings-rows.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { requireSettingsPage } from "../../../../lib/server/settings-access.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Organisation" };

const TEXT = SETTINGS_TEXT.organisation;
const RETENTION = SETTINGS_TEXT.retention;

/** Settings > Organisation: the Retention card (the former Retention page). The emails have their own section, Emails. */
export default async function OrganisationSettingsPage() {
  await requireSettingsPage("organisation");
  return (
    <>
      <h1 className="dx-settings-title">{TEXT.title}</h1>
      <p className="settings-intro">{TEXT.intro}</p>
      <h2 className="dx-settings-heading">{RETENTION.title}</h2>
      <SettingsCard>
        <ConfigRow label={RETENTION.rule} hint={RETENTION.detail}>
          <span className="settings-value">{RETENTION.automatic}</span>
        </ConfigRow>
      </SettingsCard>
    </>
  );
}
