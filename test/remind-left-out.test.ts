/** Why "Remind N not started" names fewer people than the Not started count. */
import { describe, expect, it } from "vitest";
import type { CandidateCard } from "../lib/admin/board.ts";
import { remindLeftOutOf } from "../components/admin/candidate-actions/remind-all-dialog.tsx";

const card = (token: string, key: string, chip: string, resend: boolean, list = "not_started"): CandidateCard =>
  ({ token, status: { key, chip, list }, menu: { resend } }) as unknown as CandidateCard;

describe("Remind's left out", () => {
  it("names who Not started counts but Remind leaves out, and nothing when the counts agree", () => {
    const invited = [card("a", "invited", "not_started", true), card("b", "invited", "not_started", true)];
    expect(remindLeftOutOf(invited)).toBeNull();
    const cards = [...invited, card("c", "in_progress", "in_progress", false), card("d", "uploaded", "not_started", false), card("e", "uploaded", "not_started", false), card("f", "transcribed", "review_pending", false, "review_pending")];
    expect(remindLeftOutOf(cards)).toBe("Not started also counts 1 in progress and 2 awaiting invite, who can't be reminded.");
    expect(remindLeftOutOf([...invited, card("c", "in_progress", "in_progress", false)])).toBe("Not started also counts 1 in progress, who can't be reminded.");
  });
});
