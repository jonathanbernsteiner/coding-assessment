/** The record page's browser IDE: the service, the record page's waiting, and the edits to OpenVSCode. */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Invite } from "../lib/invite/schema.ts";
import { bootWorkspace, submitAssessment, WalkthroughClosedError } from "../lib/services/index.ts";
import { closeWalkthroughIde, type IdeGateway, ideKey, openWalkthroughIde } from "../lib/services/walkthrough-ide.ts";
import { IdeRefusedError, requestIde } from "../lib/walkthrough/client/ide-api.ts";
import { IDE_MAX_ERRORS, IDE_MAX_WAIT_MS, IDE_POLL_MS, waitForIde } from "../lib/walkthrough/client/ide-wait.ts";
import type { IdeState } from "../lib/walkthrough/ide.ts";
import { WorkspaceGoneError } from "../lib/workspace-gateway.ts";
import { withDefaultSettings } from "../workspace/vscode-defaults.ts";
import { applyPatch, idePatches, idePatchScript } from "../workspace/walkthrough-ide-patch.ts";
import { SAMPLE } from "./challenge.ts";
import type { IdeLookup } from "../workspace/walkthrough-ide.ts";
import { createTestContext, TARBALL, type TestContext } from "./helpers.ts";
import { submittedInvite as walkthroughDone } from "./transcription-helpers.ts";

const IDE_URL = "https://sb-ide.example.test/?tkn=secret&folder=%2Fvercel%2Fsandbox%2Flibrary-loans";

let ctx: TestContext;
afterEach(() => ctx?.cleanup());

/** Answers find() from `lookups` in turn (then the last one again); records starts and stops. */
function fakeIdes(lookups: readonly IdeLookup[], startFailure?: Error) {
  const started: { key: string; tarball: Buffer }[] = [];
  const stopped: string[] = [];
  let finds = 0;
  const gateway: IdeGateway = {
    async find() {
      const lookup = lookups[Math.min(finds, lookups.length - 1)] ?? { kind: "none" };
      finds += 1;
      return lookup;
    },
    async start(key, tarball) {
      if (startFailure !== undefined) throw startFailure;
      started.push({ key, tarball });
      return { url: IDE_URL };
    },
    async stop(key) {
      stopped.push(key);
    },
  };
  return { gateway, started, stopped };
}

async function submittedInvite(): Promise<Invite> {
  const invite = await ctx.newInvite();
  await bootWorkspace(ctx.deps, invite.token);
  return submitAssessment(ctx.deps, invite.token, "candidate");
}

describe("the walkthrough IDE service", () => {
  it("tags the IDE with a hash of the token, never the token", () => {
    const token = "a".repeat(64);
    expect(ideKey(token)).toMatch(/^[0-9a-f]{32}$/);
    expect(ideKey(token)).toBe(ideKey(token));
    expect(ideKey("b".repeat(64))).not.toBe(ideKey(token));
    expect(ideKey(token)).not.toContain("aaaaaaaa");
  });

  it("starts the IDE from the stored repo tarball once the assessment is submitted", async () => {
    ctx = await createTestContext();
    const { token } = await submittedInvite();
    const ides = fakeIdes([{ kind: "none" }]);
    expect(await openWalkthroughIde(ctx.deps, ides.gateway, token)).toEqual({ status: "ready", url: IDE_URL });
    expect(ides.started).toEqual([{ key: ideKey(token), tarball: TARBALL }]);
  });

  it("reuses a running IDE and reports one that is still starting, without starting another", async () => {
    ctx = await createTestContext();
    const { token } = await submittedInvite();
    const ides = fakeIdes([{ kind: "starting" }, { kind: "ready", url: IDE_URL }]);
    expect(await openWalkthroughIde(ctx.deps, ides.gateway, token)).toEqual({ status: "starting" });
    expect(await openWalkthroughIde(ctx.deps, ides.gateway, token)).toEqual({ status: "ready", url: IDE_URL });
    expect(ides.started).toEqual([]);
  });

  it("is unavailable when nothing was collected at submit, and closed before the submit and after the walkthrough", async () => {
    ctx = await createTestContext({ collectFailures: [new WorkspaceGoneError("gone")] });
    const gone = await submittedInvite();
    const ides = fakeIdes([{ kind: "none" }]);
    expect(await openWalkthroughIde(ctx.deps, ides.gateway, gone.token)).toEqual({ status: "unavailable" });

    const fresh = await ctx.newInvite();
    await expect(openWalkthroughIde(ctx.deps, ides.gateway, fresh.token)).rejects.toBeInstanceOf(WalkthroughClosedError);
    const finished = await walkthroughDone(ctx);
    await expect(openWalkthroughIde(ctx.deps, ides.gateway, finished)).rejects.toThrow(/already submitted/);
    expect(ides.started).toEqual([]);
  });

  it("passes a failed start on, so the page keeps the read-only view", async () => {
    ctx = await createTestContext();
    const { token } = await submittedInvite();
    await expect(openWalkthroughIde(ctx.deps, fakeIdes([{ kind: "none" }], new Error("snapshot gone")).gateway, token)).rejects.toThrow("snapshot gone");
  });

  it("stops the IDE when the walkthrough is over, and only logs when stopping fails", async () => {
    const ides = fakeIdes([]);
    await closeWalkthroughIde(ides.gateway, "c".repeat(64));
    expect(ides.stopped).toEqual([ideKey("c".repeat(64))]);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing: IdeGateway = { ...ides.gateway, stop: () => Promise.reject(new Error("api down")) };
    await expect(closeWalkthroughIde(failing, "c".repeat(64))).resolves.toBeUndefined();
    expect(errorLog).toHaveBeenCalledWith(expect.stringContaining("Stop the walkthrough IDE of invite cccccccc: api down"), expect.stringContaining("Error: api down"));
    errorLog.mockRestore();
  });
});

/** A clock that moves only when the wait sleeps; requests answer in turn from `answers`. */
function scriptedWait(answers: readonly (IdeState | Error)[]) {
  let nowMs = 0;
  let calls = 0;
  const sleeps: number[] = [];
  const request = async (): Promise<IdeState> => {
    const answer = answers[Math.min(calls, answers.length - 1)] ?? new Error("no answer");
    calls += 1;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const sleep = async (ms: number) => {
    sleeps.push(ms);
    nowMs += ms;
  };
  return { options: { request, sleep, now: () => nowMs }, sleeps, calls: () => calls };
}

describe("the record page waiting for its IDE", () => {
  it("opens the IDE as soon as it runs, asking again every few seconds while it starts", async () => {
    const wait = scriptedWait([{ status: "starting" }, { status: "starting" }, { status: "ready", url: IDE_URL }]);
    expect(await waitForIde(wait.options)).toEqual({ status: "ready", url: IDE_URL });
    expect(wait.sleeps).toEqual([IDE_POLL_MS, IDE_POLL_MS]);
  });

  it("keeps the read-only view when there is no repo, the route refuses, errors repeat or it takes too long", async () => {
    expect(await waitForIde(scriptedWait([{ status: "unavailable" }]).options)).toEqual({ status: "read_only", reason: "unavailable" });
    expect(await waitForIde(scriptedWait([new IdeRefusedError("409")]).options)).toEqual({ status: "read_only", reason: "failed" });
    const errors = scriptedWait([new Error("network")]);
    expect(await waitForIde(errors.options)).toEqual({ status: "read_only", reason: "failed" });
    expect(errors.calls()).toBe(IDE_MAX_ERRORS);
    const slow = scriptedWait([{ status: "starting" }]);
    expect(await waitForIde(slow.options)).toEqual({ status: "read_only", reason: "failed" });
    expect(slow.sleeps.reduce((sum, ms) => sum + ms, 0)).toBeLessThanOrEqual(IDE_MAX_WAIT_MS);
  });

  it("recovers from a single failed request", async () => {
    const wait = scriptedWait([new Error("network"), { status: "ready", url: IDE_URL }]);
    expect(await waitForIde(wait.options)).toEqual({ status: "ready", url: IDE_URL });
  });

  it("validates the route's answer and tells a refusal from a retryable failure", async () => {
    const answer = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    expect(await requestIde("t", answer(200, { ok: true, ide: { status: "ready", url: IDE_URL } }))).toEqual({ status: "ready", url: IDE_URL });
    await expect(requestIde("t", answer(409, { ok: false, error: "closed" }))).rejects.toBeInstanceOf(IdeRefusedError);
    await expect(requestIde("t", answer(500, { ok: false, error: "x" }))).rejects.not.toBeInstanceOf(IdeRefusedError);
    await expect(requestIde("t", answer(200, { ok: true, ide: { status: "ready", url: "javascript:alert(1)" } }))).rejects.toThrow(/unexpected/);
  });
});

/** The two spots of OpenVSCode 1.109.5 the IDE edits, cut down to what the anchors see. */
const SERVER_SNIPPET =
  'O["Set-Cookie"]=Ry.serialize(Ah,o,{sameSite:"lax",maxAge:3600*24*7});const A=1;' +
  'return this.b.type!==0&&(Qe["Set-Cookie"]=Ry.serialize(Ah,this.b.value,{sameSite:"lax",maxAge:3600*24*7}))';
const WORKBENCH_SNIPPET = 'if(!s||!e)throw new Error("Missing web configuration element");const t=JSON.parse(e),i=1;';
const IDE_PATCHES = idePatches(SAMPLE);
const IDE_PATCH_SCRIPT = idePatchScript(SAMPLE);
const [cookiePatch, layoutPatch] = IDE_PATCHES;

describe("the IDE's edits to OpenVSCode", () => {
  it("makes the token cookie work inside the record page's iframe (SameSite=None, Secure, Partitioned)", () => {
    if (cookiePatch === undefined) throw new Error("cookie patch missing");
    const patched = applyPatch(SERVER_SNIPPET, cookiePatch);
    expect(patched.match(/sameSite:"none",secure:!0,partitioned:!0,maxAge:3600\*24\*7/g)).toHaveLength(2);
    expect(patched).not.toContain('"lax"');
  });

  it("opens the explorer and a terminal, and leaves README.md to the image's README start, which opens it rendered", () => {
    if (layoutPatch === undefined) throw new Error("layout patch missing");
    const patched = applyPatch(withDefaultSettings(WORKBENCH_SNIPPET), layoutPatch);
    // No editor from the layout: it would open README.md as source before the Markdown preview exists.
    expect(patched).toContain('defaultLayout:{views:[{id:"workbench.explorer.fileView"},{id:"terminal"}]}');
    expect(patched).not.toContain("editors:");
    const options = patched.slice(patched.indexOf("const t=") + "const t=".length, patched.indexOf(",i=1"));
    const parsed = new Function("e", "window", `return ${options}`)('{"a":1}', { location: { host: "h" } }) as { configurationDefaults: Record<string, unknown> };
    expect(parsed.configurationDefaults).toMatchObject({
      // The image's README start stays: VS Code opens the root README.md as "[Preview] README.md".
      "workbench.startupEditor": "readme",
      "security.workspace.trust.enabled": false,
      "chat.disableAIFeatures": true,
      // The tree is the repo only: no virtualenv, no caches.
      "files.exclude": expect.objectContaining({ "**/.venv": true, "**/__pycache__": true, "**/.git": true }),
    });
    expect(parsed.configurationDefaults).not.toHaveProperty("workbench.editorAssociations");
  });

  it("opens another challenge's first file from the layout, in that challenge's repo folder", () => {
    const other = idePatches({ id: "data-pipeline", readme: "docs/TASK.md" })[1];
    if (other === undefined) throw new Error("layout patch missing");
    expect(applyPatch(withDefaultSettings(WORKBENCH_SNIPPET), other)).toContain(
      'defaultLayout:{editors:[{uri:{scheme:"vscode-remote",authority:window.location.host,path:"/vercel/sandbox/data-pipeline/docs/TASK.md"},openOnlyIfExists:true}],views:',
    );
  });

  it("refuses to touch a file where the code moved (a new OpenVSCode version)", () => {
    if (cookiePatch === undefined || layoutPatch === undefined) throw new Error("patches missing");
    expect(() => applyPatch(SERVER_SNIPPET.replace("lax", "strict"), cookiePatch)).toThrow(/expected 2 match\(es\).*found 1/);
    expect(() => applyPatch(WORKBENCH_SNIPPET, layoutPatch)).toThrow(/found 0/);
  });

  it("hands the sandbox exactly these patches, quoted for the shell", () => {
    const quoted = /node \S+ '(.*)'$/m.exec(IDE_PATCH_SCRIPT)?.[1] ?? "";
    expect(JSON.parse(quoted.replaceAll("'\\''", "'"))).toEqual(IDE_PATCHES);
    expect(IDE_PATCH_SCRIPT).toContain("process.exit(1)");
  });
});
