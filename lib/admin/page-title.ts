import type { Metadata } from "next";

/** The product in every tab title (the brand, not Settings > Organisation's company name). */
export const TITLE_BRAND = "Coding Assessment";
const SEPARATOR = " · ";

export function pageTitle(...parts: readonly string[]): string {
  return [...parts.filter((part) => part.trim() !== ""), TITLE_BRAND].join(SEPARATOR);
}

/** The template of a layout: its pages' own titles, then `levels`, then the brand. */
export function titleTemplate(...levels: readonly string[]): NonNullable<Metadata["title"]> {
  return { template: pageTitle("%s", ...levels), default: pageTitle(...levels) };
}
