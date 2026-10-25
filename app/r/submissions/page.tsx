import { SubmissionsView } from "../../../components/submissions/submissions-view.tsx";
import { presentStatusOptions } from "../../../lib/admin/status-filter.ts";
import { inviteChoicesOf } from "../../../lib/challenges/invite-choices.ts";
import { mailSetup } from "../../../lib/mail/setup.ts";
import { reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import { loadSubmissionRows } from "../../../lib/server/submissions-page.ts";
import { SUBMISSIONS_PATH } from "../../../lib/submissions/params.ts";
import { parseSubmissionsQuery, querySubmissions } from "../../../lib/submissions/query.ts";
import { everyReviewer } from "../../../lib/submissions/reviewers.ts";
import "./submissions.css";

export const dynamic = "force-dynamic";

interface SubmissionsPageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Every invited candidate, newest first, with the status tiles, search, Filter and pages of 50; Invite and Export CSV at the top right. */
export default async function SubmissionsPage({ searchParams }: SubmissionsPageProps) {
  await requireReviewer(SUBMISSIONS_PATH);
  const query = parseSubmissionsQuery(await searchParams);
  const now = new Date();
  const stores = reviewerStores();
  const [rows, challenges, roles] = await Promise.all([loadSubmissionRows(now), stores.challenges.list(), stores.roles.list()]);
  const choices = {
    // Archived challenges too: their candidates stay on the list and must stay findable.
    challenges: challenges.map(({ id, title }) => ({ value: id, label: title })),
    roles: roles.map((role) => ({ value: role.id, label: role.title })),
    statuses: presentStatusOptions(rows.map((row) => row.status)),
    reviewers: everyReviewer(rows.map((row) => row.reviewers)).map((reviewer) => ({ value: reviewer.id, label: reviewer.name })),
  };
  return <SubmissionsView query={query} result={querySubmissions(rows, query, now)} choices={choices} inviteChallenges={inviteChoicesOf(challenges, roles)} isMailReady={mailSetup().isReady} />;
}
