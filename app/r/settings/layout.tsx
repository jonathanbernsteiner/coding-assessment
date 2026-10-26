import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SettingsNav } from "../../../components/admin/settings/settings-nav.tsx";
import { SettingsTop } from "../../../components/admin/settings/settings-top.tsx";
import { titleTemplate } from "../../../lib/admin/page-title.ts";
import "./settings.css";
import "./settings-forms.css";

/** "Team · Settings · Coding Assessment": every section page names itself. */
export const metadata: Metadata = { title: titleTemplate("Settings") };

/**
 * Settings: the topbar with "Settings › <section>", the settings column beside the app sidebar, the open
 * section next to it. A section page starts with its own h1 and checks the session itself.
 */
export default function SettingsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="dx-page">
      <SettingsTop />
      <div className="settings-layout">
        <SettingsNav />
        <div className="settings-content">{children}</div>
      </div>
    </div>
  );
}
