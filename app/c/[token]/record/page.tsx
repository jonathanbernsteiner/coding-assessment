import { redirect } from "next/navigation";
import { RecordRoom } from "../../../../components/walkthrough/record-room.tsx";
import { donePath } from "../../../../lib/assessment.ts";
import { challengeSetup } from "../../../../lib/challenges/clocks.ts";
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
  const { challenge, timing } = challengeSetup(invite.challengeId, config.clocks);

  return (
    <div className="walkthrough-page">
      <RecordRoom
        token={invite.token}
        files={files}
        initialProgress={progressOf(walkthrough)}
        timing={timing}
        questions={challenge.questions.map((question) => question.text)}
        readme={challenge.readme}
      />
    </div>
  );
}
