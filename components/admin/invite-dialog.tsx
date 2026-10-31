"use client";

import Link from "next/link";
import { type FormEvent, useState, useTransition } from "react";
import { z } from "zod";
import { type InviteResult, inviteAction } from "../../app/r/invites/actions.ts";
import { CHALLENGES_PATH } from "../../lib/challenges/catalog.ts";
import type { ChallengeChoice } from "../../lib/challenges/schema.ts";
import { CopyButton } from "../copy-button.tsx";
import { INVITE_TEXT } from "./invite/texts.ts";
import { Button } from "./ui/button.tsx";
import { Dialog, DialogFooter } from "./ui/dialog.tsx";
import { Field, Input, Select } from "./ui/field.tsx";

type Sent = Extract<InviteResult, { ok: true }>;
const MAX_NAME_LENGTH = 200;
const emailSchema = z.email();

interface FieldIssues {
  readonly name: string | null;
  readonly email: string | null;
}

/** The sentence under each field before anything is sent; the server checks again. */
function issuesOf(name: string, email: string): FieldIssues {
  return {
    name: name.trim() === "" ? INVITE_TEXT.nameMissing : null,
    email: emailSchema.safeParse(email.trim()).success ? null : INVITE_TEXT.emailInvalid,
  };
}

/** "role": opened from a role's board (its challenges only); "any": from a page without that context (the dashboard, Submissions, a challenge). */
export type InviteScope = "role" | "any";

function SentView({ sent, onClose }: { readonly sent: Sent; readonly onClose: () => void }) {
  return (
    <>
      <p role="status">{sent.isEmailed ? INVITE_TEXT.emailed(sent.email) : INVITE_TEXT.created(sent.name)}</p>
      {sent.isEmailed ? null : (
        <>
          {sent.notice === null ? null : <p className="notice-line">{sent.notice}</p>}
          <div className="command">
            <code>{sent.link}</code>
            <CopyButton text={sent.link} />
          </div>
        </>
      )}
      <DialogFooter>
        <Button variant="primary" onClick={onClose}>{INVITE_TEXT.close}</Button>
      </DialogFooter>
    </>
  );
}

/** Why Invite (or Bulk upload) has nothing to offer, and the way to Challenges. */
export function NoChallengeNotice({ scope = "any" }: { readonly scope?: InviteScope }) {
  return (
    <p className="error" role="alert">
      {scope === "role" ? INVITE_TEXT.noRoleChallenge : INVITE_TEXT.noChallenge} <Link href={CHALLENGES_PATH}>{INVITE_TEXT.noChallengeLink}</Link>.
    </p>
  );
}

interface ChallengeFieldProps {
  readonly challenges: readonly ChallengeChoice[];
  readonly value: string;
  readonly showsRole: boolean;
  readonly onChange: (id: string) => void;
}

/** Which challenge, with the role it hires for under it. Empty when nothing takes invites. */
function ChallengeField({ challenges, value, showsRole, onChange }: ChallengeFieldProps) {
  const role = challenges.find((challenge) => challenge.id === value)?.role;
  const hint = showsRole && role !== undefined ? INVITE_TEXT.forRole(role) : undefined;
  return (
    <Field label={INVITE_TEXT.assessment} hint={hint}>
      <Select name="challengeId" disabled={challenges.length === 0} value={value} options={challenges.map(({ id, title }) => ({ value: id, label: title }))} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

export interface InviteDialogProps {
  readonly isMailReady: boolean;
  /** The challenges to invite to: live ones of open roles (lib/challenges/invite-choices.ts), the default first. */
  readonly challenges: readonly ChallengeChoice[];
  readonly onClose: () => void;
  /** The challenge picked when the dialog opens (a challenge's own page); the first one when left out or not offered. */
  readonly initialChallengeId?: string;
  /** "role" on a role's board: the empty notice speaks of the role and the role line under the field is left out. Default "any". */
  readonly scope?: InviteScope;
}

/** "Invite candidate", the one invite dialog every page opens: Name, Email, Assessment, then Invite. */
export function InviteDialog({ isMailReady, challenges, onClose, initialChallengeId, scope = "any" }: InviteDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const initial = challenges.find((challenge) => challenge.id === initialChallengeId) ?? challenges[0];
  const [challengeId, setChallengeId] = useState(initial?.id ?? "");
  const [issues, setIssues] = useState<FieldIssues>({ name: null, email: null });
  const [isPending, startSend] = useTransition();
  const hasChallenge = challenges.length > 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const found = issuesOf(String(data.get("name") ?? ""), String(data.get("email") ?? ""));
    setIssues(found);
    if (found.name !== null || found.email !== null) return;
    startSend(async () => {
      setError(null);
      const result = await inviteAction({ name: data.get("name"), email: data.get("email"), challengeId });
      if (result.ok) setSent(result);
      else setError(result.message);
    });
  };

  if (sent !== null) {
    return (
      <Dialog title={INVITE_TEXT.title} onClose={onClose}>
        <SentView sent={sent} onClose={onClose} />
      </Dialog>
    );
  }
  return (
    <Dialog title={INVITE_TEXT.title} onClose={onClose}>
      <form className="admin-form" onSubmit={submit} noValidate>
        <Field label={INVITE_TEXT.name} error={issues.name}>
          <Input name="name" autoComplete="off" required maxLength={MAX_NAME_LENGTH} placeholder={INVITE_TEXT.namePlaceholder} autoFocus />
        </Field>
        <Field label={INVITE_TEXT.email} error={issues.email}>
          <Input name="email" type="email" autoComplete="off" required placeholder={INVITE_TEXT.emailPlaceholder} />
        </Field>
        <ChallengeField challenges={challenges} value={challengeId} showsRole={scope === "any"} onChange={setChallengeId} />
        {hasChallenge ? null : <NoChallengeNotice scope={scope} />}
        {isMailReady ? null : <p className="notice-line">{INVITE_TEXT.mailNotReady}</p>}
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{INVITE_TEXT.cancel}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={!hasChallenge}>{isPending ? INVITE_TEXT.sending : INVITE_TEXT.send}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
