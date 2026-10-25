"use client";

import { MAX_ANSWER_SECONDS, MIN_ANSWER_SECONDS } from "../../../lib/challenges/schema.ts";
import { Button } from "../ui/button.tsx";
import { CloseIcon } from "../ui/icons.tsx";
import type { Draft } from "./configuration-draft.ts";
import { numberOf } from "./configuration-draft.ts";
import { NumberInput } from "./number-input.tsx";
import { AutoGrowTextarea } from "./question-textarea.tsx";
import { CHALLENGE_TEXT } from "./texts.ts";

const TEXT = CHALLENGE_TEXT.config;

interface QuestionRowProps {
  readonly number: number;
  readonly question: Draft["questions"][number];
  /** The rule this question breaks, under it. */
  readonly error?: string;
  readonly onChange: (next: Draft["questions"][number]) => void;
  readonly onRemove: () => void;
}

/** One question: its number, the text in a textarea that grows with it, the seconds, and a remove button. */
export function QuestionRow({ number, question, error, onChange, onRemove }: QuestionRowProps) {
  return (
    <div className="dx-row challenge-question-row">
      <span className="challenge-question-number">{number}.</span>
      <AutoGrowTextarea className="challenge-question-text" aria-label={TEXT.questionText(number)} value={question.text} placeholder={TEXT.questionPlaceholder} required onChange={(event) => onChange({ ...question, text: event.target.value })} />
      <span className="challenge-question-seconds">
        <NumberInput label={TEXT.questionSeconds(number)} min={MIN_ANSWER_SECONDS} max={MAX_ANSWER_SECONDS} value={question.answerSeconds} onChange={(value) => onChange({ ...question, answerSeconds: numberOf(value) })} />
        <span className="dx-row-unit">{TEXT.seconds}</span>
      </span>
      <Button variant="ghost" size="sm" icon={<CloseIcon />} aria-label={TEXT.removeQuestion(number)} onClick={onRemove} />
      {error === undefined ? null : <span className="dx-row-error" role="alert">{error}</span>}
    </div>
  );
}
