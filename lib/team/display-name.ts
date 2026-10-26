/**
 * What a person's round avatar shows (Settings > Individual, "Display name"): what they chose, or
 * the initials of their first and last name. Pure, no server imports: the sidebar, the Team table,
 * the Reviewers column and the notes all draw their avatars with it.
 */
import { z } from "zod";

/** Short enough to fit a 24 px avatar: "JB", "Jo", "JvS". */
export const MAX_DISPLAY_NAME_LENGTH = 3;

const DISPLAY_NAME_PATTERN = /^[\p{L}\p{N}]+$/u;

export const DISPLAY_NAME_MESSAGES = {
  tooLong: `Use at most ${MAX_DISPLAY_NAME_LENGTH} characters.`,
  chars: "Use letters and numbers only.",
} as const;

/** A chosen display name: 1 to 3 letters or digits. Stored as typed (trimmed); an empty one is no choice. */
export const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_DISPLAY_NAME_LENGTH, DISPLAY_NAME_MESSAGES.tooLong)
  .regex(DISPLAY_NAME_PATTERN, DISPLAY_NAME_MESSAGES.chars);

/** "AL" for Ada Lovelace, "M" for Max, "JP" for "jean luc picard": the first letter of the first and the last word. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word !== "");
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

/** Anyone with a name, and maybe a display name of their own (a team member, a reviewer). */
export interface Named {
  readonly name: string;
  /** Null or missing: not chosen, the initials of the name are shown. */
  readonly displayName?: string | null;
}

/** What the person's avatar shows: their own display name, else the initials of their name. */
export function displayNameOf(person: Named): string {
  const own = person.displayName?.trim() ?? "";
  return own === "" ? initialsOf(person.name) : own;
}

/**
 * What to store for a display name typed on the profile: null when it is empty or the same as the
 * initials (it then follows a change of name), else the typed value.
 */
export function storedDisplayName(typed: string, name: string): string | null {
  const value = typed.trim();
  return value === "" || value === initialsOf(name) ? null : value;
}

export function namesById(members: readonly (Named & { readonly id: string })[]): ReadonlyMap<string, string> {
  return new Map(members.map((member) => [member.id, member.name]));
}

/** Display names by member id, for lists that only hold an id and a name (verdict and note authors). */
export function displayNamesById(members: readonly (Named & { readonly id: string })[]): ReadonlyMap<string, string> {
  return new Map(members.map((member) => [member.id, displayNameOf(member)]));
}
