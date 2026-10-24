import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { classNames } from "./class-names.ts";

interface FieldProps {
  readonly label: string;
  /** One line under the control: what to enter, only when the label is not enough. */
  readonly hint?: string;
  /** Replaces the hint while the value is wrong. */
  readonly error?: string | null;
  readonly children: ReactNode;
}

/** A label above its control, with an optional hint or error below. */
export function Field({ label, hint, error, children }: FieldProps) {
  const hasError = error !== undefined && error !== null;
  return (
    <label className={classNames("ui-field", hasError && "ui-field--error")}>
      <span className="ui-field-label">{label}</span>
      {children}
      {hasError ? <span className="ui-field-error">{error}</span> : hint === undefined ? null : <span className="ui-field-hint">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={classNames("ui-input", className)} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={classNames("ui-input", "ui-select", className)}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={classNames("ui-input", "ui-textarea", className)} />;
}
