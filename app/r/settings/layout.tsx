import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SettingsTop } from "../../../components/admin/settings/settings-top.tsx";
import { titleTemplate } from "../../../lib/admin/page-title.ts";
import "./settings.css";
import "./settings-forms.css";

export const metadata: Metadata = { title: titleTemplate("Settings") };

/**
 * Settings: the topbar with "Settings › <section>", the open section in a 704 px column (the section
 * links are the sidebar's on these pages, components/admin/shell). A section page starts with its own
 * h1 and checks the session itself.
 */
export default function SettingsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="dx-page">
      <SettingsTop />
      <div className="settings-content">{children}</div>
    </div>
  );
}
