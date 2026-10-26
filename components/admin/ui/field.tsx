import { type ComponentProps, cloneElement, isValidElement, type ReactElement, type ReactNode, useId } from "react";
import { classNames } from "./class-names.ts";

export { Select, type SelectChangeEvent, type SelectProps } from "./select.tsx";
export type { SelectOption } from "./select-options.ts";

interface FieldProps {
  readonly label: string;
  /** One line under the control: what to enter, only when the label is not enough. */
  readonly hint?: string;
  /** Replaces the hint while the value is wrong. */
  readonly error?: string | null;
  /**
   * A short muted word beside a stacked label, e.g. "Required" where a button waits for this field. Outside the label, so the control's name stays the label alone.
   */
  readonly marker?: string;
  /** "row": the label at the left and the control at the right, as a settings row; "stack" (default) the label above. */
  readonly layout?: "stack" | "row";
  readonly children: ReactNode;
}

/** What ties a control to its label and its note. */
interface ControlWiring {
  readonly id?: string;
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: boolean;
}

/**
 * The control with its id and, when there is a note, the note as its description (and the error as
 * invalid), when the child is one element (an Input, a Textarea, a Select). The note is then not
 * part of the control's accessible name, which the label alone gives: "Extra days", not
 * "Extra days Extra days: 1 to 30."
 */
function wireControl(children: ReactNode, wiring: ControlWiring): ReactElement<ControlWiring> | null {
  if (!isValidElement<ControlWiring>(children)) return null;
  return cloneElement(children, { ...wiring, id: children.props.id ?? wiring.id });
}

/** A label with its control, an optional hint or error. Stacked in dialogs, a row on settings pages. */
export function Field({ label, hint, error, marker, layout = "stack", children }: FieldProps) {
  const generatedId = useId();
  const hasError = error !== undefined && error !== null;
  const hasNote = hasError || hint !== undefined;
  const noteId = `${generatedId}-note`;
  const note = hasError ? <span id={noteId} className="ui-field-error">{error}</span> : hint === undefined ? null : <span id={noteId} className="ui-field-hint">{hint}</span>;
  const control = wireControl(children, { id: generatedId, ...(hasNote ? { "aria-describedby": noteId } : {}), ...(hasError ? { "aria-invalid": true } : {}) });
  const className = classNames("ui-field", layout === "row" && "ui-field--row", hasError && "ui-field--error");
  if (control === null) return <WrappedField className={className} label={label} layout={layout} note={note}>{children}</WrappedField>;
  const controlId = control.props.id ?? generatedId;
  if (layout === "row") {
    return (
      <div className={className}>
        <span className="ui-field-text">
          <label className="ui-field-label" htmlFor={controlId}>{label}</label>
          {note}
        </span>
        <span className="ui-field-control">{control}</span>
      </div>
    );
  }
  const labelElement = <label className="ui-field-label" htmlFor={controlId}>{label}</label>;
  return (
    <div className={className}>
      {marker === undefined ? (
        labelElement
      ) : (
        <span className="ui-field-head">
          {labelElement}
          <span className="ui-field-marker">{marker}</span>
        </span>
      )}
      {control}
      {note}
    </div>
  );
}

interface WrappedFieldProps {
  readonly className: string;
  readonly label: string;
  readonly layout: "stack" | "row";
  readonly note: ReactNode;
  readonly children: ReactNode;
}

/** A child that is not one element (several controls, text) is wrapped by the label instead, as a label without a `for` is. */
function WrappedField({ className, label, layout, note, children }: WrappedFieldProps) {
  if (layout === "row") {
    return (
      <label className={className}>
        <span className="ui-field-text">
          <span className="ui-field-label">{label}</span>
          {note}
        </span>
        <span className="ui-field-control">{children}</span>
      </label>
    );
  }
  return (
    <label className={className}>
      <span className="ui-field-label">{label}</span>
      {children}
      {note}
    </label>
  );
}

/** A plain input in the app's look; `ref` goes through (React 19). */
export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input {...rest} className={classNames("ui-input", className)} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea {...rest} className={classNames("ui-input", "ui-textarea", className)} />;
}
