"use client";

import { type ChangeEvent, type FormEvent, useState, useTransition } from "react";
import { bulkUploadAction, type UploadResult } from "../../../app/r/invites/candidate-actions.ts";
import type { ChallengeChoice } from "../../../lib/challenges/schema.ts";
import { MAX_SECTION_LENGTH } from "../../../lib/invite/schema.ts";
import { NoChallengeNotice } from "../invite-dialog.tsx";
import { ACTIONS_TEXT as TEXT } from "../texts.ts";
import { Button } from "../ui/button.tsx";
import { Dialog, DialogFooter } from "../ui/dialog.tsx";
import { Field, Input, Select, Textarea } from "../ui/field.tsx";

type Uploaded = Extract<UploadResult, { ok: true }>;
const ACCEPTED_FILES = ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";

interface BulkUploadDialogProps {
  readonly challenges: readonly ChallengeChoice[];
  /** The rows are in; the result stays in the dialog (no toast), the page refreshes behind it. */
  readonly onUploaded: () => void;
  readonly onClose: () => void;
}

/** What went in and what was skipped, then Close. */
function Outcome({ uploaded, onClose }: { readonly uploaded: Uploaded; readonly onClose: () => void }) {
  return (
    <>
      <div className="upload-result" role="status">
        <p>{TEXT.upload.added(uploaded.added)}.</p>
        {uploaded.skipped.length === 0 ? null : <p className="muted">{TEXT.upload.skipped(uploaded.skipped)}</p>}
        {uploaded.problems.map((problem) => (
          <p key={problem} className="muted">{problem}</p>
        ))}
      </div>
      <DialogFooter>
        <Button variant="primary" onClick={onClose}>{TEXT.close}</Button>
      </DialogFooter>
    </>
  );
}

/** "Upload candidates" (ref 18): Section, the assessment, Choose file or paste, the header rule, Upload. */
export function BulkUploadDialog({ challenges, onUploaded, onClose }: BulkUploadDialogProps) {
  const [challengeId, setChallengeId] = useState(challenges[0]?.id ?? "");
  const [sheet, setSheet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<Uploaded | null>(null);
  const [isPending, startUpload] = useTransition();

  const readFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file === undefined) return;
    file.text().then(setSheet, () => setError(TEXT.upload.fileUnreadable));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const section = new FormData(event.currentTarget).get("section");
    startUpload(async () => {
      setError(null);
      const result = await bulkUploadAction({ challengeId, section, sheet });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setUploaded(result);
      onUploaded();
    });
  };

  if (uploaded !== null) {
    return (
      <Dialog title={TEXT.upload.title} onClose={onClose}>
        <Outcome uploaded={uploaded} onClose={onClose} />
      </Dialog>
    );
  }
  return (
    <Dialog title={TEXT.upload.title} description={TEXT.upload.text} onClose={onClose}>
      <form className="admin-form" onSubmit={submit}>
        <Field label={TEXT.upload.section}>
          <Input name="section" maxLength={MAX_SECTION_LENGTH} placeholder={TEXT.upload.sectionPlaceholder} autoComplete="off" />
        </Field>
        <Field label={TEXT.upload.assessment}>
          <Select name="challengeId" disabled={challenges.length < 2} value={challengeId} onChange={(event) => setChallengeId(event.target.value)}>
            {challenges.map((challenge) => (
              <option key={challenge.id} value={challenge.id}>{challenge.title}</option>
            ))}
          </Select>
        </Field>
        <div className="upload-file">
          <label className="ui-button ui-button--secondary">
            {TEXT.upload.chooseFile}
            <input type="file" accept={ACCEPTED_FILES} hidden onChange={readFile} />
          </label>
          <span>{TEXT.upload.orPaste}</span>
        </div>
        <p className="muted">{TEXT.upload.rule}</p>
        <Textarea className="upload-sheet" aria-label={TEXT.upload.title} rows={4} value={sheet} placeholder={TEXT.upload.placeholder} onChange={(event) => setSheet(event.target.value)} />
        {challenges.length === 0 ? <NoChallengeNotice scope="role" /> : null}
        {error === null ? null : <p className="error" role="alert">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{TEXT.close}</Button>
          <Button type="submit" variant="primary" isBusy={isPending} disabled={sheet.trim() === "" || challenges.length === 0}>{isPending ? TEXT.upload.uploading : TEXT.upload.button}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
