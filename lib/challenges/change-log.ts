/** What a Configuration save changed, in one line for the server log. Pure. */
import type { Actor } from "../history/actor.ts";
import type { Challenge } from "./schema.ts";

type Settings = Pick<Challenge, "id" | "timeLimitMinutes" | "deadlineDays" | "readSeconds" | "questions"> & Partial<Pick<Challenge, "desktopEditors">>;

const arrow = (from: unknown, to: unknown) => `${String(from)} → ${String(to)}`;

function questionChanges(before: Settings, after: Settings): readonly string[] {
  const count = Math.max(before.questions.length, after.questions.length);
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const was = before.questions[index];
    const is = after.questions[index];
    if (was === undefined) return `question ${number} added`;
    if (is === undefined) return `question ${number} removed`;
    const parts = [
      ...(was.answerSeconds === is.answerSeconds ? [] : [`question ${number} answer ${arrow(was.answerSeconds, is.answerSeconds)} s`]),
      ...(was.text === is.text ? [] : [`question ${number} text changed`]),
    ];
    return parts.join("; ");
  }).filter((line) => line !== "");
}

/** "Challenge library-loans: time limit 30 → 25 min; question 3 answer 240 → 180 s (by Max)"; "no changes" when nothing differs. */
export function describeChallengeChange(before: Settings, after: Settings, actor: Actor | null): string {
  const changes = [
    ...(before.timeLimitMinutes === after.timeLimitMinutes ? [] : [`time limit ${arrow(before.timeLimitMinutes, after.timeLimitMinutes)} min`]),
    ...(before.deadlineDays === after.deadlineDays ? [] : [`deadline ${arrow(before.deadlineDays, after.deadlineDays)} days`]),
    ...(before.readSeconds === after.readSeconds ? [] : [`read time ${arrow(before.readSeconds, after.readSeconds)} s`]),
    ...((before.desktopEditors ?? true) === (after.desktopEditors ?? true) ? [] : [`desktop editors ${after.desktopEditors === false ? "off" : "on"}`]),
    ...questionChanges(before, after),
  ];
  const by = actor === null ? "" : ` (by ${actor.name})`;
  return `Challenge ${after.id}: ${changes.length === 0 ? "no changes" : changes.join("; ")}${by}`;
}
