import { redirect } from "next/navigation";
import { RecordRoom } from "../../../../components/walkthrough/record-room.tsx";
import { donePath } from "../../../../lib/assessment.ts";
import { challengeSetup } from "../../../../lib/challenges/clocks.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";
import { loadSubmittedFiles } from "../../../../lib/services/submitted-files.ts";
import { progressOf } from "../../../../lib/walkthrough/progress.ts";
import { exploreLeftMs, walkthroughStepOf } from "../../../../lib/walkthrough/resume.ts";

export const dynamic = "force-dynamic";

interface RecordPageProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * The recording itself. A reload, or coming back after leaving, lands here again: it continues at the
 * next unanswered question, and the explore clock runs on from the first visit (no fresh explore time).
 */
export default async function RecordPage({ params }: RecordPageProps) {
  const { invite, challenge: stored, deps, config } = await loadWalkthroughPage((await params).token);
  const { walkthrough, exploreStartedAt } = invite.state;
  if (walkthroughStepOf(invite.state) === "done") redirect(donePath(invite.token));
  const files = await loadSubmittedFiles(deps, invite);
  const { challenge, timing } = challengeSetup(stored, config.clocks);

  return (
    <div className="walkthrough-page">
      <RecordRoom
        token={invite.token}
        files={files}
        initialProgress={progressOf(walkthrough)}
        exploreLeftMs={exploreLeftMs(exploreStartedAt, timing.exploreMs, deps.now())}
        isExploreStarted={exploreStartedAt !== null}
        timing={timing}
        questions={challenge.questions.map((question) => question.text)}
        readme={challenge.readme}
      />
    </div>
  );
}
