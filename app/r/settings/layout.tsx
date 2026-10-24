import type { ReactNode } from "react";
import { SettingsNav } from "../../../components/admin/settings/settings-nav.tsx";
import { SettingsTop } from "../../../components/admin/settings/settings-top.tsx";
import "./settings.css";

/**
 * Settings: the topbar with "Settings › <section>", the section links on the left, the open section
 * beside them in a 704 px column. A section page starts with its own h1 and checks the session itself.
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
