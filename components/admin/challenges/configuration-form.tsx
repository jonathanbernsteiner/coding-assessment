"use client";

import { type FormEvent, useCallback, useState, useTransition } from "react";
import { saveChallengeConfigurationAction } from "../../../app/r/assessments/[id]/actions.ts";
import { plural } from "../../../lib/format/plural.ts";
import { totalRecordingMs } from "../../../lib/challenges/configuration.ts";
import { type Challenge, MAX_CONFIGURED_QUESTIONS, MAX_TIME_LIMIT_LABEL } from "../../../lib/challenges/schema.ts";
import { formatClock } from "../../../lib/walkthrough/timing.ts";
import { Button } from "../ui/button.tsx";
import { ConfigRow, SettingsCard } from "../settings/settings-rows.tsx";
import { type Draft, draftOf, type FieldErrors, fieldErrorsOf, isSameDraft, LIMITS, NEW_QUESTION_SECONDS, numberOf, QUESTION_KEY, splitMinutes, toMinutes } from "./configuration-draft.ts";
import { QuestionRow } from "./question-row.tsx";
import { useKeptDraft } from "./use-kept-draft.ts";
import { WorkspaceRows } from "./workspace-rows.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";
import { NumberInput } from "./number-input.tsx";

const TEXT = CHALLENGE_TEXT.config;
type SaveStatus = { readonly isOk: boolean; readonly message: string } | null;

/** What the line beside Save says: the error, "Saved.", "Not saved yet." while dirty, else where saved values apply. */
function SaveNote({ status, isDirty, questionCount }: { readonly status: SaveStatus; readonly isDirty: boolean; readonly questionCount: number }) {
  if (status !== null) return <span className={status.isOk ? "challenge-config-note" : "challenge-config-error"} role={status.isOk ? "status" : "alert"}>{status.message}</span>;
  if (questionCount === 0) return <span className="challenge-config-note">{TEXT.noQuestionsYet}</span>;
  return <span className="challenge-config-note">{isDirty ? TEXT.unsaved : TEXT.applies}</span>;
}

/**
 * The assessment's settings as settings rows: under "Take-home" the Workspace as text, Time limit (hours and minutes;
 * always timed, a workspace lives five hours at most), Submission deadline (days after the invite); then
 * Walkthrough recording: the read time and the questions; Save.
 */
export function ConfigurationForm({ challenge, hasInvites }: { readonly challenge: Challenge; /** Candidates were invited (test runs aside): the questions may not go to zero. */ readonly hasInvites: boolean }) {
  const [stored, setStored] = useState(challenge);
  const [draft, setDraft] = useState<Draft>(draftOf(challenge));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<SaveStatus>(null);
  const [isPending, startSave] = useTransition();
  const isDirty = !isSameDraft(draft, draftOf(stored));
  const restore = useCallback((kept: Draft) => setDraft(kept), []);
  useKeptDraft(stored.id, stored.version, draft, isDirty, restore);
  const change = (next: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...next }));
    setStatus(null);
  };
  const changeQuestion = (index: number, next: Draft["questions"][number]) => change({ questions: draft.questions.map((question, at) => (at === index ? next : question)) });
  const removeQuestion = (index: number) => change({ questions: draft.questions.filter((_, at) => at !== index) });
  /**
   * Swaps a question with its neighbour; the focus follows the button to the question's new place, so the keyboard
   * can keep moving it. At the top or the bottom that button is off, so the focus takes the question's other one.
   */
  const moveQuestion = (index: number, step: -1 | 1) => {
    const target = index + step;
    const next = draft.questions.map((question, at) => (at === index ? draft.questions[target] : at === target ? draft.questions[index] : question)).filter((question): question is Draft["questions"][number] => question !== undefined);
    change({ questions: next });
    const [same, other] = step === -1 ? ["up", "down"] : ["down", "up"];
    const button = (direction: string) => document.querySelector<HTMLButtonElement>(`[data-move="${target + 1}-${direction}"]:not(:disabled)`);
    requestAnimationFrame(() => (button(same) ?? button(other))?.focus());
  };
  const addQuestion = () => change({ questions: [...draft.questions, { text: "", answerSeconds: NEW_QUESTION_SECONDS }] });
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The rules are checked here first, so each wrong field says so under its row; the server checks again.
    const found = fieldErrorsOf(draft, hasInvites);
    setErrors(found);
    if (Object.keys(found).length > 0) return setStatus({ isOk: false, message: TEXT.fixFields });
    startSave(async () => {
      const result = await saveChallengeConfigurationAction(stored.id, stored.version, draft);
      if (!result.ok) return setStatus({ isOk: false, message: result.message });
      setStored(result.challenge);
      setDraft(draftOf(result.challenge));
      setStatus({ isOk: true, message: TEXT.saved });
    });
  };
  const { hours, minutes } = splitMinutes(draft.timeLimitMinutes);
  const total = formatClock(totalRecordingMs({ readSeconds: draft.readSeconds, questions: draft.questions }));

  return (
    <form className="challenge-config" onSubmit={save} noValidate>
      <h2 className="dx-settings-heading">{TEXT.round}</h2>
      <SettingsCard>
        <WorkspaceRows desktopEditors={draft.desktopEditors} onDesktopEditors={(isOn) => change({ desktopEditors: isOn })} />
        <ConfigRow label={TEXT.timeLimit} hint={TEXT.timeLimitHint(MAX_TIME_LIMIT_LABEL)} error={errors.timeLimitMinutes}>
          <NumberInput label={TEXT.hours} min={0} max={LIMITS.maxHours} value={hours} onChange={(value) => change({ timeLimitMinutes: toMinutes(numberOf(value), minutes) })} />
          <span className="dx-row-unit">{TEXT.hours}</span>
          <NumberInput label={TEXT.minutes} min={0} max={LIMITS.maxMinutesOfHour} value={minutes} onChange={(value) => change({ timeLimitMinutes: toMinutes(hours, numberOf(value)) })} />
          <span className="dx-row-unit">{TEXT.minutes}</span>
        </ConfigRow>
        <ConfigRow label={TEXT.deadline} hint={TEXT.deadlineHint} error={errors.deadlineDays}>
          <NumberInput label={TEXT.days} min={LIMITS.minDays} max={LIMITS.maxDays} value={draft.deadlineDays} onChange={(value) => change({ deadlineDays: numberOf(value) })} />
          <span className="dx-row-unit">{TEXT.daysAfterInvite}</span>
        </ConfigRow>
      </SettingsCard>
      <h2 className="dx-settings-heading">{TEXT.reflection}</h2>
      <SettingsCard>
        <ConfigRow label={TEXT.readTime} error={errors.readSeconds}>
          <NumberInput label={TEXT.readTime} min={LIMITS.minReadSeconds} max={LIMITS.maxReadSeconds} value={draft.readSeconds} onChange={(value) => change({ readSeconds: numberOf(value) })} />
          <span className="dx-row-unit">{TEXT.seconds}</span>
        </ConfigRow>
      </SettingsCard>
      {/* The questions take the wide column, so a long one reads in one to three lines */}
      <h2 className="dx-settings-heading challenge-questions-heading">{TEXT.questions}</h2>
      <div className="dx-settings-card dx-settings-card--wide challenge-questions-card">
        <div className="dx-row dx-row--stack challenge-questions">
          <ol className="challenge-question-list">
            {draft.questions.map((question, index) => (
              <li key={index}>
                <QuestionRow
                  number={index + 1}
                  question={question}
                  error={errors[QUESTION_KEY(index)]}
                  onChange={(next) => changeQuestion(index, next)}
                  onRemove={() => removeQuestion(index)}
                  onMoveUp={index === 0 ? null : () => moveQuestion(index, -1)}
                  onMoveDown={index === draft.questions.length - 1 ? null : () => moveQuestion(index, 1)}
                />
              </li>
            ))}
          </ol>
          {errors.questions === undefined ? null : <span className="dx-row-error" role="alert">{errors.questions}</span>}
          <div className="challenge-questions-foot">
            <p className="challenge-recording">{TEXT.recording(total, plural(draft.questions.length, "question"))}</p>
            <button type="button" className="dx-link challenge-add" disabled={draft.questions.length >= MAX_CONFIGURED_QUESTIONS} onClick={addQuestion}>
              {TEXT.addQuestion}
            </button>
          </div>
        </div>
      </div>
      <div className="dx-settings-actions">
        <SaveNote status={status} isDirty={isDirty} questionCount={draft.questions.length} />
        <Button type="submit" variant="primary" isBusy={isPending} disabled={!isDirty}>{isPending ? TEXT.saving : TEXT.save}</Button>
      </div>
    </form>
  );
}
