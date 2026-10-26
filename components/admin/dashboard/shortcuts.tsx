"use client";

import Link from "next/link";
import { useState } from "react";
import { CHALLENGES_PATH } from "../../../lib/challenges/catalog.ts";
import { ROLES_PATH } from "../../../lib/challenges/roles.ts";
import type { InviteSetup } from "../../../lib/server/invite-setup.ts";
import { SUBMISSIONS_PATH } from "../../../lib/submissions/params.ts";
import { ArrowUpRightIcon } from "../board/board-icons.tsx";
import { InviteDialog } from "../invite-dialog.tsx";
import { DASHBOARD_TEXT } from "../texts.ts";

const PAGES = [
  { label: DASHBOARD_TEXT.submissions, href: SUBMISSIONS_PATH },
  { label: DASHBOARD_TEXT.assessments, href: CHALLENGES_PATH },
  { label: DASHBOARD_TEXT.roles, href: ROLES_PATH },
] as const;

/** Invite opens the same dialog as the topbar's Invite, then Submissions, Assessments and Roles. */
export function Shortcuts({ challenges, isMailReady }: InviteSetup) {
  const [isInviting, setInviting] = useState(false);
  return (
    <nav className="dash-shortcuts" aria-label={DASHBOARD_TEXT.shortcuts}>
      <button type="button" className="dash-pill" onClick={() => setInviting(true)}>
        {DASHBOARD_TEXT.invite}
        <ArrowUpRightIcon />
      </button>
      {PAGES.map((page) => (
        <Link key={page.href} className="dash-pill" href={page.href}>
          {page.label}
          <ArrowUpRightIcon />
        </Link>
      ))}
      {isInviting ? <InviteDialog isMailReady={isMailReady} challenges={challenges} onClose={() => setInviting(false)} /> : null}
    </nav>
  );
}
