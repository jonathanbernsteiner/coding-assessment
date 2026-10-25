/**
 * Settings > Organisation's values as the pages use them, and their defaults (the values fixed in
 * the code before Oct 26). Pure and without server imports: candidate client components read it.
 */
import { COMPANY, SUPPORT_EMAIL } from "../assessment.ts";
import { RECORDING_RETENTION_MONTHS } from "../walkthrough/retention.ts";

/** The choices for keeping recordings, in months; null keeps them. */
export const RETENTION_MONTH_CHOICES = [1, 3, 6, 12, 24] as const;
export type RetentionMonths = (typeof RETENTION_MONTH_CHOICES)[number];

export interface Organisation {
  readonly companyName: string;
  /** Where candidates write with questions: their pages, and {{contactEmail}} in emails. */
  readonly contactEmail: string;
  /** Months after recording that walkthrough videos are deleted; null: kept. */
  readonly retentionMonths: RetentionMonths | null;
}

export const DEFAULT_ORGANISATION: Organisation = {
  companyName: COMPANY,
  contactEmail: SUPPORT_EMAIL,
  retentionMonths: RECORDING_RETENTION_MONTHS,
};

/** "6 months", "1 month", or "Keep" for null: the select's labels. */
export function retentionLabel(months: number | null): string {
  if (months === null) return "Keep";
  return months === 1 ? "1 month" : `${months} months`;
}

/** What the candidate's "what is recorded" dialog says about keeping: "Kept for 6 months, then deleted." */
export function retentionSentence(months: number | null): string {
  return months === null ? "Kept by the team, not deleted automatically." : `Kept for ${retentionLabel(months)}, then deleted.`;
}
