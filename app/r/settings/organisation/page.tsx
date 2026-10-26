import type { Metadata } from "next";
import { OrganisationForm } from "../../../../components/settings/organisation/organisation-form.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { requireSettingsPage, settingsRepository } from "../../../../lib/server/settings-access.ts";
import { loadOrganisationForPage } from "../../../../lib/settings/organisation.ts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: SETTINGS_TEXT.organisation.title };

const TEXT = SETTINGS_TEXT.organisation;

/** Settings > Organisation: the company name and candidate contact (candidate pages, emails) and how long recordings are kept (the daily retention job). */
export default async function OrganisationSettingsPage() {
  const { canEdit } = await requireSettingsPage("organisation");
  const { organisation, isIntact } = await loadOrganisationForPage(settingsRepository());
  return (
    <>
      <h1 className="dx-settings-title">{TEXT.title}</h1>
      <p className="settings-intro">{TEXT.intro}</p>
      {/* Defaults stand in for what could not be read: the page says so instead of passing them off as saved. */}
      {isIntact ? null : <p className="settings-failed" role="alert">{SETTINGS_TEXT.unreadable}</p>}
      <OrganisationForm saved={organisation} canEdit={canEdit} />
    </>
  );
}
