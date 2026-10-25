import { FileTextIcon } from "../admin/board/board-icons.tsx";
import { Card } from "../admin/ui/card.tsx";
import { MarkdownView } from "../markdown-view.tsx";
import { REVIEW_TEXT } from "./texts.ts";

export function OverviewTab({ notesFile }: { readonly notesFile: string | null }) {
  return (
    <div className="overview">
      <Card title={REVIEW_TEXT.notesFile} icon={<FileTextIcon />} label={REVIEW_TEXT.notesFile} className="review-notes">
        {notesFile === null || notesFile.trim() === "" ? <p className="dx-muted">{REVIEW_TEXT.noNotesFile}</p> : <MarkdownView text={notesFile} />}
      </Card>
    </div>
  );
}
