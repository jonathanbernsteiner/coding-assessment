import { redirect } from "next/navigation";
import { RecordRoom } from "../../../../components/walkthrough/record-room.tsx";
import { donePath } from "../../../../lib/assessment.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";
import { loadSubmittedFiles } from "../../../../lib/services/submitted-files.ts";
import { progressOf } from "../../../../lib/walkthrough/progress.ts";

export const dynamic = "force-dynamic";

interface RecordPageProps {
  readonly params: Promise<{ token: string }>;
}

/** The recording itself. A reload lands here again and continues at the next unanswered question. */
export default async function RecordPage({ params }: RecordPageProps) {
  const { invite, deps, config } = await loadWalkthroughPage((await params).token);
  const { walkthrough } = invite.state;
  if (walkthrough?.status === "submitted") redirect(donePath(invite.token));
  const files = await loadSubmittedFiles(deps, invite);

  return (
    <div className="walkthrough-page">
      <RecordRoom token={invite.token} files={files} initialProgress={progressOf(walkthrough)} timing={config.walkthrough} />
    </div>
  );
}
