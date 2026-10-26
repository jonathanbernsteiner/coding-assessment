/**
 * Settings > Organisation's values as the pages use them, and their defaults. Pure and without server imports: candidate client components read it.
 */
import { COMPANY, SUPPORT_EMAIL } from "../assessment.ts";
import { RECORDING_RETENTION_MONTHS } from "../walkthrough/retention.ts";

/** The choices for keeping recordings, in months; null keeps them. */
export const RETENTION_MONTH_CHOICES = [1, 3, 6, 12, 24] as const;
export type RetentionMonths = (typeof RETENTION_MONTH_CHOICES)[number];

export interface Organisation {
  /** "Coding Assessment": on the candidate pages ("Assigned by: Coding Assessment") and in emails ({{company}}). */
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
