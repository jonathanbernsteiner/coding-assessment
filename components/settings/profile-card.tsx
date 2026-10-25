"use client";

import { type FormEvent, useState, useTransition } from "react";
import { saveProfileAction } from "../../app/r/settings/individual/actions.ts";
import { profileFormSchema } from "../../lib/team/forms.ts";
import { displayNameOf, initialsOf, MAX_DISPLAY_NAME_LENGTH } from "../../lib/team/display-name.ts";
import { joinName } from "../../lib/team/names.ts";
import { MAX_MEMBER_NAME_LENGTH } from "../../lib/team/schema.ts";
import { ConfigRow, SettingsCard } from "../admin/settings/settings-rows.tsx";
import { Button } from "../admin/ui/button.tsx";
import { Input } from "../admin/ui/field.tsx";
import { CalmLine, type SaveStatus, StatusLine } from "./status-lines.tsx";
import { EMAIL_CHANGE_TEXT } from "../team/security-texts.ts";
import { SETTINGS_TEXT } from "./texts.ts";

export interface ProfileValues {
  /** Null: not chosen, the avatar shows the initials of the name. */
  readonly displayName: string | null;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
}

interface ProfileCardProps {
  readonly profile: ProfileValues;
  /** The shared login: the fields are read only. */
  readonly isLocked: boolean;
}

const TEXT = SETTINGS_TEXT.individual;
const FIELDS = ["displayName", "firstName", "lastName", "email"] as const;

const isSame = (a: ProfileValues, b: ProfileValues) => FIELDS.every((field) => a[field] === b[field]);

/** After Save: the new email waits for its link, or changed at once (the other logins ended), or only the rest changed. */
const savedLine = (pendingEmail: string | null, isNewEmail: boolean) => (pendingEmail !== null ? EMAIL_CHANGE_TEXT.pending(pendingEmail) : isNewEmail ? EMAIL_CHANGE_TEXT.changed : TEXT.profileSaved);

/** What the display name box shows: the chosen one, or the initials of the name as typed so far (prefilled, it follows the name). */
const shownDisplayName = (values: ProfileValues) => values.displayName ?? initialsOf(joinName(values));

/** The display name's problem as typed, for the line under its row; null when it is fine. */
function displayNameProblem(values: ProfileValues): string | null {
  const parsed = profileFormSchema.shape.displayName.safeParse(shownDisplayName(values));
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? null);
}

export function ProfileCard({ profile, isLocked }: ProfileCardProps) {
  const [values, setValues] = useState<ProfileValues>(profile);
  const [saved, setSaved] = useState<ProfileValues>(profile);
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const problem = displayNameProblem(values);
  const isDirty = !isSame(values, saved);
  // A new login email needs the current password (lib/team/email-change.ts): whoever holds the email can reset the password.
  const isNewEmail = values.email.trim().toLowerCase() !== saved.email;
  const [currentPassword, setCurrentPassword] = useState("");

  const change = (next: Partial<ProfileValues>) => {
    setValues((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSave(async () => {
      const result = await saveProfileAction({ ...values, displayName: shownDisplayName(values), ...(isNewEmail ? { currentPassword } : {}) });
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      const next = { ...values, displayName: result.displayName, email: result.email };
      setSaved(next);
      setValues(next);
      setCurrentPassword("");
      setStatus({ isOk: true, message: savedLine(result.pendingEmail, isNewEmail) });
    });
  };

  return (
    <form className="settings-form profile-form" onSubmit={save} noValidate aria-label={TEXT.profile}>
      <h2 className="dx-settings-heading">{TEXT.profile}</h2>
      {isLocked ? <CalmLine>{TEXT.sharedLogin}</CalmLine> : null}
      <fieldset className="settings-fieldset" disabled={isLocked || isPending}>
        <SettingsCard>
          <ConfigRow label={TEXT.displayName} hint={TEXT.displayNameHint} error={problem ?? undefined}>
            <span className="profile-avatar" aria-hidden="true">{displayNameOf({ name: joinName(values), displayName: values.displayName })}</span>
            <Input
              className="ui-input--short profile-display-name"
              aria-label={TEXT.displayName}
              name="displayName"
              value={shownDisplayName(values)}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              autoComplete="off"
              onChange={(event) => change({ displayName: event.target.value })}
            />
          </ConfigRow>
          <ConfigRow label={TEXT.firstName}>
            <Input aria-label={TEXT.firstName} name="firstName" value={values.firstName} maxLength={MAX_MEMBER_NAME_LENGTH} autoComplete="given-name" onChange={(event) => change({ firstName: event.target.value })} />
          </ConfigRow>
          <ConfigRow label={TEXT.lastName}>
            <Input aria-label={TEXT.lastName} name="lastName" value={values.lastName} maxLength={MAX_MEMBER_NAME_LENGTH} autoComplete="family-name" onChange={(event) => change({ lastName: event.target.value })} />
          </ConfigRow>
          <ConfigRow label={TEXT.contactEmail} hint={TEXT.contactEmailHint}>
            <Input aria-label={TEXT.contactEmail} name="email" type="email" value={values.email} autoComplete="email" onChange={(event) => change({ email: event.target.value })} />
          </ConfigRow>
          {isNewEmail && !isLocked ? (
            <ConfigRow label={TEXT.currentPassword} hint={TEXT.emailPasswordHint}>
              <Input aria-label={TEXT.currentPassword} name="currentPassword" type="password" value={currentPassword} autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} />
            </ConfigRow>
          ) : null}
        </SettingsCard>
        {isLocked ? null : (
          <div className="dx-settings-actions">
            <StatusLine status={status} />
            <Button type="submit" variant="primary" isBusy={isPending} disabled={!isDirty || problem !== null}>{isPending ? SETTINGS_TEXT.saving : SETTINGS_TEXT.save}</Button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
