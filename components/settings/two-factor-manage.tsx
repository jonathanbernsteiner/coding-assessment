"use client";

import { type FormEvent, useState, useTransition } from "react";
import { disableTwoFactorAction, renewRecoveryCodesAction } from "../../app/r/settings/individual/two-factor-actions.ts";
import { Button } from "../admin/ui/button.tsx";
import { DialogFooter } from "../admin/ui/dialog.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { TWO_FACTOR_TEXT as TEXT } from "../team/security-texts.ts";

type Choice = "codes" | "off";

interface TwoFactorManageProps {
  readonly codesLeft: number;
  readonly onNewCodes: (codes: readonly string[]) => void;
  readonly onTurnedOff: () => void;
  readonly onClose: () => void;
}

/** With two-factor on: new recovery codes, or turn it off; either one after the current password. */
export function TwoFactorManage({ codesLeft, onNewCodes, onTurnedOff, onClose }: TwoFactorManageProps) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startWork] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    startWork(async () => {
      setError(null);
      if (choice === "codes") {
        const result = await renewRecoveryCodesAction(password);
        if (result.ok) onNewCodes(result.recoveryCodes);
        else setError(result.message);
        return;
      }
      const result = await disableTwoFactorAction(password);
      if (result.ok) onTurnedOff();
      else setError(result.message);
    });
  };

  if (choice === null) {
    return (
      <>
        <p>{TEXT.manageText} {TEXT.codesLeft(codesLeft)}.</p>
        <DialogFooter>
          <Button variant="danger" onClick={() => setChoice("off")}>{TEXT.turnOff}</Button>
          <Button onClick={() => setChoice("codes")}>{TEXT.newCodes}</Button>
          <Button variant="primary" onClick={onClose}>{TEXT.close}</Button>
        </DialogFooter>
      </>
    );
  }
  return (
    <form className="team-form" onSubmit={submit}>
      <p>{choice === "codes" ? TEXT.newCodesText : TEXT.turnOffText}</p>
      <Field label={TEXT.password}>
        <Input name="password" type="password" autoComplete="current-password" required autoFocus />
      </Field>
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <DialogFooter>
        <Button variant="ghost" onClick={() => setChoice(null)}>{TEXT.cancel}</Button>
        <Button type="submit" variant={choice === "off" ? "danger" : "primary"} isBusy={isPending}>{choice === "off" ? TEXT.turnOff : TEXT.newCodes}</Button>
      </DialogFooter>
    </form>
  );
}
