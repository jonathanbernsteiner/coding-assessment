import { SubmissionsView } from "../../../components/submissions/submissions-view.tsx";
import { choicesOf } from "../../../lib/challenges/registry.ts";
import { ROLES_PATH } from "../../../lib/challenges/roles.ts";
import { reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";
import { loadSubmissionRows } from "../../../lib/server/submissions-page.ts";
import { SUBMISSIONS_PATH } from "../../../lib/submissions/params.ts";
import { parseSubmissionsQuery, querySubmissions } from "../../../lib/submissions/query.ts";
import "./submissions.css";

export const dynamic = "force-dynamic";

interface SubmissionsPageProps {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Every candidate who started, newest first, with search, filters and pages of 50. */
export default async function SubmissionsPage({ searchParams }: SubmissionsPageProps) {
  await requireReviewer(SUBMISSIONS_PATH);
  const query = parseSubmissionsQuery(await searchParams);
  const now = new Date();
  const result = querySubmissions(await loadSubmissionRows(now), query, now);
  const challenges = choicesOf(await reviewerStores().challenges.list());
  return <SubmissionsView query={query} result={result} challenges={challenges} invitesHref={ROLES_PATH} />;
}
