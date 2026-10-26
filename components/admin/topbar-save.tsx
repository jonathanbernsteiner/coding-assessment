"use client";

import { createContext, type ReactNode, type RefObject, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./ui/button.tsx";

/** The line beside the button: a status ("Saved."), an alert (an error) or a plain note ("Not saved yet."). */
export interface TopbarSaveNote {
  readonly text: string;
  readonly kind: "status" | "alert" | "plain";
}

/** What the page's Save shows in the topbar. */
export interface TopbarSaveState {
  /** The form the button submits (its id), so Enter in a field still saves; null: the button runs the form's own action. */
  readonly formId: string | null;
  readonly label: string;
  readonly isBusy: boolean;
  readonly isDisabled: boolean;
  readonly note: TopbarSaveNote | null;
}

interface SaveSetter {
  readonly set: (state: TopbarSaveState) => void;
  readonly action: RefObject<(() => void) | null>;
}

// Two contexts: the form only writes, so the topbar's re-render never re-renders the form.
const SaveStateContext = createContext<TopbarSaveState | null>(null);
const SaveSetterContext = createContext<SaveSetter | null>(null);

export function TopbarSaveProvider({ initial, children }: { readonly initial: TopbarSaveState; readonly children: ReactNode }) {
  const [state, setState] = useState(initial);
  const action = useRef<(() => void) | null>(null);
  const setter = useMemo(() => ({ set: setState, action }), []);
  return (
    <SaveSetterContext value={setter}>
      <SaveStateContext value={state}>{children}</SaveStateContext>
    </SaveSetterContext>
  );
}

/** Hands the form's Save to the topbar (a `TopbarSaveProvider` around the page, `TopbarSave` in its actions). */
export function useTopbarSave(state: TopbarSaveState, onSave?: () => void): void {
  const setter = useContext(SaveSetterContext);
  const { formId, label, isBusy, isDisabled } = state;
  const noteText = state.note?.text ?? null;
  const noteKind = state.note?.kind ?? "plain";
  useEffect(() => {
    setter?.set({ formId, label, isBusy, isDisabled, note: noteText === null ? null : { text: noteText, kind: noteKind } });
  }, [setter, formId, label, isBusy, isDisabled, noteText, noteKind]);
  useEffect(() => {
    if (setter !== null) setter.action.current = onSave ?? null;
  });
}

/** The note and the primary Save, for a topbar's actions. */
export function TopbarSave() {
  const state = useContext(SaveStateContext);
  const setter = useContext(SaveSetterContext);
  if (state === null) return null;
  const { note } = state;
  return (
    <>
      {note === null ? null : (
        <span className={note.kind === "alert" ? "topbar-save-note topbar-save-note--error" : "topbar-save-note"} role={note.kind === "plain" ? undefined : note.kind}>
          {note.text}
        </span>
      )}
      <Button
        type={state.formId === null ? "button" : "submit"}
        form={state.formId ?? undefined}
        variant="primary"
        size="sm"
        isBusy={state.isBusy}
        disabled={state.isDisabled}
        onClick={state.formId === null ? () => setter?.action.current?.() : undefined}
      >
        {state.label}
      </Button>
    </>
  );
}
