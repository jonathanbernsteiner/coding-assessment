import type { Metadata } from "next";
import { recordTitle } from "../../../../lib/server/record-title.ts";
import { notFound } from "next/navigation";
import { ChallengeActions } from "../../../../components/admin/challenges/challenge-actions.tsx";
import { ChallengeSummary, type ChallengeSummaryView } from "../../../../components/admin/challenges/challenge-summary.tsx";
import { ConfigurationForm } from "../../../../components/admin/challenges/configuration-form.tsx";
import { StarterFilesView } from "../../../../components/admin/challenges/starter-files-view.tsx";
import { SubmissionsTab } from "../../../../components/admin/challenges/submissions-tab.tsx";
import { CHALLENGE_TEXT } from "../../../../components/admin/challenges/texts.ts";
import { TryItOutPanel } from "../../../../components/admin/challenges/try-it-out-panel.tsx";
import { InboxIcon, LayoutIcon, PlayIcon, SlidersIcon } from "../../../../components/admin/board/board-icons.tsx";
import { ToastHost } from "../../../../components/admin/candidate-actions/toast-host.tsx";
import { InviteButton } from "../../../../components/admin/invite/invite-button.tsx";
import { PageTop } from "../../../../components/admin/page-top.tsx";
import { Tabs } from "../../../../components/admin/ui/tabs.tsx";
import { type ChallengeCard, challengeCards, challengePath, CHALLENGE_TABS, CHALLENGES_PATH, type ChallengeTab, challengeTabOf, hasCandidateInvites } from "../../../../lib/challenges/catalog.ts";
import { totalRecordingMs } from "../../../../lib/challenges/configuration.ts";
import { notLiveReason } from "../../../../lib/challenges/invite-choices.ts";
import { findRoleByTitle, type Role } from "../../../../lib/challenges/roles.ts";
import type { Challenge } from "../../../../lib/challenges/schema.ts";
import { snapshotChipOf } from "../../../../lib/challenges/snapshot-view.ts";
import { storedStarterFilesOf } from "../../../../lib/challenges/starter-files.ts";
import { testRunRows } from "../../../../lib/challenges/test-run-rows.ts";
import { ALL_INVITE_STATUSES } from "../../../../lib/invite/stage.ts";
import { logError } from "../../../../lib/log.ts";
import { ROLE_MESSAGES } from "../../../../lib/roles/texts.ts";
import { loadInviteSetup } from "../../../../lib/server/invite-setup.ts";
import { reviewerStores } from "../../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../../lib/server/reviewer-session.ts";
import { loadSubmissionRows } from "../../../../lib/server/submissions-page.ts";
import { presentStatusOptions } from "../../../../lib/admin/status-filter.ts";
import { assessmentLocation } from "../../../../lib/submissions/location.ts";
import type { SubmissionsQuery } from "../../../../lib/submissions/params.ts";
import { parseSubmissionsQuery, querySubmissions } from "../../../../lib/submissions/query.ts";
import { everyReviewer } from "../../../../lib/submissions/reviewers.ts";
import { listTestRuns, testRunnerOf } from "../../../../lib/services/test-runs.ts";
import { formatClock } from "../../../../lib/walkthrough/timing.ts";
import type { Stores } from "../../../../lib/storage/stores.ts";
import type { SubmittedFile } from "../../../../lib/submission/files.ts";
import type { Actor } from "../../../../lib/team/schema.ts";
import "../../submissions/submissions.css";
import "../challenges.css";

export const dynamic = "force-dynamic";

/** "<assessment> · Assessments · Coding Assessment" in the browser tab. */
export async function generateMetadata({ params }: Pick<ChallengePageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  return recordTitle(CHALLENGE_TEXT.title, async () => (await reviewerStores().challenges.find(id))?.title ?? null);
}

interface ChallengePageProps {
  readonly params: Promise<{ id: string }>;
  /** `tab` and `file`, and on the Submissions tab the list's own search, filters, tile, sort and page. */
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const TAB_ICONS: Readonly<Record<ChallengeTab, () => React.JSX.Element>> = { overview: LayoutIcon, "try-it-out": PlayIcon, configuration: SlidersIcon, submissions: InboxIcon };
const SUMMARY_TEXT = CHALLENGE_TEXT.summary;

/** Null when the folder or archive cannot be read: the tab says so instead of failing the page. */
async function starterFilesOrNull(stores: Stores, challenge: Challenge): Promise<readonly SubmittedFile[] | null> {
  try {
    return await storedStarterFilesOf(challenge, stores.artifacts);
  } catch (error: unknown) {
    logError(`Read starter files of challenge ${challenge.id}`, error);
    return null;
  }
}

/** Why inviting is off: archived, no questions yet, or its role filled. Null when it takes invites. */
function inviteBlockedReason(challenge: Challenge, role: Role | null): string | null {
  return notLiveReason(challenge) ?? (role !== null && !role.isOpen ? ROLE_MESSAGES.closed : null);
}

function summaryOf(challenge: Challenge, card: ChallengeCard, role: Role | null): ChallengeSummaryView {
  return {
    card,
    blockedReason: inviteBlockedReason(challenge, role),
    deadline: { value: SUMMARY_TEXT.afterInvite(challenge.deadlineDays), sub: SUMMARY_TEXT.afterInviteSub },
    recording: SUMMARY_TEXT.recording(formatClock(totalRecordingMs(challenge))),
    questionCount: challenge.questions.length,
    snapshot: snapshotChipOf(challenge),
  };
}

interface TabContentProps {
  readonly tab: ChallengeTab;
  readonly challenge: Challenge;
  readonly file: string | null;
  readonly stores: Stores;
  readonly actor: Actor;
  readonly now: Date;
  /** Email sending is set up: the Submissions tab offers Remind only then. */
  readonly isMailReady: boolean;
  /** The Submissions tab's list, from the page's search parameters. */
  readonly query: SubmissionsQuery;
  /** Candidates were invited (test runs aside): Setup keeps at least one question. */
  readonly hasInvites: boolean;
}

async function TabContent({ tab, challenge, file, stores, actor, now, isMailReady, query, hasInvites }: TabContentProps) {
  if (tab === "configuration") return <ConfigurationForm challenge={challenge} hasInvites={hasInvites} />;
  if (tab === "try-it-out") {
    const [runs, records] = await Promise.all([listTestRuns(stores.invites, challenge.id, testRunnerOf(actor)), stores.transcripts.list()]);
    return <TryItOutPanel challengeId={challenge.id} rows={testRunRows(runs, records, now)} blockedReason={notLiveReason(challenge)} />;
  }
  if (tab === "submissions") {
    const rows = (await loadSubmissionRows(now)).filter((row) => row.challengeId === challenge.id);
    // The Submissions list scoped to this assessment: no Assessment or Role field in its Filter.
    const choices = { challenges: [], roles: [], statuses: presentStatusOptions(rows.map((row) => row.status)), reviewers: everyReviewer(rows.map((row) => row.reviewers)).map((reviewer) => ({ value: reviewer.id, label: reviewer.name })) };
    const location = assessmentLocation(challengePath(challenge.id), challenge.id);
    return <SubmissionsTab location={location} query={query} result={querySubmissions(rows, query, now)} choices={choices} rows={rows} isMailReady={isMailReady} />;
  }
  return <StarterFilesView challengeId={challenge.id} files={await starterFilesOrNull(stores, challenge)} readme={challenge.readme} selected={file} />;
}

/** One assessment (a challenge in the code): crumbs "Assessments › <title>" with Invite, the summary card, then the tabs. */
export default async function ChallengePage({ params, searchParams }: ChallengePageProps) {
  const { id } = await params;
  const actor = await requireReviewer(challengePath(id));
  const stores = reviewerStores();
  const [challenge, invites, storedRoles, inviteSetup] = await Promise.all([stores.challenges.find(id), stores.invites.listByStatus(ALL_INVITE_STATUSES), stores.roles.list(), loadInviteSetup()]);
  if (challenge === null) notFound();

  const search = await searchParams;
  const rawTab = typeof search.tab === "string" ? search.tab : undefined;
  const file = typeof search.file === "string" ? search.file : undefined;
  const tab = challengeTabOf(rawTab);
  const [card] = challengeCards([challenge], invites, storedRoles);
  if (card === undefined) notFound();
  const role = findRoleByTitle(storedRoles, challenge.role);
  const now = new Date();
  const summary = summaryOf(challenge, card, role);
  // Invite is the topbar's primary on every tab; Setup's Save belongs to its form, under it.
  const invite = <InviteButton {...inviteSetup} initialChallengeId={challenge.id} blockedReason={summary.blockedReason} />;

  return (
    <div className="dx-page">
      <PageTop
        crumbs={[{ label: CHALLENGE_TEXT.back, href: CHALLENGES_PATH }]}
        current={challenge.title}
        actions={
          <>
            {invite}
            {/* The card's "…" on the page too */}
            <ChallengeActions card={card} roles={storedRoles.map((item) => item.title)} />
          </>
        }
      />
      <div className="dx-body challenge-page">
        <ChallengeSummary view={summary} challengeId={challenge.id} />
        <Tabs
          label={CHALLENGE_TEXT.tabsLabel}
          activeId={tab}
          items={CHALLENGE_TABS.map((item) => {
            const Icon = TAB_ICONS[item];
            return { id: item, label: CHALLENGE_TEXT.tabs[item], href: challengePath(challenge.id, item), icon: <Icon /> };
          })}
        />
        <TabContent tab={tab} challenge={challenge} file={file ?? null} stores={stores} actor={actor} now={now} isMailReady={inviteSetup.isMailReady} query={parseSubmissionsQuery(search)} hasInvites={hasCandidateInvites(invites, challenge.id)} />
      </div>
      <ToastHost />
    </div>
  );
}
