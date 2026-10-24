import type { ReactNode } from "react";
import { SettingsNav } from "../../../components/admin/settings/settings-nav.tsx";
import "./settings.css";

/**
 * Settings: the section links on the left, the open section beside them. A section page starts
 * with its own PageHeader, as every admin page does, and checks the session itself.
 */
export default function SettingsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="settings-layout">
      <SettingsNav />
      <div className="settings-content">{children}</div>
    </div>
  );
}
