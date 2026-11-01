import type { ReactNode } from "react";
import { FileTextIcon } from "../admin/board/board-icons.tsx";
import { Card } from "../admin/ui/card.tsx";
import { MarkdownView } from "../markdown-view.tsx";
import { REVIEW_TEXT } from "./texts.ts";

interface OverviewTabProps {
  readonly notesFile: string | null;
  /** An in-progress candidate's Live activity, above the notes (components/capture); null after the submit. */
  readonly capture?: ReactNode;
  /** False before the submit: NOTES.md is not read yet, so the card says when it will be. */
  readonly isSubmitted: boolean;
}

function notesBody(notesFile: string | null, isSubmitted: boolean): ReactNode {
  if (!isSubmitted) return <p className="dx-muted">{REVIEW_TEXT.notesNotYet}</p>;
  if (notesFile === null) return <p className="dx-muted">{REVIEW_TEXT.noNotesFile}</p>;
  if (notesFile.trim() === "") return <p className="dx-muted">{REVIEW_TEXT.emptyNotesFile}</p>;
  return <MarkdownView text={notesFile} />;
}

/** NOTES.md rendered in a card. The reviewers' notes live in the Feedback panel. */
export function OverviewTab({ notesFile, capture = null, isSubmitted }: OverviewTabProps) {
  return (
    <div className="overview">
      {capture}
      <Card title={REVIEW_TEXT.notesFile} icon={<FileTextIcon />} label={REVIEW_TEXT.notesFile} className="review-notes">
        {notesBody(notesFile, isSubmitted)}
      </Card>
    </div>
  );
}
