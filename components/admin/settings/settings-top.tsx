"use client";

import { usePathname } from "next/navigation";
import { activeSettingsSection, SETTINGS_PATH, SETTINGS_SECTIONS } from "../../../lib/admin/settings.ts";
import { EMAIL_TYPE_INFO, isEmailType } from "../../../lib/mail/email-types.ts";
import { type Crumb, PageTop } from "../page-top.tsx";
import { SETTINGS_TOPBAR_SLOT_ID } from "./topbar-actions.tsx";

const SETTINGS_LABEL = "Settings";

/** The email an editor page is about (/r/settings/emails/<type>); null elsewhere. */
function emailLabelOf(pathname: string): string | null {
  const type = /^\/r\/settings\/emails\/([^/]+)$/.exec(pathname)?.[1];
  return isEmailType(type) ? EMAIL_TYPE_INFO[type].label : null;
}

/**
 * The topbar of every settings page: crumbs "Settings › <section>", or "Settings › Emails › <email>" in
 * an email's editor (the h1 sits in the body), and at the right the page's primary button (TopbarActions).
 */
export function SettingsTop() {
  const pathname = usePathname();
  const active = activeSettingsSection(pathname);
  const section = SETTINGS_SECTIONS.find((candidate) => candidate.id === active) ?? null;
  const email = emailLabelOf(pathname);
  const crumbs: readonly Crumb[] = [{ label: SETTINGS_LABEL, href: SETTINGS_PATH }, ...(email !== null && section !== null ? [{ label: section.label, href: section.href }] : [])];
  return <PageTop crumbs={crumbs} current={email ?? section?.label} isPageTitle={false} actions={<div id={SETTINGS_TOPBAR_SLOT_ID} className="settings-topbar-slot" />} />;
}
