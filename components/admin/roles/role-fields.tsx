"use client";

import { type RoleForm, roleTitleLengthIssue } from "../../../lib/roles/schema.ts";
import { employmentTypeOptions, locationOptions, teamOptions } from "../../../lib/roles/options.ts";
import { Field, Input, Select } from "../ui/field.tsx";
import { ROLE_TEXT } from "./texts.ts";

interface RoleFieldsProps {
  readonly draft: RoleForm;
  readonly onChange: (next: Partial<RoleForm>) => void;
  /** "row" on the Settings tab (label left, control right), "stack" in the dialog. */
  readonly layout: "stack" | "row";
  readonly autoFocusTitle?: boolean;
}

/** Title, Team, Location and Employment type: the same four fields in New role and in the Details card, the selects never the system popup; a title over the limit says so under the box instead of being cut. */
export function RoleFields({ draft, onChange, layout, autoFocusTitle = false }: RoleFieldsProps) {
  return (
    <>
      <Field label={ROLE_TEXT.title} layout={layout} error={roleTitleLengthIssue(draft.title)}>
        <Input name="title" autoComplete="off" required placeholder={ROLE_TEXT.titlePlaceholder} value={draft.title} autoFocus={autoFocusTitle} onChange={(event) => onChange({ title: event.target.value })} />
      </Field>
      <Field label={ROLE_TEXT.team} layout={layout}>
        <Select name="team" aria-label={ROLE_TEXT.team} value={draft.team} options={teamOptions(draft.team)} onChange={(event) => onChange({ team: event.target.value })} />
      </Field>
      <Field label={ROLE_TEXT.location} layout={layout}>
        <Select name="location" aria-label={ROLE_TEXT.location} value={draft.location} options={locationOptions(draft.location)} onChange={(event) => onChange({ location: event.target.value })} />
      </Field>
      <Field label={ROLE_TEXT.employmentType} layout={layout}>
        <Select name="employmentType" aria-label={ROLE_TEXT.employmentType} value={draft.employmentType} options={employmentTypeOptions()} onChange={(event) => onChange({ employmentType: event.target.value as RoleForm["employmentType"] })} />
      </Field>
    </>
  );
}
