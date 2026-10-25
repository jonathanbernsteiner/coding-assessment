"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ConfirmEmailState } from "../../app/r/email/[token]/actions.ts";
import { LOGIN_PATH } from "../../lib/team/auth-paths.ts";
import { Button } from "../admin/ui/button.tsx";
import { EMAIL_CHANGE_TEXT as TEXT } from "./security-texts.ts";

interface EmailConfirmFormProps {
  /** The confirm action with this link's token bound to it. */
  readonly action: (previous: ConfirmEmailState) => Promise<ConfirmEmailState>;
  readonly newEmail: string;
}

const INITIAL: ConfirmEmailState = { kind: "idle" };

/** Confirm new email: one button; then where to log in, or why the link no longer works. */
export function EmailConfirmForm({ action: confirm, newEmail }: EmailConfirmFormProps) {
  const [state, action, isPending] = useActionState(confirm, INITIAL);
  if (state.kind === "done" || state.kind === "gone") {
    return (
      <div className="ui-card team-auth-card">
        <h1 className="team-auth-title">{state.kind === "done" ? TEXT.doneTitle : TEXT.goneTitle}</h1>
        <p className="team-hint" role="status">{state.kind === "done" ? TEXT.done(state.email) : TEXT.gone}</p>
        <Link className="team-auth-link" href={LOGIN_PATH}>{TEXT.toLogin}</Link>
      </div>
    );
  }
  return (
    <form className="ui-card team-auth-card" action={action}>
      <h1 className="team-auth-title">{TEXT.title}</h1>
      <p className="team-hint">{TEXT.intro(newEmail)}</p>
      {state.kind === "error" ? <p className="error" role="alert">{state.message}</p> : null}
      <Button type="submit" variant="primary" isBusy={isPending}>{isPending ? TEXT.confirming : TEXT.confirm}</Button>
    </form>
  );
}
