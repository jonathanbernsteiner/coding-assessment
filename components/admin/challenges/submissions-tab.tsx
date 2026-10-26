import { listExportHref, type ListLocation } from "../../../lib/submissions/location.ts";
import type { SubmissionsQuery } from "../../../lib/submissions/params.ts";
import type { SubmissionsPage } from "../../../lib/submissions/query.ts";
import type { SubmissionListRow } from "../../../lib/submissions/row.ts";
import { ExportButton } from "../../submissions/export-button.tsx";
import { SubmissionsList } from "../../submissions/submissions-list.tsx";
import type { FilterChoices } from "../../submissions/submissions-toolbar.tsx";
import { RemindButton } from "./remind-button.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

interface SubmissionsTabProps {
  /** The tab's place: its links (search, Filter, tiles, sorting, pages, a row's review) stay on the tab. */
  readonly location: ListLocation;
  readonly query: SubmissionsQuery;
  readonly result: SubmissionsPage;
  readonly choices: FilterChoices;
  /** Every candidate of the assessment (Remind reads the not started among them). */
  readonly rows: readonly SubmissionListRow[];
  /** Email sending is set up (Remind needs it). */
  readonly isMailReady: boolean;
}

/**
 * The assessment's Submissions tab: the Submissions page's own list scoped to this assessment:
 * search by name or email, Filter, the status tiles, the sortable table without its Assessment column, the pages,
 * and at the toolbar's right "Remind N not started" and "Export CSV".
 */
export function SubmissionsTab({ location, query, result, choices, rows, isMailReady }: SubmissionsTabProps) {
  const end = (
    <>
      <RemindButton cards={rows.map((row) => row.actions)} isMailReady={isMailReady} />
      <ExportButton href={listExportHref(location, query)} />
    </>
  );
  return (
    <div className="challenge-submissions">
      <SubmissionsList location={location} query={query} result={result} choices={choices} showAssessment={false} end={end} label={CHALLENGE_TEXT.tabs.submissions} />
    </div>
  );
}
