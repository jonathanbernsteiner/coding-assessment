import type { VerdictView } from "../../lib/verdicts/view.ts";
import { FileTextIcon } from "../admin/board/board-icons.tsx";
import { Card } from "../admin/ui/card.tsx";
import { MarkdownView } from "../markdown-view.tsx";
import { VerdictsCard } from "../verdicts/verdicts-card.tsx";
import { REVIEW_TEXT } from "./texts.ts";

interface OverviewTabProps {
  readonly notes: string | null;
  readonly verdicts: readonly VerdictView[];
}

function Notes({ notes }: { readonly notes: string | null }) {
  if (notes === null || notes.trim() === "") return <p className="dx-muted">{REVIEW_TEXT.noNotes}</p>;
  return <MarkdownView text={notes} />;
}

export function OverviewTab({ notes, verdicts }: OverviewTabProps) {
  return (
    <div className="overview">
      <Card title={REVIEW_TEXT.notes} icon={<FileTextIcon />} label={REVIEW_TEXT.notes} className="review-notes">
        <Notes notes={notes} />
      </Card>
      <VerdictsCard views={verdicts} />
    </div>
  );
}
