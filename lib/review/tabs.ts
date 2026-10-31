/**
 * The review page's tabs, in order: Summary, Code, Recording, AI chats,
 * Activity, then Feedback.
 * The URL picks one. Pure.
 */

import { LIST_BACK_PARAM, LIST_FROM_PARAM } from "../submissions/params.ts";
export const REVIEW_TABS = ["overview", "code", "video", "prompts", "timeline", "feedback"] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number];


export function reviewTabOf(raw: unknown): ReviewTab {
  return REVIEW_TABS.find((tab) => tab === raw) ?? "overview";
}

/** The list the reviewer came from (lib/review/list-context.ts), carried on every review link. */
export interface ReviewList {
  /** The Submissions list's own query ("status=expired&sort=oldest"); "" for the plain list. */
  readonly from: string;
  /** The role board Close returns to; null for the Submissions list. */
  readonly back: string | null;
}

export const PLAIN_LIST: ReviewList = { from: "", back: null };

export interface ReviewLinkExtras {
  readonly list?: ReviewList;
  /** A file of the Code tab. */
  readonly file?: string;
}

/** /r/<id>, then ?tab=, &file=, &from= and &back= when they are not the defaults (lib/submissions/params.ts names the last two). */
export function reviewPath(id: string, tab: ReviewTab = "overview", extras: ReviewLinkExtras = {}): string {
  const { from, back } = extras.list ?? PLAIN_LIST;
  const params = new URLSearchParams();
  if (tab !== "overview") params.set("tab", tab);
  if (extras.file !== undefined) params.set("file", extras.file);
  if (from !== "") params.set(LIST_FROM_PARAM, from);
  if (back !== null) params.set(LIST_BACK_PARAM, back);
  const search = params.toString();
  return search === "" ? `/r/${id}` : `/r/${id}?${search}`;
}
