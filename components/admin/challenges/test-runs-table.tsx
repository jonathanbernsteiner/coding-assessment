"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { deleteTestRunAction, endTestRunAction, renameTestRunAction } from "../../../app/r/assessments/[id]/actions.ts";
import { chipStatusOfFine } from "../../../lib/admin/list-status.ts";
import type { TestRunRow } from "../../../lib/challenges/test-run-rows.ts";
import { showToast } from "../candidate-actions/toast-bus.ts";
import { Button } from "../ui/button.tsx";
import { Chip, StatusChip } from "../ui/chip.tsx";
import { Input } from "../ui/field.tsx";
import { TableWrap } from "../ui/table-wrap.tsx";
import { ExternalLinkIcon, PencilIcon, TrashIcon } from "./icons.tsx";
import { RunDeleteDialog } from "./run-delete-dialog.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.runs;
const MAX_NAME_LENGTH = 200;

interface RunRowProps {
  readonly row: TestRunRow;
  readonly onError: (message: string) => void;
}

function RunRow({ row, onError }: RunRowProps) {
  const router = useRouter();
  const [isEditing, setEditing] = useState(false);
  const [isConfirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isPending, startChange] = useTransition();

  const rename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    startChange(async () => {
      const result = await renameTestRunAction(row.token, row.version, name);
      if (!result.ok) return onError(result.message);
      setEditing(false);
      showToast({ title: TEXT.toastRenamed });
      router.refresh();
    });
  };
  const end = () =>
    startChange(async () => {
      const result = await endTestRunAction(row.token);
      if (!result.ok) return onError(result.message);
      showToast({ title: TEXT.toastEnded, detail: TEXT.toastEndedDetail(row.reportHref !== null) });
      router.refresh();
    });
  const remove = () =>
    startChange(async () => {
      setDeleteError(null);
      const result = await deleteTestRunAction(row.token);
      if (!result.ok) return setDeleteError(result.message);
      setConfirmingDelete(false);
      showToast({ title: TEXT.toastDeleted, detail: row.name });
      router.refresh();
    });

  return (
    <tr aria-busy={isPending || undefined}>
      <td>
        {isEditing ? (
          <form className="challenge-run-rename" onSubmit={rename}>
            <Input name="name" defaultValue={row.name} aria-label={TEXT.renameLabel} maxLength={MAX_NAME_LENGTH} required autoFocus onKeyDown={(event) => event.key === "Escape" && setEditing(false)} />
            <Button type="submit" size="xs" variant="primary" isBusy={isPending}>{CHALLENGE_TEXT.list.save}</Button>
          </form>
        ) : (
          <span className="challenge-run-name">
            <span className="submissions-name">{row.name}</span>
            <Button variant="ghost" size="xs" icon={<PencilIcon />} aria-label={TEXT.rename(row.name)} onClick={() => setEditing(true)} />
          </span>
        )}
      </td>
      <td>
        {row.isEnded ? <Chip>{TEXT.ended}</Chip> : <StatusChip status={chipStatusOfFine(row.status)} />}
      </td>
      <td>
        <span className="challenge-run-date">
          <span>{row.date}</span>
          <span className="submissions-sub">{row.dateLabel}</span>
        </span>
      </td>
      <td>
        {row.reportHref === null ? (
          <span className="submissions-sub">{TEXT.noReport}</span>
        ) : (
          <a className="dx-link" href={row.reportHref} target="_blank" rel="noopener noreferrer">
            {TEXT.openReport}
            <ExternalLinkIcon />
          </a>
        )}
      </td>
      <td className="ui-cell--end">
        <span className="challenge-run-actions">
          {row.openHref === null ? null : (
            <a className="ui-button ui-button--ghost ui-button--xs" href={row.openHref} target="_blank" rel="noopener noreferrer" aria-label={TEXT.openLabel(row.name)}>
              {TEXT.open}
              <ExternalLinkIcon />
            </a>
          )}
          {row.openHref === null ? null : (
            <Button variant="ghost" size="xs" aria-label={TEXT.endLabel(row.name)} isBusy={isPending} onClick={end}>
              {TEXT.end}
            </Button>
          )}
        <Button variant="ghost" size="xs" icon={<TrashIcon />} aria-label={TEXT.delete(row.name)} onClick={() => setConfirmingDelete(true)} />
        {isConfirmingDelete ? (
          <RunDeleteDialog
            name={row.name}
            isPending={isPending}
            error={deleteError}
            onConfirm={remove}
            onClose={() => {
              setConfirmingDelete(false);
              setDeleteError(null);
            }}
          />
        ) : null}
        </span>
      </td>
    </tr>
  );
}

/** "Runs you started": Candidate with a pencil, Status ("Ended" once ended), Date on two lines, "See the review ↗", then Open run and End run while it can be taken, and a trash icon that asks first. */
export function TestRunsTable({ rows }: { readonly rows: readonly TestRunRow[] }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="challenge-runs">
      {error === null ? null : <p className="error" role="alert">{error}</p>}
      <TableWrap>
        <table className="ui-table challenge-runs-table" aria-label={TEXT.title}>
          <thead>
            <tr>
              <th scope="col">{TEXT.columns.candidate}</th>
              <th scope="col">{TEXT.columns.status}</th>
              <th scope="col">{TEXT.columns.date}</th>
              <th scope="col">{TEXT.columns.report}</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="challenge-runs-empty">{TEXT.empty}</td>
              </tr>
            ) : (
              rows.map((row) => <RunRow key={row.token} row={row} onError={setError} />)
            )}
          </tbody>
        </table>
      </TableWrap>
      <p className="challenge-runs-note">{TEXT.lifetime}</p>
    </div>
  );
}
