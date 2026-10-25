"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { type NoteResult, saveNoteAction } from "../../app/r/[reviewId]/note-actions.ts";
import { MAX_NOTE_LENGTH } from "../../lib/verdicts/schema.ts";
import type { NoteView } from "../../lib/verdicts/view.ts";
import { Button } from "../admin/ui/button.tsx";
import { NoteAvatar } from "./note-avatar.tsx";
import { NOTE_TEXT } from "./texts.ts";

interface NoteBoxProps {
  readonly reviewId: string;
  /** The signed in reviewer's own note; null before they wrote one. */
  readonly own: NoteView | null;
  /** The signed in reviewer, for the avatar. */
  readonly me: { readonly name: string; readonly initials: string };
}

/** Grows the box with its text (no drag grip: CSS resize is off). */
function useAutoGrow(text: string) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`;
  }, [text]);
  return box;
}

export function NoteBox({ reviewId, own, me }: NoteBoxProps) {
  const [text, setText] = useState(own?.text ?? "");
  const [result, setResult] = useState<NoteResult | null>(null);
  const [isSaving, startSave] = useTransition();
  const router = useRouter();
  const box = useAutoGrow(text);
  const id = useId();
  const isUnchanged = text.trim() === (own?.text ?? "");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (text.trim() === "" || isUnchanged) return;
    startSave(async () => {
      const saved = await saveNoteAction(reviewId, { note: text });
      setResult(saved);
      // The note's time, the Timeline and the lists catch up in the background.
      if (saved.ok) router.refresh();
    });
  };

  return (
    <form className="review-note-form" onSubmit={submit}>
      <div className="review-note-head">
        <NoteAvatar initials={me.initials} name={me.name} />
        <label className="review-note-who" htmlFor={id}>{NOTE_TEXT.yourNote}</label>
        {own === null ? null : <time className="review-note-when" dateTime={own.at}>{own.when}</time>}
      </div>
      {own === null || own.earlierVerdict === null ? null : <p className="review-note-verdict">{NOTE_TEXT.earlierVerdict(own.earlierVerdict)}</p>}
      <textarea
        ref={box}
        id={id}
        name="note"
        className="ui-input review-note-input"
        rows={3}
        maxLength={MAX_NOTE_LENGTH}
        placeholder={NOTE_TEXT.placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setResult(null);
        }}
      />
      {result === null ? null : <p role="status" className={result.ok ? "review-note-saved" : "review-note-error"}>{result.message}</p>}
      <div>
        <Button type="submit" variant="primary" isBusy={isSaving} disabled={text.trim() === "" || isUnchanged}>
          {isSaving ? NOTE_TEXT.saving : NOTE_TEXT.save}
        </Button>
      </div>
    </form>
  );
}
