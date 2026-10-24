import { SAMPLE } from "./challenge.ts";
import { describe, expect, it } from "vitest";
import { buildInvite, candidateLink } from "../lib/invite/new-invite.ts";
import { hasStatus, INVITE_TOKEN_PATTERN, type Invite } from "../lib/invite/schema.ts";
import {
  beginBoot,
  beginReset,
  beginSubmit,
  completeBoot,
  completeSubmit,
  enterWindowMsOf,
  isUnattended,
  OPERATION_STALE_MS,
  settleStale,
  startClock,
  UNATTENDED_MESSAGE,
  abandonUnattended,
} from "../lib/invite/transitions.ts";
import { viewOf } from "../lib/invite/view.ts";
import { START } from "./helpers.ts";

const ENTER_WINDOW_MS = enterWindowMsOf(SAMPLE);

const later = (ms: number) => new Date(START.getTime() + ms);
const WORKSPACE = { sandboxId: "sbx-1", url: "https://sbx-1.example.test/", ssh: null };

function invited(): Invite {
  return buildInvite({ name: "Ada", email: "ada@example.com", challengeId: "library-loans" }, SAMPLE, START);
}

function booting() {
  const invite = invited();
  if (!hasStatus(invite, "invited")) throw new Error("expected invited");
  return beginBoot(invite, START);
}

describe("new invites", () => {
  it("get a 64 hex token, version 0 and the invited state", () => {
    const invite = invited();
    expect(invite.token).toMatch(INVITE_TOKEN_PATTERN);
    expect(invite.version).toBe(0);
    expect(invite.state).toEqual({ status: "invited", lastError: null });
    expect(invited().token).not.toBe(invite.token);
  });

  it("link to /c/<token>", () => {
    expect(candidateLink("http://localhost:3000", "ab".repeat(32))).toBe(`http://localhost:3000/c/${"ab".repeat(32)}`);
  });
});

describe("transitions", () => {
  it("raise the version and never change the input", () => {
    const before = invited();
    const snapshot = structuredClone(before);
    const after = booting();
    expect(after.version).toBe(1);
    expect(before).toEqual(snapshot);
  });

  it("settle a boot that crashed only once it is stale", () => {
    const stuck = booting();
    expect(settleStale(stuck, later(OPERATION_STALE_MS - 1))).toBeNull();
    expect(settleStale(stuck, later(OPERATION_STALE_MS))?.state).toEqual({ status: "invited", lastError: null });
  });
});

describe("settling crashed claims", () => {
  const active = () => completeBoot(booting(), WORKSPACE, START);

  it("turns a stuck reset into an active invite without a workspace", () => {
    const settled = settleStale(beginReset(active(), START), later(OPERATION_STALE_MS));
    expect(settled?.state).toEqual({ status: "active", startedAt: null, bootedAt: null, workspace: null, lastError: null });
  });

  it("turns a stuck submit back into active with its workspace, ready to retry", () => {
    const settled = settleStale(beginSubmit(active(), "time_up", START), later(OPERATION_STALE_MS));
    expect(settled?.state).toMatchObject({ status: "active", workspace: WORKSPACE });
  });

  it("leaves settled states alone", () => {
    expect(settleStale(active(), later(OPERATION_STALE_MS * 10))).toBeNull();
  });
});

describe("viewOf", () => {
  const active = () => completeBoot(booting(), WORKSPACE, START);

  it("maps each running state to its screen", () => {
    const submitting = beginSubmit(active(), "candidate", START);
    expect(viewOf(beginReset(active(), START), START)).toBe("workspace");
    expect(viewOf(submitting, START)).toBe("submitting");
    expect(viewOf(completeSubmit(submitting, { submission: null, collectionError: null }, START), START)).toBe("submitted");
  });

  it("shows expired for a crashed boot after the deadline", () => {
    const stuck = booting();
    expect(viewOf(stuck, new Date(Date.parse(stuck.deadline) + 1))).toBe("expired");
  });

  it("shows start, then expired after the deadline", () => {
    const invite = invited();
    expect(viewOf(invite, START)).toBe("start");
    expect(viewOf(invite, new Date(Date.parse(invite.deadline) + 1))).toBe("expired");
  });

  it("shows booting until a boot is stale, then start again", () => {
    expect(viewOf(booting(), later(1_000))).toBe("booting");
    expect(viewOf(booting(), later(OPERATION_STALE_MS))).toBe("start");
  });

  it("keeps a started workspace open past the deadline", () => {
    const active = completeBoot(booting(), WORKSPACE, START);
    expect(viewOf(active, new Date(Date.parse(active.deadline) + 1))).toBe("workspace");
  });
});

describe("the clock starts on the first entry", () => {
  const active = () => completeBoot(booting(), WORKSPACE, START);

  it("waits at boot: no start yet, only the boot time", () => {
    expect(active().state).toMatchObject({ status: "active", startedAt: null, bootedAt: START.toISOString() });
  });

  it("starts at the entry and keeps everything else", () => {
    const entered = startClock(active(), later(7 * 60_000));
    expect(entered.state).toEqual({ ...active().state, startedAt: later(7 * 60_000).toISOString() });
    expect(isUnattended(entered, later(ENTER_WINDOW_MS * 2), SAMPLE)).toBe(false);
  });

  it("gives up a workspace nobody entered within the window, and only then", () => {
    expect(isUnattended(active(), later(ENTER_WINDOW_MS - 1), SAMPLE)).toBe(false);
    expect(isUnattended(active(), later(ENTER_WINDOW_MS), SAMPLE)).toBe(true);
    const released = abandonUnattended(active());
    expect(released.state).toEqual({ status: "invited", lastError: UNATTENDED_MESSAGE });
    expect(viewOf(released, later(ENTER_WINDOW_MS))).toBe("start");
  });
});
