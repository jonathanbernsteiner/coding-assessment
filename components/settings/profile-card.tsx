"use client";

import { type FormEvent, useState, useTransition } from "react";
import { saveProfileAction } from "../../app/r/settings/individual/actions.ts";
import { profileFormSchema } from "../../lib/team/forms.ts";
import { displayNameOf, initialsOf, MAX_DISPLAY_NAME_LENGTH } from "../../lib/team/display-name.ts";
import { joinName } from "../../lib/team/names.ts";
import { MAX_MEMBER_NAME_LENGTH } from "../../lib/team/schema.ts";
import { Button } from "../admin/ui/button.tsx";
import { Card } from "../admin/ui/card.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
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

/**
 * The Profile card: the avatar, the
 * name and email on top, then Display name, First name, Last name and Email stacked, the current
 * password while the email is new, and Save.
 */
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

  const name = joinName(saved);
  return (
    <Card title={TEXT.profile} label={TEXT.profile}>
      <div className="profile-who">
        <span className="profile-avatar" aria-hidden="true">{displayNameOf({ name: joinName(values), displayName: values.displayName })}</span>
        <span className="profile-text">
          <span className="profile-name">{name}</span>
          {saved.email === "" ? null : <span className="profile-email">{saved.email}</span>}
        </span>
      </div>
      {isLocked ? <CalmLine>{TEXT.sharedLogin}</CalmLine> : null}
      <form className="profile-form" onSubmit={save} noValidate aria-label={TEXT.profile}>
        <fieldset className="settings-fieldset" disabled={isLocked || isPending}>
          <Field label={TEXT.displayName} hint={TEXT.displayNameHint} error={problem ?? undefined}>
            <Input name="displayName" value={shownDisplayName(values)} maxLength={MAX_DISPLAY_NAME_LENGTH} autoComplete="off" onChange={(event) => change({ displayName: event.target.value })} />
          </Field>
          <Field label={TEXT.firstName}>
            <Input name="firstName" value={values.firstName} maxLength={MAX_MEMBER_NAME_LENGTH} autoComplete="given-name" onChange={(event) => change({ firstName: event.target.value })} />
          </Field>
          <Field label={TEXT.lastName}>
            <Input name="lastName" value={values.lastName} maxLength={MAX_MEMBER_NAME_LENGTH} autoComplete="family-name" onChange={(event) => change({ lastName: event.target.value })} />
          </Field>
          <Field label={TEXT.contactEmail} hint={TEXT.contactEmailHint}>
            <Input name="email" type="email" value={values.email} autoComplete="email" onChange={(event) => change({ email: event.target.value })} />
          </Field>
          {isNewEmail && !isLocked ? (
            <Field label={TEXT.currentPassword} hint={TEXT.emailPasswordHint}>
              <Input name="currentPassword" type="password" value={currentPassword} autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} />
            </Field>
          ) : null}
        </fieldset>
        <div className="profile-actions">
          <StatusLine status={status} />
          {isLocked ? null : <Button type="submit" variant="primary" isBusy={isPending} disabled={!isDirty || problem !== null}>{isPending ? SETTINGS_TEXT.saving : SETTINGS_TEXT.save}</Button>}
        </div>
      </form>
    </Card>
  );
}
