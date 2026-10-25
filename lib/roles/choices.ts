/** The role pickers' list logic (Team, Location): search, a typed new value, ticking. Pure. */
import { MAX_ROLE_LABEL_LENGTH } from "./schema.ts";

const keyOf = (value: string) => value.trim().toLowerCase();

/** The choices whose text holds the search, in any letter case, in their order. */
export function choicesMatching(choices: readonly string[], query: string): readonly string[] {
  const needle = keyOf(query);
  return needle === "" ? choices : choices.filter((choice) => choice.toLowerCase().includes(needle));
}

/** A typed value no choice already is (in any letter case) and short enough to store: the picker offers to add it. */
export function isNewChoice(choices: readonly string[], query: string): boolean {
  const typed = query.trim();
  return typed !== "" && typed.length <= MAX_ROLE_LABEL_LENGTH && !choices.some((choice) => keyOf(choice) === keyOf(typed));
}

/** Ticks a choice that is not picked, unticks one that is; the order of picking is kept (the first is the role's main place). */
export function toggleChoice(picked: readonly string[], choice: string): readonly string[] {
  return picked.some((value) => keyOf(value) === keyOf(choice)) ? picked.filter((value) => keyOf(value) !== keyOf(choice)) : [...picked, choice];
}

/** A typed value added to the picks, trimmed, once. */
export function addChoice(picked: readonly string[], typed: string): readonly string[] {
  const value = typed.trim();
  return value === "" || picked.some((choice) => keyOf(choice) === keyOf(value)) ? picked : [...picked, value];
}
