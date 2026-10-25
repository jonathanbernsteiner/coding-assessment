import type { Metadata } from "next";
import { pageTitle } from "../admin/page-title.ts";
import { currentActor } from "./reviewer-session.ts";

/**
 * The tab title of a page about one stored record: "Library Loans · Assessments · Coding Assessment", "Settings ·
 * Founding Engineer · Roles · Coding Assessment" with a `leaf`. The record is read only for a signed-in reviewer, so
 * a logged-out visitor's tab never names it; without a session or a record the section alone shows.
 */
export async function recordTitle(section: string, readName: () => Promise<string | null>, leaf: string | null = null): Promise<Metadata> {
  const name = (await currentActor()) === null ? null : await readName();
  if (name === null) return { title: leaf === null ? section : { absolute: pageTitle(leaf, section) } };
  return { title: { absolute: pageTitle(...(leaf === null ? [] : [leaf]), name, section) } };
}
