/** Pure, so pages and client components read it too. */
import { retentionLabel } from "./organisation-defaults.ts";

/** Settings > Organisation's field problems. */
export const ORGANISATION_MESSAGES = {
  companyName: "Enter the company name candidates see.",
  companyNameChars: "Keep the company name on one line.",
  tooLong: (max: number) => `Keep it under ${max} characters.`,
  contactEmail: "Enter a valid email address.",
  retention: "Choose how long recordings are kept.",
} as const;

/** What the candidate's "what is recorded" dialog says about keeping: "Kept for 6 months, then deleted." */
export function retentionSentence(months: number | null): string {
  return months === null ? "Kept by the team, not deleted automatically." : `Kept for ${retentionLabel(months)}, then deleted.`;
}

export const SETTINGS_READ_MESSAGES = {
  /** A save that would build on a document it could not read: refused, so the defaults never overwrite the saved values. */
  refusedSave: "Couldn't load the saved settings, so nothing was saved: saving now could replace them with the defaults. Reload the page and try again.",
} as const;
