"use client";

import { type FormEvent, useState, useTransition } from "react";
import { setTwoFactorRuleAction } from "../../app/r/settings/team/rule-actions.ts";
import { Button } from "../admin/ui/button.tsx";
import { Dialog, DialogFooter } from "../admin/ui/dialog.tsx";
import { Field, Input } from "../admin/ui/field.tsx";
import { RULE_TEXT } from "./security-texts.ts";

export interface RuleView {
  readonly isRequired: boolean;
  readonly isAvailable: boolean;
}

interface TwoFactorRuleProps {
  readonly rule: RuleView;
  readonly canManage: boolean;
  /** A line for the page after a change. */
  readonly onNotice: (text: string, isError: boolean) => void;
}

/** Settings > Team: "Require two-factor for everyone", its state, and for owners the switch behind a confirmation (off: the password). */
export function TwoFactorRule({ rule, canManage, onNotice }: TwoFactorRuleProps) {
  const [isAsking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startWork] = useTransition();
  const isOn = rule.isRequired && rule.isAvailable;
  const hint = !rule.isAvailable ? RULE_TEXT.unavailable : isOn ? RULE_TEXT.on : RULE_TEXT.off;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    startWork(async () => {
      setError(null);
      const result = await setTwoFactorRuleAction(!isOn, password);
      if (!result.ok) return setError(result.message);
      setAsking(false);
      onNotice(result.message, false);
    });
  };

  return (
    <div className="team-rule" role="group" aria-label={RULE_TEXT.label}>
      <span className="team-rule-text">
        <span className="team-rule-name">{RULE_TEXT.label}</span>
        <span className="team-rule-hint">{hint}</span>
      </span>
      {canManage && rule.isAvailable ? <Button size="sm" onClick={() => setAsking(true)}>{isOn ? RULE_TEXT.turnOff : RULE_TEXT.turnOn}</Button> : null}
      {isAsking ? (
        <Dialog title={isOn ? RULE_TEXT.offTitle : RULE_TEXT.onTitle} description={isOn ? RULE_TEXT.offText : RULE_TEXT.onText} onClose={() => setAsking(false)}>
          <form className="team-form" onSubmit={submit} onChange={() => setError(null)}>
            {isOn ? (
              <Field label={RULE_TEXT.password}>
                <Input name="password" type="password" autoComplete="current-password" required autoFocus />
              </Field>
            ) : null}
            {error === null ? null : <p className="error" role="alert">{error}</p>}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setAsking(false)}>{RULE_TEXT.cancel}</Button>
              <Button type="submit" variant={isOn ? "danger" : "primary"} isBusy={isPending}>{isOn ? RULE_TEXT.turnOff : RULE_TEXT.turnOn}</Button>
            </DialogFooter>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}
