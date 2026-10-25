"use client";

import { type FormEvent, useState, useTransition } from "react";
import { saveProfileAction } from "../../app/r/settings/individual/actions.ts";
import { initialsOf } from "../admin/shell/sidebar-user.tsx";
import { Button } from "../admin/ui/button.tsx";
import { Card } from "../admin/ui/card.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { joinName } from "../../lib/team/names.ts";
import { MAX_MEMBER_NAME_LENGTH } from "../../lib/team/schema.ts";
import { CalmLine, type SaveStatus, StatusLine } from "./status-lines.tsx";
import { SETTINGS_TEXT } from "./texts.ts";

export interface ProfileValues {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
}

interface ProfileCardProps {
  readonly profile: ProfileValues;
  readonly role: string;
  /** The shared login: the fields are read only. */
  readonly isLocked: boolean;
}

const TEXT = SETTINGS_TEXT.individual;

/** The Profile card: avatar initials, the name and email, then First name, Last name, Contact email and Save. */
export function ProfileCard({ profile, role, isLocked }: ProfileCardProps) {
  const [values, setValues] = useState<ProfileValues>(profile);
  const [saved, setSaved] = useState<ProfileValues>(profile);
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const name = joinName(saved);
  const isDirty = values.firstName !== saved.firstName || values.lastName !== saved.lastName || values.email !== saved.email;
  // A new login email needs the current password (lib/team/profile.ts): whoever holds the email can reset the password.
  const isNewEmail = values.email.trim().toLowerCase() !== saved.email;
  const [currentPassword, setCurrentPassword] = useState("");

  const change = (next: Partial<ProfileValues>) => {
    setValues((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startSave(async () => {
      const result = await saveProfileAction(isNewEmail ? { ...values, currentPassword } : values);
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      setSaved({ ...values, email: result.email });
      setCurrentPassword("");
      setStatus({ isOk: true, message: TEXT.profileSaved });
    });
  };

  return (
    <Card title={TEXT.profile} label={TEXT.profile}>
      <div className="profile-who">
        <span className="profile-avatar" aria-hidden="true">{initialsOf(name)}</span>
        <span className="profile-text">
          <span className="profile-name">{name}</span>
          <span className="profile-email">{saved.email === "" ? role : saved.email}</span>
        </span>
      </div>
      {isLocked ? <CalmLine>{TEXT.sharedLogin}</CalmLine> : null}
      <form className="profile-form" onSubmit={save} noValidate>
        <fieldset className="settings-fieldset" disabled={isLocked || isPending}>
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
          {isLocked ? null : <Button type="submit" variant="primary" isBusy={isPending} disabled={!isDirty}>{isPending ? SETTINGS_TEXT.saving : SETTINGS_TEXT.save}</Button>}
        </div>
      </form>
    </Card>
  );
}
