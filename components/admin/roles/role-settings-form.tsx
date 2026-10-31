"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { markFilledAction, reopenRoleAction, type RoleResult, updateRoleAction } from "../../../app/r/roles/actions.ts";
import type { KnownChoices } from "../../../lib/roles/options.ts";
import { type Role, type RoleForm, roleTitleLengthIssue } from "../../../lib/roles/schema.ts";
import { type TopbarSaveNote, type TopbarSaveState, useTopbarSave } from "../topbar-save.tsx";
import { Button } from "../ui/button.tsx";
import { Card } from "../ui/card.tsx";
import { DeleteRoleCard } from "./delete-role-card.tsx";
import { RoleFields } from "./role-fields.tsx";
import { CircleCheckIcon } from "../ui/icons.tsx";
import { RotateIcon } from "./role-icons.tsx";
import { ROLE_TEXT } from "./texts.ts";

type Status = { readonly isOk: boolean; readonly message: string } | null;

/** The Details form, which the topbar's Save submits (`form` attribute), so Enter in the title still saves. */
const DETAILS_FORM_ID = "role-details";

/** What the topbar's Save shows before the form runs: off until something changed (app/r/roles/[roleId]/settings/page.tsx). */
export const ROLE_SAVE_INITIAL: TopbarSaveState = { formId: DETAILS_FORM_ID, label: ROLE_TEXT.save, isBusy: false, isDisabled: true, note: null };

/** The line beside Save: the outcome ("Saved." or the error), else "Unsaved changes." while the fields differ. */
function saveNoteOf(status: Status, isDirty: boolean): TopbarSaveNote | null {
  if (status !== null) return { text: status.message, kind: status.isOk ? "status" : "alert" };
  return isDirty ? { text: ROLE_TEXT.unsaved, kind: "plain" } : null;
}

const draftOf = (role: Role): RoleForm => ({ title: role.title, team: role.team, locations: [...role.locations], employmentType: role.employmentType });
const isSame = (a: RoleForm, b: RoleForm) => JSON.stringify(a) === JSON.stringify(b);

function StatusLine({ status }: { readonly status: Status }) {
  if (status === null) return null;
  return <span className={status.isOk ? "role-settings-note" : "role-settings-error"} role={status.isOk ? "status" : "alert"}>{status.message}</span>;
}

interface VisibilityCardProps {
  readonly role: Role;
  readonly isPending: boolean;
  readonly status: Status;
  readonly onToggle: () => void;
}

/** STATUS: "Role is open" with Mark as filled; once filled, the reopen line with Reopen role. */
function VisibilityCard({ role, isPending, status, onToggle }: VisibilityCardProps) {
  return (
    <>
    <Card padding="none" label={ROLE_TEXT.status}>
      <div className="dx-row">
        <span className="dx-row-label">
          <span className="dx-row-name">{role.isOpen ? ROLE_TEXT.isOpen : ROLE_TEXT.closed}</span>
          <span className="dx-row-hint">{role.isOpen ? ROLE_TEXT.openHint : ROLE_TEXT.closedHint}</span>
        </span>
        <span className="dx-row-control">
          <Button icon={role.isOpen ? <CircleCheckIcon /> : <RotateIcon />} isBusy={isPending} onClick={onToggle}>
            {role.isOpen ? ROLE_TEXT.markFilled : ROLE_TEXT.reopen}
          </Button>
        </span>
      </div>
    </Card>
    {status === null ? null : <div className="role-settings-status"><StatusLine status={status} /></div>}
    </>
  );
}

/** A role's Settings tab: the DETAILS card (its Save in the topbar), the STATUS card, then the danger zone; every save compares the version the page loaded. */
export function RoleSettingsForm({ role, known, canDelete }: { readonly role: Role; readonly known: KnownChoices; readonly canDelete: boolean }) {
  const router = useRouter();
  const [stored, setStored] = useState(role);
  const [draft, setDraft] = useState<RoleForm>(draftOf(role));
  const [status, setStatus] = useState<Status>(null);
  const [visibility, setVisibility] = useState<Status>(null);
  const [isPending, startWork] = useTransition();
  const isDirty = !isSame(draft, draftOf(stored));
  const change = (next: Partial<RoleForm>) => {
    setDraft((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const apply = (work: () => Promise<RoleResult>, done: string, report: (status: Status) => void) =>
    startWork(async () => {
      const result = await work();
      if (!result.ok) return report({ isOk: false, message: result.message });
      setStored(result.role);
      setDraft(draftOf(result.role));
      report({ isOk: true, message: done });
      router.refresh();
    });
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply(() => updateRoleAction(stored.id, stored.version, draft), ROLE_TEXT.saved, setStatus);
  };
  useTopbarSave({ formId: DETAILS_FORM_ID, label: isPending ? ROLE_TEXT.saving : ROLE_TEXT.save, isBusy: isPending, isDisabled: !isDirty || roleTitleLengthIssue(draft.title) !== null, note: saveNoteOf(status, isDirty) });
  const toggle = () =>
    stored.isOpen
      ? apply(() => markFilledAction(stored.id, stored.version), ROLE_TEXT.marked, setVisibility)
      : apply(() => reopenRoleAction(stored.id, stored.version), ROLE_TEXT.reopened, setVisibility);

  return (
    <div className="role-settings">
      <form id={DETAILS_FORM_ID} onSubmit={save} noValidate>
        <h2 className="dx-settings-heading">{ROLE_TEXT.details}</h2>
        <Card padding="none" label={ROLE_TEXT.details}>
          <RoleFields draft={draft} onChange={change} known={known} layout="row" />
        </Card>
      </form>
      <h2 className="dx-settings-heading">{ROLE_TEXT.status}</h2>
      <VisibilityCard role={stored} isPending={isPending} status={visibility} onToggle={toggle} />
      <h2 className="dx-settings-heading">{ROLE_TEXT.dangerZone}</h2>
      <DeleteRoleCard role={stored} canDelete={canDelete} />
    </div>
  );
}
