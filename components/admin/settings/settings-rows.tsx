import type { ReactNode } from "react";
import { LockIcon } from "../ui/icons.tsx";

/** One card of settings rows. */
export function SettingsCard({ children }: { readonly children: ReactNode }) {
  return (
    <div className="dx-settings-card dx-settings-card--wide">
      <div className="dx-settings-rows">{children}</div>
    </div>
  );
}

interface ConfigRowProps {
  readonly label: string;
  /** One line under the label, only when the label is not enough (a link may sit in it). */
  readonly hint?: ReactNode;
  /** The rule the row breaks, in red under the controls. */
  readonly error?: string;
  readonly children: ReactNode;
}

/** A label with its hint at the left, the controls at the right, an error line under them when the value is wrong. */
export function ConfigRow({ label, hint, error, children }: ConfigRowProps) {
  return (
    <div className={error === undefined ? "dx-row" : "dx-row dx-row--error"}>
      <span className="dx-row-label">
        <span className="dx-row-name">{label}</span>
        {hint === undefined || hint === "" ? null : <span className="dx-row-hint">{hint}</span>}
      </span>
      <span className="dx-row-control">{children}</span>
      {error === undefined ? null : <span className="dx-row-error" role="alert">{error}</span>}
    </div>
  );
}

/** What a reviewer sees in place of a control they may not change: the value as text. */
export function ReadOnlyValue({ value, label }: { readonly value: string; readonly label: string }) {
  return (
    <span className="dx-readonly-value" aria-label={`${label}: ${value}`}>
      {value}
    </span>
  );
}

interface FixedValueProps {
  readonly label: string;
  readonly value: string;
  /** Why it cannot change, on hover. */
  readonly hint: string;
}

/** A setting with one value in this app, shown as a value with a lock (Settings › Emails' From), never as a select that does nothing. */
export function FixedValue({ label, value, hint }: FixedValueProps) {
  return (
    <span className="dx-fixed-value" role="note" aria-label={`${label}: ${value}`} title={hint}>
      <span>{value}</span>
      <LockIcon />
    </span>
  );
}
