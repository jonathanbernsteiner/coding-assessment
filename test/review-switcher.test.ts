/** The review page's candidate switcher: the other submitted candidates with their decision. */
import { describe, expect, it } from "vitest";
import { SAMPLE } from "./challenge.ts";
import { switcherEntries } from "../lib/admin/review-switcher.ts";
import { buildInvite } from "../lib/invite/new-invite.ts";
import type { Invite } from "../lib/invite/schema.ts";
import { reviewIdFor } from "../lib/review/identity.ts";
import { START } from "./helpers.ts";

const at = (minutes: number) => new Date(START.getTime() + minutes * 60_000).toISOString();
const invite = (name: string, email: string) => buildInvite({ name, email, challengeId: "library-loans" }, SAMPLE, START);
const submittedAt = (base: Invite, minutes: number): Invite => ({
  ...base,
  state: { status: "submitted", startedAt: null, submittedAt: at(minutes), reason: "candidate", submission: null, collectionError: null, exploreStartedAt: null, reopen: null, walkthroughArchive: [], walkthrough: null },
});

describe("switcherEntries", () => {
  const ada = submittedAt(invite("Ada Lovelace", "ada@example.com"), 10);
  const grace = submittedAt(invite("Grace Hopper", "grace@example.com"), 40);
  const removed = { ...submittedAt(invite("Gone Person", "gone@example.com"), 20), removedAt: at(50) };
  const test = { ...submittedAt(invite("Try Out", "try@example.com"), 20), isTest: true };
  const started = invite("Linus Torvalds", "linus@example.com");

  it("lists the other submitted candidates newest first with their decision, Pending when none is stored", () => {
    const decisions = new Map([[grace.token, "advance" as const]]);
    expect(switcherEntries([ada, started, grace, removed, test], decisions, ada.token)).toEqual([
      { reviewId: reviewIdFor(grace.token), name: "Grace Hopper", decision: "advance", href: `/r/${reviewIdFor(grace.token)}` },
    ]);
    expect(switcherEntries([ada, grace], new Map(), grace.token).map((entry) => entry.name)).toEqual(["Ada Lovelace"]);
  });
});
