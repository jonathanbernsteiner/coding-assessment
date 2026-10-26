/** What the Submissions page reads: every invited candidate (the withdrawn included) with their transcript, decision and reviewers, as table rows. */
import { submissionInvites } from "../admin/find.ts";
import { timeLimitsWith } from "../challenges/clocks.ts";
import { loadConfig } from "../config.ts";
import { mailSetup } from "../mail/setup.ts";
import { reviewersOf, withDisplayNames } from "../submissions/reviewers.ts";
import { displayNamesById, namesById } from "../team/display-name.ts";
import { listTeam } from "../team/members.ts";
import { isKeptNote } from "../verdicts/schema.ts";
import { type SubmissionListRow, submissionListRows } from "../submissions/row.ts";
import { requestOrigin } from "./request-origin.ts";
import { requestStores } from "./request-stores.ts";
import { teamDeps } from "./team-context.ts";

export async function loadSubmissionRows(now: Date): Promise<readonly SubmissionListRow[]> {
  const config = loadConfig();
  const { invites, transcripts, verdicts, decisions, challenges, roles } = requestStores();
  const [listed, records, notes, decisionRecords, challengeList, roleList, origin, team] = await Promise.all([
    submissionInvites(invites),
    transcripts.list(),
    verdicts.list(),
    decisions.list(),
    challenges.list(),
    roles.list(),
    requestOrigin(config.appBaseUrl),
    listTeam(teamDeps()),
  ]);
  return submissionListRows({
    invites: listed,
    records,
    challenges: challengeList,
    roles: roleList,
    timeLimitOf: timeLimitsWith(config.clocks),
    now,
    // A note its author emptied names nobody (lib/verdicts/schema.ts isKeptNote).
    reviewers: withDisplayNames(reviewersOf(notes.filter(isKeptNote), decisionRecords), displayNamesById(team), namesById(team)),
    decisions: new Map(decisionRecords.map((record) => [record.token, record.decision])),
    origin,
    isMailReady: mailSetup().isReady,
  });
}
