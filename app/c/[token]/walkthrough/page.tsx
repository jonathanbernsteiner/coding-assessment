import { redirect } from "next/navigation";
import { AssessmentHeader } from "../../../../components/assessment-header.tsx";
import { SmallScreenNote } from "../../../../components/small-screen-note.tsx";
import { Breather } from "../../../../components/walkthrough/breather.tsx";
import { IdeWarmup } from "../../../../components/walkthrough/ide-warmup.tsx";
import { SubmittedCard } from "../../../../components/walkthrough/submitted-card.tsx";
import { WalkthroughIntro } from "../../../../components/walkthrough/walkthrough-intro.tsx";
import { recordPath } from "../../../../lib/assessment.ts";
import { challengeSetup } from "../../../../lib/challenges/clocks.ts";
import { currentOrganisation } from "../../../../lib/server/organisation.ts";
import { loadWalkthroughPage } from "../../../../lib/server/walkthrough-page.ts";
import { USER_MESSAGES } from "../../../../lib/services/errors.ts";
import { withInviteQuestions } from "../../../../lib/walkthrough/questions.ts";
import { walkthroughStepOf } from "../../../../lib/walkthrough/resume.ts";

export const dynamic = "force-dynamic";

interface WalkthroughPageProps {
  readonly params: Promise<{ token: string }>;
}

/**
 * "The video walkthrough": what to expect, then a breather that opens the record page by itself
 * (and starts the record page's browser IDE meanwhile). Once the record page has opened, coming back
 * goes straight to it: no second intro, breather or explore time. Once the walkthrough is submitted,
 * the candidate page lands here and shows when it was submitted.
 */
export default async function WalkthroughPage({ params }: WalkthroughPageProps) {
  const [{ invite, challenge: stored, config }, organisation] = await Promise.all([loadWalkthroughPage((await params).token), currentOrganisation()]);
  const { walkthrough } = invite.state;
  const step = walkthroughStepOf(invite.state);
  // A started walkthrough continues on the record page, at the next unanswered question.
  if (step === "record") redirect(recordPath(invite.token));
  const { challenge, timeLimitMs, timing } = challengeSetup(withInviteQuestions(invite, stored), config.clocks);
  const header = <AssessmentHeader title={challenge.title} company={organisation.companyName} deadlineIso={invite.deadline} timeLimitMs={timeLimitMs} />;
  if (step === "done") {
    return (
      <div className="walkthrough-page">
        {header}
        <SubmittedCard
          token={invite.token}
          challengeTitle={challenge.title}
          submittedAt={new Date(walkthrough?.submittedAt ?? invite.state.submittedAt)}
          contact={organisation.contactEmail}
        />
      </div>
    );
  }

  // Nothing was collected at submit (the workspace was gone): the candidate hears it once, here, and records anyway.
  const notSaved = invite.state.collectionError === null ? null : invite.state.reason === "time_up" ? USER_MESSAGES.timeUpNotSaved : USER_MESSAGES.notSaved;
  return (
    <div className="walkthrough-page">
      <SmallScreenNote />
      {header}
      <section className="card">
        {notSaved === null ? null : <p className="error" role="status">{notSaved}</p>}
        <WalkthroughIntro readMs={timing.readMs} questionCount={challenge.questions.length} contact={organisation.contactEmail} />
        <Breather totalMs={timing.breatherMs} nextHref={recordPath(invite.token)} />
      </section>
      <IdeWarmup token={invite.token} />
    </div>
  );
}
