import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { classNames } from "./class-names.ts";

export { Select, type SelectChangeEvent, type SelectProps } from "./select.tsx";
export type { SelectOption } from "./select-options.ts";

interface FieldProps {
  readonly label: string;
  /** One line under the control: what to enter, only when the label is not enough. */
  readonly hint?: string;
  /** Replaces the hint while the value is wrong. */
  readonly error?: string | null;
  /** "row": the label at the left and the control at the right, as a settings row; "stack" (default) the label above. */
  readonly layout?: "stack" | "row";
  readonly children: ReactNode;
}

/** A label with its control, an optional hint or error. Stacked in dialogs, a row on settings pages. */
export function Field({ label, hint, error, layout = "stack", children }: FieldProps) {
  const hasError = error !== undefined && error !== null;
  const note = hasError ? <span className="ui-field-error">{error}</span> : hint === undefined ? null : <span className="ui-field-hint">{hint}</span>;
  if (layout === "row") {
    return (
      <label className={classNames("ui-field", "ui-field--row", hasError && "ui-field--error")}>
        <span className="ui-field-text">
          <span className="ui-field-label">{label}</span>
          {note}
        </span>
        <span className="ui-field-control">{children}</span>
      </label>
    );
  }
  return (
    <label className={classNames("ui-field", hasError && "ui-field--error")}>
      <span className="ui-field-label">{label}</span>
      {children}
      {note}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={classNames("ui-input", className)} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={classNames("ui-input", "ui-textarea", className)} />;
}
