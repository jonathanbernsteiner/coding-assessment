import { EmailSettingsForm } from "../../../../components/settings/email-settings-form.tsx";
import { SETTINGS_TEXT } from "../../../../components/settings/texts.ts";
import { requireSettingsPage } from "../../../../lib/server/settings-access.ts";
import { loadEmailForm } from "./load.ts";
import "../settings-forms.css";

export const dynamic = "force-dynamic";

/** Email settings (by URL; the Organisation page links nothing here any more): sender name, reply-to, the invitation's subject and text, with a live preview. */
export default async function EmailSettingsPage() {
  const { canEdit } = await requireSettingsPage("email");
  return (
    <>
      <h1 className="dx-settings-title">{SETTINGS_TEXT.email.title}</h1>
      <p className="settings-intro">{SETTINGS_TEXT.email.intro}</p>
      <EmailSettingsForm {...await loadEmailForm(canEdit)} />
    </>
  );
}
