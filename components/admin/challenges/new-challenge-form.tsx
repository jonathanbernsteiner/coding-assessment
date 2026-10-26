"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, type DragEvent, useEffect, useId, useRef, useState, useTransition } from "react";
import { MAX_STARTER_ZIP_BYTES, STARTER_ZIP_MESSAGES } from "../../../lib/challenges/starter-limits.ts";
import { suggestedTitle, topFolderOf } from "../../../lib/challenges/zip-peek.ts";
import { type TopbarSaveState, useTopbarSave } from "../topbar-save.tsx";
import { Field, Input, Select } from "../ui/field.tsx";
import { CheckIcon } from "../ui/icons.tsx";
import { UploadIcon } from "./icons.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";
import { phaseLabel, uploadChallenge, type UploadMode, type UploadPhase } from "./upload-client.ts";

const TEXT = CHALLENGE_TEXT.newPage;
const MEGABYTE = 1024 * 1024;
const MAX_TITLE_LENGTH = 80;

interface NewChallengeFormProps {
  /** The titles of the stored roles (lib/roles). */
  readonly roles: readonly string[];
  /** How the zip travels: straight into hosted storage, or through the local server's route. */
  readonly mode: UploadMode;
}

/** The topbar's "Create assessment" before the form runs (app/r/assessments/new/page.tsx); it says what is missing when pressed too early. */
export const CREATE_INITIAL: TopbarSaveState = { formId: null, label: TEXT.send, isBusy: false, isDisabled: false, note: null };

const isZip = (file: File) => /\.zip$/i.test(file.name);
const megabytesOf = (bytes: number) => (bytes / MEGABYTE).toFixed(1);

/** The title to suggest for a zip: its top folder, else its file name. */
async function suggestFor(file: File): Promise<string> {
  const folder = await file.arrayBuffer().then(topFolderOf, () => null);
  return suggestedTitle(folder, file.name);
}

/**
 * One card as wide as the page with Starter zip (a drop zone) across it, Title and Role (the custom Select)
 * side by side under it, progress and every failure as one line; "Create assessment" is the topbar's
 * primary.
 */
export function NewChallengeForm({ roles, mode }: NewChallengeFormProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [isTitleTyped, setTitleTyped] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<UploadPhase | null>(null);
  const [isDragging, setDragging] = useState(false);
  // The drop zone is named by its own words (WCAG 2.5.3, label in name), not only by the field's "Starter zip".
  const dropTextId = useId();
  const [isPending, startUpload] = useTransition();
  // The page streams its shell first (loading.tsx): the drop zone says when it is live, so a file picked before hydration is not lost.
  const [isReady, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const take = (next: File | undefined) => {
    setError(null);
    if (next === undefined) return;
    if (!isZip(next)) return setError(TEXT.onlyZip);
    if (next.size > MAX_STARTER_ZIP_BYTES) return setError(STARTER_ZIP_MESSAGES.tooBig);
    setFile(next);
    if (!isTitleTyped) void suggestFor(next).then(setTitle);
  };
  const drop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragging(false);
    take(event.dataTransfer.files[0]);
  };
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    take(event.target.files?.[0]);
    event.target.value = "";
  };
  const attach = (next: string) => {
    setRole(next === "" ? null : next);
    setError(null);
  };

  const send = () => {
    // A file picked before the form was live sits in the input without a change event: take it now.
    const chosen = file ?? input.current?.files?.[0] ?? null;
    if (chosen !== null && file === null) take(chosen);
    if (chosen === null) return setError(TEXT.needFile);
    if (role === null) return setError(TEXT.needRole);
    startUpload(async () => {
      setError(null);
      const outcome = await uploadChallenge(mode, chosen, role, title, setPhase);
      if (!outcome.ok) {
        setPhase(null);
        return setError(outcome.message);
      }
      setPhase({ kind: "creating" });
      router.push(outcome.href);
    });
  };

  useTopbarSave({ formId: null, label: isPending ? TEXT.uploading : TEXT.send, isBusy: isPending, isDisabled: false, note: null }, send);

  return (
    <div className="dx-settings-card new-challenge-card">
      <Field label={TEXT.zipLabel} hint={TEXT.dropHint}>
        <button
          type="button"
          className={["new-challenge-drop", isDragging && "is-dragging", file !== null && "has-file"].filter(Boolean).join(" ")}
          data-ready={isReady ? "true" : undefined}
          aria-labelledby={dropTextId}
          disabled={isPending}
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          {file === null ? <UploadIcon /> : <CheckIcon />}
          <span id={dropTextId}>{file === null ? TEXT.dropZone : TEXT.chosen(file.name, megabytesOf(file.size))}</span>
        </button>
      </Field>
      <input ref={input} type="file" accept=".zip,application/zip" hidden aria-label={TEXT.dropZone} onChange={pick} />
      <Field label={TEXT.titleLabel}>
        <Input
          name="title"
          value={title}
          placeholder={TEXT.titlePlaceholder}
          maxLength={MAX_TITLE_LENGTH}
          autoComplete="off"
          disabled={isPending}
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleTyped(true);
            setError(null);
          }}
        />
      </Field>
      <Field label={TEXT.roleLabel}>
        <Select name="role" value={role ?? ""} disabled={isPending} placeholder={TEXT.rolePlaceholder} options={roles.map((item) => ({ value: item, label: item }))} onChange={(event) => attach(event.target.value)} />
      </Field>
      {isPending && phase !== null ? (
        <p className="new-challenge-progress" role="status" aria-live="polite">
          {phase.kind === "uploading" ? <span className="new-challenge-bar" style={{ width: `${phase.percent}%` }} aria-hidden="true" /> : null}
          <span>{phaseLabel(phase)}</span>
        </p>
      ) : null}
      {error === null ? null : <p className="error new-challenge-error" role="alert">{error}</p>}
    </div>
  );
}
