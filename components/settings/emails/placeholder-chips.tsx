"use client";

import { type Placeholder, placeholderTag } from "../../../lib/mail/template.ts";
import { PLACEHOLDER_HINTS } from "../../../lib/mail/texts.ts";
import { EMAILS_TEXT } from "./texts.ts";

interface PlaceholderChipsProps {
  /** The placeholders this email type has values for. */
  readonly placeholders: readonly Placeholder[];
  readonly onInsert: (placeholder: Placeholder) => void;
}

const TEXT = EMAILS_TEXT.template;

/** The placeholders this email may use, as chips; a click puts one where the cursor is. */
export function PlaceholderChips({ placeholders, onInsert }: PlaceholderChipsProps) {
  return (
    <div className="emails-chips" role="group" aria-label={TEXT.placeholders}>
      <span className="emails-chips-label">
        {TEXT.placeholders}
        <span className="settings-note">{TEXT.placeholdersHint}</span>
      </span>
      <ul>
        {placeholders.map((placeholder) => (
          <li key={placeholder}>
            <button type="button" className="settings-chip" onMouseDown={(event) => event.preventDefault()} onClick={() => onInsert(placeholder)} title={PLACEHOLDER_HINTS[placeholder]}>
              <code>{placeholderTag(placeholder)}</code>
              <span className="emails-chip-hint">{PLACEHOLDER_HINTS[placeholder]}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
