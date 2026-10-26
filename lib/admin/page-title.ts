/**
 * Browser tab titles under /r: "<page> · Coding Assessment", "Team · Settings · Coding Assessment", "Ada Lovelace · Coding Assessment".
 * The /r layout sets the template, so a page names only itself (`metadata.title = "Submissions"`, or
 * `generateMetadata` with the candidate's name); Settings adds its own level. Pure.
 */
import type { Metadata } from "next";

/** The product in every tab title (the brand, not Settings > Organisation's company name). */
const TITLE_BRAND = "Coding Assessment";
const SEPARATOR = " · ";

/** "Team", "Settings" → "Team · Settings · Coding Assessment": the whole title, for a test or an `absolute` title. */
export function pageTitle(...parts: readonly string[]): string {
  return [...parts.filter((part) => part.trim() !== ""), TITLE_BRAND].join(SEPARATOR);
}

/**
 * The template of a layout: its pages' own titles, then `levels`, then the brand. The default (a page
 * without a title) is the levels alone: the parent layout's template adds the brand to it, so a nested
 * default never reads "Settings · Coding Assessment · Coding Assessment".
 */
export function titleTemplate(...levels: readonly string[]): NonNullable<Metadata["title"]> {
  return { template: pageTitle("%s", ...levels), default: levels.length === 0 ? TITLE_BRAND : levels.join(SEPARATOR) };
}
