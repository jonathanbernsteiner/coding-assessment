import { listExportHref, SUBMISSIONS_LOCATION } from "../../lib/submissions/location.ts";
import type { SubmissionsQuery } from "../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../lib/submissions/query.ts";
import type { InviteSetup } from "../../lib/server/invite-setup.ts";
import { InviteButton } from "../admin/invite/invite-button.tsx";
import { PageTop } from "../admin/page-top.tsx";
import { ExportButton } from "./export-button.tsx";
import { SubmissionsList } from "./submissions-list.tsx";
import type { FilterChoices } from "./submissions-toolbar.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

interface SubmissionsViewProps {
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
  /** The Filter popover's assessments, roles, statuses and reviewers. */
  readonly choices: FilterChoices;
  /** What Invite offers (lib/server/invite-setup.ts). */
  readonly inviteSetup: InviteSetup;
}

/** The Submissions page: the topbar with Invite (the 32 px header button every page has), then the Submissions list with Export CSV at the toolbar's right. */
export function SubmissionsView({ query, result, choices, inviteSetup }: SubmissionsViewProps) {
  return (
    <div className="submissions-page">
      <PageTop current={TEXT.title} actions={<InviteButton {...inviteSetup} />} />
      <SubmissionsList location={SUBMISSIONS_LOCATION} query={query} result={result} choices={choices} end={<ExportButton href={listExportHref(SUBMISSIONS_LOCATION, query)} />} />
    </div>
  );
}
