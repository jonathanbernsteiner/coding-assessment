"use client";

import { employmentTypeOptions, type KnownChoices } from "../../../lib/roles/options.ts";
import { type RoleForm, roleTitleLengthIssue } from "../../../lib/roles/schema.ts";
import { Field, Input, Select } from "../ui/field.tsx";
import { ChoicePicker } from "./choice-picker.tsx";
import { ROLE_TEXT } from "./texts.ts";

interface RoleFieldsProps {
  readonly draft: RoleForm;
  readonly onChange: (next: Partial<RoleForm>) => void;
  /** Every team and location on offer: the fixed ones and the ones roles already use. */
  readonly known: KnownChoices;
  /** "row" on the Settings tab (label left, control right), "stack" in the dialog. */
  readonly layout: "stack" | "row";
  readonly autoFocusTitle?: boolean;
}

/**
 * Title, Team, Location and Employment type: the same four fields in New role and in the Details card.
 * Team and Location are pickers that also take a typed new value (kept for the next role); Location
 * takes several. Never the system popup; a title
 * over the limit says so under the box instead of being cut.
 */
export function RoleFields({ draft, onChange, known, layout, autoFocusTitle = false }: RoleFieldsProps) {
  return (
    <>
      <Field label={ROLE_TEXT.title} layout={layout} error={roleTitleLengthIssue(draft.title)}>
        <Input name="title" autoComplete="off" required placeholder={ROLE_TEXT.titlePlaceholder} value={draft.title} autoFocus={autoFocusTitle} onChange={(event) => onChange({ title: event.target.value })} />
      </Field>
      <Field label={ROLE_TEXT.team} layout={layout}>
        <ChoicePicker label={ROLE_TEXT.team} options={known.teams} value={draft.team === "" ? [] : [draft.team]} isMultiple={false} onChange={(next) => onChange({ team: next[0] ?? "" })} />
      </Field>
      <Field label={ROLE_TEXT.location} layout={layout} hint={layout === "stack" ? ROLE_TEXT.locationHint : undefined}>
        <ChoicePicker label={ROLE_TEXT.location} options={known.locations} value={draft.locations} isMultiple onChange={(next) => onChange({ locations: [...next] })} />
      </Field>
      <Field label={ROLE_TEXT.employmentType} layout={layout}>
        <Select name="employmentType" aria-label={ROLE_TEXT.employmentType} value={draft.employmentType} options={employmentTypeOptions()} onChange={(event) => onChange({ employmentType: event.target.value as RoleForm["employmentType"] })} />
      </Field>
    </>
  );
}
