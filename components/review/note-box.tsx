"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { type NoteResult, saveNoteAction } from "../../app/r/[reviewId]/note-actions.ts";
import { MAX_NOTE_LENGTH } from "../../lib/verdicts/schema.ts";
import type { NoteView } from "../../lib/verdicts/view.ts";
import { Button } from "../admin/ui/button.tsx";
import { Avatar } from "../admin/ui/avatar.tsx";
import { NOTE_TEXT } from "./texts.ts";

interface NoteBoxProps {
  readonly reviewId: string;
  /** The signed in reviewer's own note; null before they wrote one. */
  readonly own: NoteView | null;
  /** The signed in reviewer, for the avatar. */
  readonly me: { readonly name: string; readonly initials: string };
}

/** The box's height for its text, never below the height the reviewer dragged it to. 0 while hidden. */
function fitHeight(element: HTMLTextAreaElement, chosen: number): number {
  // A hidden box (the closed phone drawer) has no height to measure; it is fitted once it shows.
  if (element.clientWidth === 0) return 0;
  element.style.height = "auto";
  const height = Math.max(element.scrollHeight + element.offsetHeight - element.clientHeight, chosen);
  element.style.height = `${height}px`;
  return height;
}

/**
 * Grows the box with its text, also when it first shows or its width changes, and keeps the grip at its
 * bottom edge: a height
 * the reviewer drags to stays, the text only grows the box beyond it.
 */
function useAutoGrow(text: string) {
  const box = useRef<HTMLTextAreaElement>(null);
  /** The height this hook set last, to tell its own resizes from the reviewer's drag. */
  const lastSet = useRef(0);
  /** The height the reviewer dragged to; 0 until they do. */
  const chosen = useRef(0);
  useLayoutEffect(() => {
    if (box.current !== null) lastSet.current = fitHeight(box.current, chosen.current);
  }, [text]);
  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth !== width) {
        width = element.clientWidth;
        lastSet.current = fitHeight(element, chosen.current);
        return;
      }
      const height = Math.round(element.getBoundingClientRect().height);
      if (Math.abs(height - lastSet.current) > 1) {
        chosen.current = height;
        lastSet.current = height;
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return box;
}

const formatCount = (count: number) => count.toLocaleString("en-US");
/** The counter shows from here on, so the cap never comes as a surprise. */
const COUNTER_FROM = Math.round(MAX_NOTE_LENGTH * 0.9);

/** "3,612 / 4,000", and at the cap the sentence that says so. */
function LengthLine({ length }: { readonly length: number }) {
  if (length < COUNTER_FROM) return null;
  const isFull = length >= MAX_NOTE_LENGTH;
  return (
    <p className={isFull ? "review-note-count is-full" : "review-note-count"} aria-live="polite">
      {isFull ? NOTE_TEXT.atCap(formatCount(MAX_NOTE_LENGTH)) : NOTE_TEXT.count(formatCount(length), formatCount(MAX_NOTE_LENGTH))}
    </p>
  );
}

/**
 * The reviewer's own note: a box that grows with the text and Save. Emptying a saved
 * note and pressing "Delete note" deletes it, with Undo beside "Note deleted.".
 */
export function NoteBox({ reviewId, own, me }: NoteBoxProps) {
  const [text, setText] = useState(own?.text ?? "");
  // The note as saved: the panel and the Feedback tab each hold a box; a save in one shows in the other
  // at once (with the refresh), unless that one is being edited.
  const savedText = own?.text ?? "";
  const [base, setBase] = useState(savedText);
  if (savedText !== base) {
    setBase(savedText);
    if (text === base) setText(savedText);
  }
  const [result, setResult] = useState<NoteResult | null>(null);
  const [deleted, setDeleted] = useState<string | null>(null);
  const [isSaving, startSave] = useTransition();
  const router = useRouter();
  const box = useAutoGrow(text);
  const id = useId();
  const trimmed = text.trim();
  const isDelete = own !== null && trimmed === "";
  const isUnchanged = trimmed === (own?.text ?? "");

  const send = (note: string, after: (saved: NoteResult) => void) => {
    startSave(async () => {
      const saved = await saveNoteAction(reviewId, { note });
      setResult(saved);
      after(saved);
      // The note's time, the Timeline and the lists catch up in the background.
      if (saved.ok) router.refresh();
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isUnchanged) return;
    const previous = own?.text ?? null;
    send(trimmed, (saved) => setDeleted(saved.ok && isDelete ? previous : null));
  };

  const undo = () => {
    if (deleted === null) return;
    setText(deleted);
    send(deleted, (saved) => {
      if (saved.ok) setDeleted(null);
    });
  };

  return (
    <form className="review-note-form" onSubmit={submit}>
      <div className="review-note-head">
        <Avatar initials={me.initials} title={me.name} />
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
          setDeleted(null);
        }}
      />
      <LengthLine length={text.length} />
      {result === null ? null : (
        <p role="status" className={result.ok ? "review-note-saved" : "review-note-error"}>
          {result.message}
          {deleted === null ? null : (
            <button type="button" className="ui-text-button review-note-undo" onClick={undo} disabled={isSaving}>
              {NOTE_TEXT.undo}
            </button>
          )}
        </p>
      )}
      <div>
        <Button type="submit" variant={isDelete ? "danger" : "primary"} isBusy={isSaving} disabled={isUnchanged}>
          {isSaving ? NOTE_TEXT.saving : isDelete ? NOTE_TEXT.delete : NOTE_TEXT.save}
        </Button>
      </div>
    </form>
  );
}
