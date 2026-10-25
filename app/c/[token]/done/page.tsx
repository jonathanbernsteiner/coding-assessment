import { redirect } from "next/navigation";
import { AssessmentHeader } from "../../../../components/assessment-header.tsx";
import { DoneScreen } from "../../../../components/walkthrough/done-screen.tsx";
import { walkthroughPath } from "../../../../lib/assessment.ts";
import { challengeSetup } from "../../../../lib/challenges/clocks.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";

export const dynamic = "force-dynamic";

interface DonePageProps {
  readonly params: Promise<{ token: string }>;
}

/** The end of the assessment, once the walkthrough submitted itself: the title as on every candidate page, then the thanks. */
export default async function DonePage({ params }: DonePageProps) {
  const { invite, challenge: stored, config } = await loadWalkthroughPage((await params).token);
  if (invite.state.walkthrough?.status !== "submitted") redirect(walkthroughPath(invite.token));
  const { challenge, timeLimitMs } = challengeSetup(stored, config.clocks);
  return (
    <div className="walkthrough-page">
      <AssessmentHeader title={challenge.title} deadlineIso={invite.deadline} timeLimitMs={timeLimitMs} />
      <DoneScreen token={invite.token} challengeTitle={challenge.title} />
    </div>
  );
}
