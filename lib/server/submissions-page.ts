/** What the Submissions page reads: every invited candidate (the withdrawn included) with their transcript, verdicts and decision, as table rows. */
import { submissionInvites } from "../admin/find.ts";
import { verdictChipsOf } from "../admin/verdict-summary.ts";
import { timeLimitsWith } from "../challenges/clocks.ts";
import { loadConfig } from "../config.ts";
import { decisionsByToken } from "../decisions/service.ts";
import { mailSetup } from "../mail/setup.ts";
import { reviewerNamesOf } from "../submissions/reviewers.ts";
import { type SubmissionListRow, submissionListRows } from "../submissions/row.ts";
import { requestOrigin } from "./request-origin.ts";
import { requestStores } from "./request-stores.ts";

export async function loadSubmissionRows(now: Date): Promise<readonly SubmissionListRow[]> {
  const config = loadConfig();
  const { invites, transcripts, verdicts, decisions, challenges } = requestStores();
  const [listed, records, allVerdicts, decisionOf, challengeList, origin] = await Promise.all([submissionInvites(invites), transcripts.list(), verdicts.list(), decisionsByToken(decisions), challenges.list(), requestOrigin(config.appBaseUrl)]);
  return submissionListRows({
    invites: listed,
    records,
    challenges: challengeList,
    timeLimitOf: timeLimitsWith(config.clocks),
    now,
    verdicts: verdictChipsOf(allVerdicts),
    reviewers: reviewerNamesOf(allVerdicts),
    decisions: decisionOf,
    origin,
    isMailReady: mailSetup().isReady,
  });
}
