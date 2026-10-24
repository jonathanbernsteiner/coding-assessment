/** What the Submissions page reads: every listed invite with its transcript and verdicts, as table rows. */
import { listedInvites } from "../admin/find.ts";
import { verdictChipsOf } from "../admin/verdict-summary.ts";
import { timeLimitsWith } from "../challenges/clocks.ts";
import { loadConfig } from "../config.ts";
import { createStores } from "../storage/stores.ts";
import { reviewerNamesOf } from "../submissions/reviewers.ts";
import { type SubmissionListRow, submissionListRows } from "../submissions/row.ts";

export async function loadSubmissionRows(now: Date): Promise<readonly SubmissionListRow[]> {
  const config = loadConfig();
  const { invites, transcripts, verdicts, challenges } = createStores(config.storage);
  const [listed, records, allVerdicts, challengeList] = await Promise.all([listedInvites(invites), transcripts.list(), verdicts.list(), challenges.list()]);
  return submissionListRows({
    invites: listed,
    records,
    challenges: challengeList,
    timeLimitOf: timeLimitsWith(config.clocks),
    now,
    verdicts: verdictChipsOf(allVerdicts),
    reviewers: reviewerNamesOf(allVerdicts),
  });
}
