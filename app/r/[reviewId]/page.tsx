import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { LiveCapture } from "../../../components/capture/live-capture.tsx";
import { PromptsTab } from "../../../components/review/ai-prompts/prompts-tab.tsx";
import { CodeTab } from "../../../components/review/code-tab.tsx";
import { FeedbackPanel } from "../../../components/review/feedback-panel.tsx";
import { GitLog } from "../../../components/review/git-log.tsx";
import { OverviewTab } from "../../../components/review/overview-tab.tsx";
import { DecisionProvider } from "../../../components/decisions/decision-provider.tsx";
import { ReviewHead } from "../../../components/review/review-head.tsx";
import { ReviewShell } from "../../../components/review/review-shell.tsx";
import { ReviewTabs } from "../../../components/review/review-tabs.tsx";
import { TestRunBanner } from "../../../components/review/test-run-banner.tsx";
import { SummaryCard } from "../../../components/review/summary-card.tsx";
import { REVIEW_TEXT } from "../../../components/review/texts.ts";
import { TranscriptionStatus } from "../../../components/review/transcription-status.tsx";
import { VideoTab } from "../../../components/review/video-tab.tsx";
import { Timeline } from "../../../components/history/timeline.tsx";
import { statusViewOf } from "../../../lib/admin/list-status.ts";
import { challengePath } from "../../../lib/challenges/catalog.ts";
import { CAPTURE_UNAVAILABLE_TEXT } from "../../../lib/capture/texts.ts";
import { challengeSetup } from "../../../lib/challenges/clocks.ts";
import { loadConfig } from "../../../lib/config.ts";
import { timelineOf } from "../../../lib/history/timeline-view.ts";
import { hasStatus, type Invite } from "../../../lib/invite/schema.ts";
import { reviewIdSchema } from "../../../lib/review/identity.ts";
import { listContextOf, type ReviewWalk } from "../../../lib/review/list-context.ts";
import { loadReviewHead, loadReviewWork, type ReviewHead as Head, type ReviewWork } from "../../../lib/review/page-data.ts";
import { aiPromptsStat, aiToolOf } from "../../../lib/review/prompts-view.ts";
import { promptSessionRows } from "../../../lib/review/prompt-rows.ts";
import { sessionFacts } from "../../../lib/review/session-facts.ts";
import { statTiles } from "../../../lib/review/stat-tiles.ts";
import { submissionStatus } from "../../../lib/review/status.ts";
import { type ReviewList, reviewPath, type ReviewTab, reviewTabOf } from "../../../lib/review/tabs.ts";
import { transcriptionNoticeView } from "../../../lib/review/transcription-notice.ts";
import { currentReviewer } from "../../../lib/server/current-reviewer.ts";
import { findInviteByReviewId, reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import { initialsOf } from "../../../lib/team/display-name.ts";
import { noteViews } from "../../../lib/verdicts/view.ts";
import "../../../components/admin/admin-pages.css";
import "./review.css";

export const dynamic = "force-dynamic";
/** Retry runs the transcription after its response, inside this function's time (as the walkthrough route does). */
export const maxDuration = 800;

interface ReviewPageProps {
  readonly params: Promise<{ reviewId: string }>;
  readonly searchParams: Promise<{ tab?: string; file?: string; from?: string; back?: string; tool?: string; session?: string; shown?: string }>;
}

/** The AI chats tab's own choices: the tool, the session and how many prompts are shown. */
interface PromptsParams {
  readonly tool?: string;
  readonly session?: string;
  readonly shown?: string;
}

/** A test run walks nothing: no previous / next through real candidates. */
const NO_WALK: ReviewWalk = { entries: [], listTotal: 0, position: null, total: 0, previous: null, next: null };

interface WorkProps {
  readonly reviewId: string;
  readonly invite: Invite;
  readonly head: Head;
  /** Started beside the head (the repo, logs and prompts do not wait for it). */
  readonly work: Promise<ReviewWork>;
  readonly tab: ReviewTab;
  readonly file: string | null;
  readonly list: ReviewList;
  readonly prompts: PromptsParams;
  /** The Feedback tab: the panel's own Decision and Notes, drawn again wide in the main column. */
  readonly feedback: ReactNode;
  readonly now: Date;
}

/** The summary numbers and the open tab: they read the submitted repo, so they stream in after the header. */
async function ReviewWorkView({ reviewId, invite, head, work: pendingWork, tab, file, list, prompts, feedback, now }: WorkProps) {
  const { record, challenge, decision } = head;
  const work = await pendingWork;
  const { timeLimitMs } = challengeSetup(challenge, loadConfig().clocks);
  const tiles = statTiles({ commits: work.commits, filesTouched: work.filesTouched, facts: sessionFacts(invite, timeLimitMs, now), bootedAt: head.bootedAt, answers: head.answers, aiPrompts: aiPromptsStat(work.aiPrompts), now });
  const isSubmitted = hasStatus(invite, "submitted");
  const walkthroughDone = isSubmitted && invite.state.walkthrough?.status === "submitted";
  // Live activity: live on Overview while the candidate works; on the Timeline, beside the SESSION group, live or as stored.
  // A withdrawn candidate's workspace was stopped: one plain line, never "Reading the workspace…" (a submitted one shows what was stored).
  const withdrawnNote = invite.withdrawn !== null && !isSubmitted ? CAPTURE_UNAVAILABLE_TEXT.withdrawn : null;
  const liveOnOverview = isSubmitted ? null : <LiveCapture reviewId={reviewId} detailHref={reviewPath(reviewId, "timeline", { list })} finalNote={withdrawnNote} />;
  return (
    <>
      {tiles.length === 0 ? null : <SummaryCard tiles={tiles} />}
      <ReviewTabs reviewId={reviewId} active={tab} list={list} />
      <TranscriptionStatus notice={transcriptionNoticeView(invite, record, now)} reviewId={reviewId} />
      {tab === "overview" ? <OverviewTab notesFile={work.notesFile} capture={liveOnOverview} isSubmitted={isSubmitted} /> : null}
      {tab === "prompts" ? <PromptsTab reviewId={reviewId} record={work.aiPrompts} isSubmitted={isSubmitted} toolParam={aiToolOf(prompts.tool)} sessionParam={prompts.session} shownParam={prompts.shown} /> : null}
      {tab === "code" ? <GitLog text={work.gitLog} /> : null}
      {tab === "code" ? <CodeTab reviewId={reviewId} repo={work.repo} selected={file} readme={challenge.readme} list={list} isSubmitted={isSubmitted} /> : null}
      {tab === "video" ? <VideoTab reviewId={reviewId} record={record} walkthroughDone={walkthroughDone} questions={head.questions} answered={head.answers?.answered ?? 0} /> : null}
      {tab === "feedback" ? (
        <section className="dx-card review-feedback-tab" aria-label={REVIEW_TEXT.tabs.feedback}>
          {feedback}
        </section>
      ) : null}
      {tab === "timeline" ? <Timeline groups={timelineOf(invite, head.events, work.gitLog, record, decision, head.questions, { commits: work.commitLog, rows: promptSessionRows(work.aiPrompts) })} sessionAside={<LiveCapture reviewId={reviewId} detailHref={null} finalNote={withdrawnNote} />} /> : null}
    </>
  );
}

/** The browser tab: "<candidate> · Coding Assessment" (the /r layout's template adds the brand, lib/admin/page-title.ts). */
export async function generateMetadata({ params }: Pick<ReviewPageProps, "params">): Promise<Metadata> {
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success || (await currentReviewer()) === null) return {};
  const invite = await findInviteByReviewId(reviewerStores(), id.data);
  return invite === null ? {} : { title: invite.name };
}

/**
 * Crumbs "Submissions › <name>" with previous / next through the list the reviewer came from, copy link and
 * close back to that list; the large name with the switcher, the email, assessment and status; the summary
 * card; the tabs Overview, AI chats, Code, Video walkthrough, Timeline and Feedback; the Feedback panel
 * (decision and notes) at the right on every tab but Feedback, which shows it wide. The header and panel
 * show at once, the numbers and the tab stream in.
 */
export default async function ReviewPage({ params, searchParams }: ReviewPageProps) {
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) notFound();
  await requireReviewer(`/r/${id.data}`);

  const { tab: rawTab, file, from: rawFrom, back: rawBack, tool, session, shown } = await searchParams;
  const tab = reviewTabOf(rawTab);
  const context = listContextOf(rawFrom, rawBack);
  const list = { from: context.from, back: context.back };
  const stores = reviewerStores();
  const invite = await findInviteByReviewId(stores, id.data);
  if (invite === null) notFound();
  const now = new Date();
  // The work streams in after the header, but its reads start now, beside the head's. Its failure shows
  // where it is awaited (below); the catch only keeps a page that ends early (notFound) from an unhandled rejection.
  const work = loadReviewWork(stores, invite);
  work.catch(() => undefined);
  const [reviewer, head] = await Promise.all([currentReviewer(), loadReviewHead(stores, invite, context, (reviewId, walkList) => reviewPath(reviewId, tab, { list: walkList }), now)]);
  if (submissionStatus(invite, head.record) === null) notFound();
  // The shared status: Reviewed once a decision is set; a note changes no status.
  const status = statusViewOf(invite, head.record, now, head.decision);
  const me = reviewer === null ? null : { name: reviewer.name, initials: head.displayNames.get(reviewer.id) ?? initialsOf(reviewer.name) };
  // A test run (Test runs › Runs you started) is no candidate: no decision, no walk through real candidates, Close back to Test runs.
  const isTestRun = invite.isTest;
  const tryItOut = challengePath(invite.challengeId, "try-it-out");
  const isSubmitted = hasStatus(invite, "submitted");
  const panel = <FeedbackPanel reviewId={id.data} name={invite.name} notes={noteViews(head.notes, reviewer, head.displayNames, head.names)} me={me} canWrite={isSubmitted} canDecide={!isTestRun} isSubmitted={isSubmitted} />;
  const walk: ReviewWalk = isTestRun ? NO_WALK : head.walk;
  const others = isTestRun ? null : walk.entries.filter((entry) => entry.reviewId !== id.data);

  // One decision state for the header's control and the Feedback one; on the Feedback tab the side panel steps aside, so the controls exist once.
  return (
    <DecisionProvider reviewId={id.data} decision={head.decision}>
      <ReviewShell name={invite.name} path={reviewPath(id.data, tab)} closeHref={isTestRun ? tryItOut : context.closeHref} crumbLabel={isTestRun ? REVIEW_TEXT.tryItOut : undefined} walk={walk} panel={tab === "feedback" ? null : panel}>
        {isTestRun ? <TestRunBanner name={invite.name} backHref={tryItOut} /> : null}
        <ReviewHead reviewId={id.data} name={invite.name} email={invite.email} challengeTitle={head.challenge.title} status={status} others={others} canDecide={!isTestRun && isSubmitted} />
        <Suspense fallback={<p className="review-loading dx-muted" role="status">{REVIEW_TEXT.loading}</p>}>
          <ReviewWorkView reviewId={id.data} invite={invite} head={head} work={work} tab={tab} file={file ?? null} list={list} prompts={{ tool, session, shown }} feedback={panel} now={now} />
        </Suspense>
      </ReviewShell>
    </DecisionProvider>
  );
}
