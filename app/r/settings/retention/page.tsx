import { Card } from "../../../../components/admin/ui/card.tsx";
import { PageHeader } from "../../../../components/admin/ui/page-header.tsx";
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
      <PageHeader title={TEXT.title} />
      <Card title={TEXT.rule} className="settings-narrow">
        <p className="settings-note">{TEXT.detail}</p>
      </Card>
    </>
  );
}
