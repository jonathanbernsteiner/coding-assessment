/**
 * "Open workspace" starts the clock only on a POST: a link scanner, a mail preview or a
 * browser prefetch that GETs /c/<token>/open finds a page with the button and starts nothing.
 */
import { afterEach, describe, expect, it } from "vitest";
import { openWorkspacePage, openWorkspaceSubmit } from "../lib/server/open-workspace.ts";
import { bootWorkspace } from "../lib/services/index.ts";
import { hasStatus, type Invite } from "../lib/invite/schema.ts";
import { createTestContext, type TestContext } from "./helpers.ts";

const ORIGIN = "https://coding-assessment.example.test";
const WORKSPACE_URL = "https://sbx-1.example.test/?tkn=secret";

const startedAt = (invite: Invite | null) => (invite !== null && hasStatus(invite, "active") ? invite.state.startedAt : "not active");
const openUrl = (token: string) => `${ORIGIN}/c/${token}/open`;

describe("Open workspace", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());

  async function bootedInvite(): Promise<string> {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    await bootWorkspace(ctx.deps, invite.token);
    return invite.token;
  }

  it("never starts the clock on a GET: it answers a page whose button posts back", async () => {
    const token = await bootedInvite();
    const response = await openWorkspacePage(ctx.deps, token, new Request(openUrl(token)));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const html = await response.text();
    expect(html).toContain('<form method="post">');
    expect(html).toContain("Open workspace");
    expect(html).not.toContain("tkn=");
    expect(startedAt(await ctx.deps.invites.findByToken(token))).toBeNull();
  });

  it("starts the clock on a POST, then sends the tab to a page that opens the editor", async () => {
    const token = await bootedInvite();
    const posted = await openWorkspaceSubmit(ctx.deps, token, new Request(openUrl(token), { method: "POST", headers: { origin: ORIGIN } }));
    expect(posted.status).toBe(303);
    expect(posted.headers.get("location")).toBe(openUrl(token));
    expect(startedAt(await ctx.deps.invites.findByToken(token))).not.toBeNull();

    const page = await openWorkspacePage(ctx.deps, token, new Request(openUrl(token)));
    const html = await page.text();
    expect(html).toContain(`<meta http-equiv="refresh" content="0;url=${WORKSPACE_URL}">`);
    expect(html).toContain(`href="${WORKSPACE_URL}"`);
  });

  it("lands the assessment page's button on the app's editor page, which shows the editor and later says the assessment is submitted", async () => {
    const token = await bootedInvite();
    const posted = await openWorkspaceSubmit(ctx.deps, token, new Request(`${openUrl(token)}?into=editor`, { method: "POST", headers: { origin: ORIGIN } }));
    expect(posted.status).toBe(303);
    expect(posted.headers.get("location")).toBe(`${ORIGIN}/c/${token}/editor`);
    expect(startedAt(await ctx.deps.invites.findByToken(token))).not.toBeNull();
    // A GET with the same query still starts nothing (a scanner following the form's action).
    const other = await ctx.newInvite();
    await bootWorkspace(ctx.deps, other.token);
    const scanned = await openWorkspacePage(ctx.deps, other.token, new Request(`${openUrl(other.token)}?into=editor`));
    expect(await scanned.text()).toContain('<form method="post">');
    expect(startedAt(await ctx.deps.invites.findByToken(other.token))).toBeNull();
  });

  it("refuses a POST sent from another site's page", async () => {
    const token = await bootedInvite();
    const post = (headers: Record<string, string>) => openWorkspaceSubmit(ctx.deps, token, new Request(openUrl(token), { method: "POST", headers }));
    expect((await post({ origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ origin: "null", "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(startedAt(await ctx.deps.invites.findByToken(token))).toBeNull();
  });

  it("takes our own form's POST, which says Origin null under the app's no-referrer policy", async () => {
    const token = await bootedInvite();
    const posted = await openWorkspaceSubmit(ctx.deps, token, new Request(openUrl(token), { method: "POST", headers: { origin: "null", "sec-fetch-site": "same-origin" } }));
    expect(posted.status).toBe(303);
    expect(startedAt(await ctx.deps.invites.findByToken(token))).not.toBeNull();
  });

  it("sends anything off back to the assessment page", async () => {
    ctx = await createTestContext();
    const invite = await ctx.newInvite();
    const notBooted = await openWorkspacePage(ctx.deps, invite.token, new Request(openUrl(invite.token)));
    expect(notBooted.status).toBe(303);
    expect(notBooted.headers.get("location")).toBe(`${ORIGIN}/c/${invite.token}`);
    const unknown = "f".repeat(64);
    const posted = await openWorkspaceSubmit(ctx.deps, unknown, new Request(openUrl(unknown), { method: "POST" }));
    expect(posted.headers.get("location")).toBe(`${ORIGIN}/c/${unknown}`);
  });
});
