/** A member's name as the Profile card edits it: first and last. Pure, imported by the client form. */
export interface SplitName {
  readonly firstName: string;
  readonly lastName: string;
}

/** "Max von Berg" → "Max von" and "Berg": the last word is the last name, the rest the first. */
export function splitName(name: string): SplitName {
  const words = name.trim().split(/\s+/).filter((word) => word !== "");
  if (words.length <= 1) return { firstName: words[0] ?? "", lastName: "" };
  return { firstName: words.slice(0, -1).join(" "), lastName: words[words.length - 1] ?? "" };
}

export const joinName = ({ firstName, lastName }: SplitName): string => `${firstName} ${lastName}`.trim();
