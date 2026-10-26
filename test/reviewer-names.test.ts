/** A reviewer reads as the team knows them now, wherever an author is listed (Submissions' Reviewers, its Filter, the notes). */
import { describe, expect, it } from "vitest";
import { withDisplayNames } from "../lib/submissions/reviewers.ts";
import { displayNamesById, namesById } from "../lib/team/display-name.ts";

const TEAM = [{ id: "pr", name: "Pat Reviewer walk", displayName: null }];

describe("reviewer names", () => {
  it("take the member's current name and avatar, and keep the stamped name for someone no longer on the team", () => {
    const stamped = new Map([["t1", [{ id: "pr", name: "Pat Reviewer" }, { id: "gone", name: "Max Weber" }]]]);
    const named = withDisplayNames(stamped, displayNamesById(TEAM), namesById(TEAM));
    expect(named.get("t1")).toEqual([
      { id: "pr", name: "Pat Reviewer walk", displayName: "PW" },
      { id: "gone", name: "Max Weber", displayName: null },
    ]);
  });
});
