/** What the coding-assessment client takes from the app's answer to connect, the README to open included. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerKey } from "../cli/src/api.ts";

const TOKEN = "0123456789abcdef".repeat(4);
const DIR = "/vercel/sandbox/library-loans";
const ANSWER = {
  user: "ubuntu",
  remoteDir: DIR,
  bridgeUrl: "wss://sbx-1-ssh.example.test/bridge-secret",
  hostKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl",
  endsAt: "2026-10-23T16:30:00.000Z",
};

/** The app answers with `data`; returns what the client made of it. */
async function registered(data: Record<string, unknown>) {
  vi.stubGlobal("fetch", async () => Response.json({ ok: true, data, error: null }));
  return registerKey("https://coding-assessment.example.test", TOKEN, "ssh-ed25519 AAAA");
}

describe("the client's reading of the connect answer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the README the app names inside the folder, to open it with the folder", async () => {
    expect((await registered({ ...ANSWER, readmePath: `${DIR}/README.md` })).readmePath).toBe(`${DIR}/README.md`);
    expect((await registered({ ...ANSWER, readmePath: `${DIR}/docs/TASK.md` })).readmePath).toBe(`${DIR}/docs/TASK.md`);
  });

  it("opens the folder alone when the README is missing or points outside the folder", async () => {
    expect((await registered(ANSWER)).readmePath).toBeNull();
    expect((await registered({ ...ANSWER, readmePath: "/etc/passwd" })).readmePath).toBeNull();
    expect((await registered({ ...ANSWER, readmePath: `${DIR}/../secret.md` })).readmePath).toBeNull();
    expect((await registered({ ...ANSWER, readmePath: 42 })).remoteDir).toBe(DIR);
  });
});
