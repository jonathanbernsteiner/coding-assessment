/** `pnpm invite`: name, email and an optional --challenge, Library Loans by default. */
import { describe, expect, it } from "vitest";
import { parseInviteArgs } from "../scripts/invite-args.ts";

const ADA = { name: "Ada Lovelace", email: "ada@example.com" };

describe("pnpm invite's arguments", () => {
  it("takes name and email, with Library Loans unless --challenge names another", () => {
    expect(parseInviteArgs(["Ada Lovelace", "ada@example.com"])).toEqual({ ...ADA, challengeId: "library-loans" });
    expect(parseInviteArgs(["Ada Lovelace", "ada@example.com", "--challenge", "library-loans"]).challengeId).toBe("library-loans");
    expect(parseInviteArgs(["--challenge=library-loans", "Ada Lovelace", "ada@example.com"]).challengeId).toBe("library-loans");
  });

  it("says which challenges exist, and how to call it", () => {
    expect(() => parseInviteArgs(["Ada", "ada@example.com", "--challenge", "nope"])).toThrow(/Unknown challenge "nope"\. Known: library-loans\./);
    expect(() => parseInviteArgs(["Ada"])).toThrow(/Usage: pnpm invite "<name>" <email> \[--challenge <id>\]/);
    expect(() => parseInviteArgs(["Ada", "ada@example.com", "--editor", "vim"])).toThrow(/Unknown option '--editor'/);
  });
});
