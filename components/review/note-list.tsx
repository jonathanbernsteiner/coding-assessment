import type { NoteView } from "../../lib/verdicts/view.ts";
import { NoteAvatar } from "./note-avatar.tsx";
import { NOTE_TEXT } from "./texts.ts";

function NoteItem({ note }: { readonly note: NoteView }) {
  return (
    <li className="review-note">
      <NoteAvatar initials={note.initials} name={note.name} />
      <div className="review-note-body">
        <p className="review-note-head">
          <span className="review-note-who">{note.name}</span>
          <time className="review-note-when" dateTime={note.at}>
            {note.when}
            {note.isEdited ? ` · ${NOTE_TEXT.edited}` : ""}
          </time>
        </p>
        {note.earlierVerdict === null ? null : <p className="review-note-verdict">{NOTE_TEXT.earlierVerdict(note.earlierVerdict)}</p>}
        {note.text === "" ? null : <p className="review-note-text">{note.text}</p>}
      </div>
    </li>
  );
}

/** The other reviewers' notes, newest first: avatar, name, when, the text. */
export function NoteList({ notes }: { readonly notes: readonly NoteView[] }) {
  if (notes.length === 0) return <p className="review-note-empty">{NOTE_TEXT.othersEmpty}</p>;
  return (
    <ul className="review-notes-list">
      {notes.map((note) => (
        <NoteItem key={note.reviewerId} note={note} />
      ))}
    </ul>
  );
}
