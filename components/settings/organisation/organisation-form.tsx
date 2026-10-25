"use client";

import { type FormEvent, useState, useTransition } from "react";
import { saveOrganisationAction } from "../../../app/r/settings/organisation/actions.ts";
import { MAX_COMPANY_NAME_LENGTH, type OrganisationField, organisationFieldProblems, type OrganisationSettings, RETENTION_MONTH_CHOICES, retentionLabel } from "../../../lib/settings/organisation.ts";
import { ConfigRow, ReadOnlyValue, SettingsCard } from "../../admin/settings/settings-rows.tsx";
import { Button } from "../../admin/ui/button.tsx";
import { Input, Select } from "../../admin/ui/field.tsx";
import { CalmLine, type SaveStatus, StatusLine } from "../status-lines.tsx";
import { useUnsavedGuard } from "../use-unsaved-guard.ts";
import { SETTINGS_TEXT } from "../texts.ts";

interface OrganisationFormProps {
  readonly saved: OrganisationSettings;
  /** Owners change settings; reviewers see them. */
  readonly canEdit: boolean;
}

const TEXT = SETTINGS_TEXT.organisation;
const FIELDS: readonly OrganisationField[] = ["companyName", "contactEmail", "retentionMonths"];
/** The Select's value for "Keep" (null). */
const KEEP = "keep";
const RETENTION_OPTIONS = [...RETENTION_MONTH_CHOICES.map((months) => ({ value: String(months), label: retentionLabel(months) })), { value: KEEP, label: retentionLabel(null) }];

const isSame = (a: OrganisationSettings, b: OrganisationSettings) => FIELDS.every((field) => a[field] === b[field]);
const errorOf = (problems: readonly string[] | undefined) => (problems === undefined ? undefined : problems.join(" "));
const retentionOf = (value: string): number | null => (value === KEEP ? null : Number(value));

export function OrganisationForm({ saved, canEdit }: OrganisationFormProps) {
  const [values, setValues] = useState<OrganisationSettings>(saved);
  const [stored, setStored] = useState<OrganisationSettings>(saved);
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const problems = organisationFieldProblems(values);
  const isDirty = !isSame(values, stored);
  useUnsavedGuard(canEdit && isDirty, TEXT.leave);

  const change = (next: Partial<OrganisationSettings>) => {
    setValues((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSave(async () => {
      const result = await saveOrganisationAction(values);
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      setStored(result.settings);
      setValues(result.settings);
      setStatus({ isOk: true, message: SETTINGS_TEXT.saved });
    });
  };

  return (
    <form className="settings-form" onSubmit={save} noValidate aria-label={TEXT.title}>
      {canEdit ? null : <CalmLine>{SETTINGS_TEXT.ownersOnly}</CalmLine>}
      <fieldset className="settings-fieldset" disabled={!canEdit || isPending}>
        <h2 className="dx-settings-heading">{TEXT.company}</h2>
        <SettingsCard>
          <ConfigRow label={TEXT.companyName} hint={TEXT.companyNameHint} error={canEdit ? errorOf(problems.companyName) : undefined}>
            {canEdit ? <Input aria-label={TEXT.companyName} name="companyName" value={values.companyName} maxLength={MAX_COMPANY_NAME_LENGTH} onChange={(event) => change({ companyName: event.target.value })} /> : <ReadOnlyValue label={TEXT.companyName} value={values.companyName} />}
          </ConfigRow>
          <ConfigRow label={TEXT.contactEmail} hint={TEXT.contactEmailHint} error={canEdit ? errorOf(problems.contactEmail) : undefined}>
            {canEdit ? <Input aria-label={TEXT.contactEmail} name="contactEmail" type="email" value={values.contactEmail} onChange={(event) => change({ contactEmail: event.target.value })} /> : <ReadOnlyValue label={TEXT.contactEmail} value={values.contactEmail} />}
          </ConfigRow>
        </SettingsCard>
        <h2 className="dx-settings-heading">{TEXT.retention}</h2>
        <SettingsCard>
          <ConfigRow label={TEXT.keepRecordings} hint={TEXT.keepRecordingsHint}>
            {canEdit ? (
              <Select aria-label={TEXT.keepRecordings} name="retentionMonths" value={values.retentionMonths === null ? KEEP : String(values.retentionMonths)} options={RETENTION_OPTIONS} onChange={(event) => change({ retentionMonths: retentionOf(event.target.value) as OrganisationSettings["retentionMonths"] })} />
            ) : (
              <ReadOnlyValue label={TEXT.keepRecordings} value={retentionLabel(values.retentionMonths)} />
            )}
          </ConfigRow>
        </SettingsCard>
        {canEdit ? (
          <div className="dx-settings-actions">
            {status === null && isDirty ? <span className="settings-unsaved">{SETTINGS_TEXT.unsaved}</span> : <StatusLine status={status} />}
            <Button type="submit" variant="primary" isBusy={isPending} disabled={Object.keys(problems).length > 0 || !isDirty}>{isPending ? SETTINGS_TEXT.saving : SETTINGS_TEXT.save}</Button>
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}
