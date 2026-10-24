import { ConfigRow, SettingsCard } from "../../../../components/admin/settings/settings-rows.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { requireSettingsPage } from "../../../../lib/server/settings-access.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";

const TEXT = SETTINGS_TEXT.retention;

/** Retention: read only. The rule lives in lib/walkthrough/retention.ts; /api/cron/retention applies it daily (vercel.json). */
export default async function RetentionSettingsPage() {
  await requireSettingsPage("retention");
  return (
    <>
      <h1 className="dx-settings-title">{TEXT.title}</h1>
      <h2 className="dx-settings-heading">{TEXT.heading}</h2>
      <SettingsCard>
        <ConfigRow label={TEXT.rule} hint={TEXT.detail}>
          <span className="settings-value">{TEXT.automatic}</span>
        </ConfigRow>
      </SettingsCard>
    </>
  );
}
