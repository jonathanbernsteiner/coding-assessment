import { redirect } from "next/navigation";
import { AssessmentHeader } from "../../../../components/assessment-header.tsx";
import { SmallScreenNote } from "../../../../components/small-screen-note.tsx";
import { DoneScreen } from "../../../../components/walkthrough/done-screen.tsx";
import { RecordRoom } from "../../../../components/walkthrough/record-room.tsx";
import { donePath } from "../../../../lib/assessment.ts";
import { challengeSetup } from "../../../../lib/challenges/clocks.ts";
import { dashboardPath } from "../../../../lib/dashboard/cards.ts";
import { currentOrganisation } from "../../../../lib/server/organisation.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";
import { loadSubmittedFiles } from "../../../../lib/services/submitted-files.ts";
import { progressOf } from "../../../../lib/walkthrough/progress.ts";
import { withInviteQuestions } from "../../../../lib/walkthrough/questions.ts";
import { exploreLeftMs, walkthroughStepOf } from "../../../../lib/walkthrough/resume.ts";
import { isWindowClosed, WINDOW_TEXT } from "../../../../lib/walkthrough/window.ts";

export const dynamic = "force-dynamic";

interface RecordPageProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * The recording itself. A reload, or coming back after leaving, lands here again: it continues at the
 * next unanswered question, and the explore clock runs on from the first visit (no fresh explore time).
 * Once a reopened window (re-record, missing video) has closed, the page only says so, under the title.
 */
export default async function RecordPage({ params }: RecordPageProps) {
  const { invite, challenge: stored, deps, config } = await loadWalkthroughPage((await params).token);
  const { walkthrough, exploreStartedAt, reopen } = invite.state;
  if (walkthroughStepOf(invite.state) === "done") redirect(donePath(invite.token));
  // The invite's own questions once the record page first opened (the explore clock copies them), so a reload never shows a reordered list.
  const { challenge, timing, timeLimitMs } = challengeSetup(withInviteQuestions(invite, stored), config.clocks);
  if (reopen !== null && isWindowClosed(invite.state, deps.now())) {
    return (
      <div className="walkthrough-page">
        <AssessmentHeader title={challenge.title} company={(await currentOrganisation()).companyName} deadlineIso={invite.deadline} timeLimitMs={timeLimitMs} />
        <section className="card" aria-label={WINDOW_TEXT.closedTitle}>
          <h2>{WINDOW_TEXT.closedTitle}</h2>
          <p className="muted">{WINDOW_TEXT.closed(reopen)}</p>
          <div className="button-row">
            <a className="button primary" href={dashboardPath(invite.token)}>{WINDOW_TEXT.backToDashboard}</a>
          </div>
        </section>
      </div>
    );
  }
  const [files, organisation] = await Promise.all([loadSubmittedFiles(deps, invite), currentOrganisation()]);
  // Finish recording shows this at once while the last upload ends behind it: the done page's own view.
  const finishedView = (
    <>
      <AssessmentHeader title={challenge.title} company={organisation.companyName} deadlineIso={invite.deadline} timeLimitMs={timeLimitMs} />
      <DoneScreen token={invite.token} challengeTitle={challenge.title} contact={organisation.contactEmail} />
    </>
  );

  return (
    <div className="walkthrough-page">
      <SmallScreenNote />
      <RecordRoom
        finishedView={finishedView}
        token={invite.token}
        title={challenge.title}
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
