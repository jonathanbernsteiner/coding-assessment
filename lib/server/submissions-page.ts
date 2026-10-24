/** What the Submissions page reads: every listed invite with its transcript, as table rows. */
import { listedInvites } from "../admin/find.ts";
import { timeLimitsWith } from "../challenges/clocks.ts";
import { loadConfig } from "../config.ts";
import { createStores } from "../storage/stores.ts";
import { type SubmissionListRow, submissionListRows } from "../submissions/row.ts";

export async function loadSubmissionRows(now: Date): Promise<readonly SubmissionListRow[]> {
  const config = loadConfig();
  const { invites, transcripts } = createStores(config.storage);
  const [listed, records] = await Promise.all([listedInvites(invites), transcripts.list()]);
  return submissionListRows({ invites: listed, records, timeLimitOf: timeLimitsWith(config.clocks), now });
}
