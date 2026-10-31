import { describe, expect, it } from "vitest";
import { formatDeadline, inviteDeadline, isPastDeadline } from "../lib/invite/deadline.ts";

describe("invite deadline", () => {
  it("is 11:59 PM PDT seven days out", () => {
    // Oct 23, 3:00 AM PDT -> Oct 30, 11:59:59 PM PDT (UTC-7)
    expect(inviteDeadline(new Date("2026-10-23T10:00:00Z"), 7).toISOString()).toBe("2026-10-31T06:59:59.000Z");
  });

  it("uses PST when the deadline day is after the switch on Nov 1", () => {
    // Oct 26 -> Nov 2, 11:59:59 PM PST (UTC-8)
    expect(inviteDeadline(new Date("2026-10-26T12:00:00Z"), 7).toISOString()).toBe("2026-11-03T07:59:59.000Z");
  });

  it("counts the day in Pacific time, not UTC", () => {
    // Oct 24, 06:30 UTC is still Oct 23, 11:30 PM PDT, so the deadline is Oct 30.
    expect(inviteDeadline(new Date("2026-10-24T06:30:00Z"), 7).toISOString()).toBe("2026-10-31T06:59:59.000Z");
  });

  it("formats the day and the time", () => {
    expect(formatDeadline(new Date("2026-10-31T06:59:59Z"))).toBe("Oct 30, 2026 at 11:59 PM PT");
  });

  it("is past only after the deadline instant", () => {
    const deadline = "2026-10-31T06:59:59.000Z";
    expect(isPastDeadline(deadline, new Date("2026-10-31T06:59:59.000Z"))).toBe(false);
    expect(isPastDeadline(deadline, new Date("2026-10-31T07:00:00.000Z"))).toBe(true);
  });
});
