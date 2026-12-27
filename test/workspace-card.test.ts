/** The candidate side: layout, dialogs, the closed tab, a late share. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BootingPanel } from "../components/booting-panel.tsx";
import { EditorClosed, EditorWindow } from "../components/editor-window.tsx";
import { RecordingDialog } from "../components/recording-dialog.tsx";
import { WorkspaceStatus } from "../components/workspace-status.tsx";
import { FinishingView } from "../components/walkthrough/finishing-view.tsx";
import { startRun } from "../lib/walkthrough/sequence.ts";
import { IDLE_STATUS } from "../lib/walkthrough/client/send-queue.ts";
import { embedPatchScript } from "../workspace/walkthrough-ide-patch.ts";
import { TIMING } from "./walkthrough-helpers.ts";

// The editor tab refreshes through the app router; rendered here without one.
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("the workspace card", () => {
  it("titles the card with the state and its chip at the right", () => {
    const ready = renderToStaticMarkup(createElement(WorkspaceStatus, { hasWorkspace: true, isResetting: false }));
    expect(ready).toMatch(/^<header class="workspace-status workspace-card-head"><h2>The workspace is up<\/h2><span class="chip chip-green state-chip">/);
    const booting = renderToStaticMarkup(createElement(WorkspaceStatus, { hasWorkspace: false, isResetting: false, isBooting: true }));
    expect(booting).toMatch(/<h2>Starting your workspace…<\/h2><span class="chip chip-amber state-chip">.*Booting…/);
  });

  it("boots in one card: a running bar over one plain line and the seconds, Reset and Submit already there, greyed", () => {
    // A reload 39 s into the boot: the seconds count on from the boot's start; no phase, no estimate, nothing fills.
    const html = renderToStaticMarkup(createElement(BootingPanel, { timeLimitMs: 30 * 60_000, startedAtMs: 1_000_000, serverNowMs: 1_039_000 }));
    expect(html).toContain('<span class="progress-indeterminate" role="progressbar" aria-label="Starting your workspace…"></span>');
    expect(textOf(html)).toContain("Setting up your workspace… 39s");
    expect(textOf(html)).not.toMatch(/usually|Pulling the environment|Starting the editor/);
    expect(html).toMatch(/<div class="card-foot workspace-actions-row"><button type="button" class="button danger-outline" disabled="">Reset workspace<\/button><button type="button" class="button primary" disabled="">Submit assessment<\/button><\/div>/);
    expect(html.match(/<section class="card workspace-card">/g)).toHaveLength(1);
  });
});

describe("What we record while you work", () => {
  it("has a title and subtitle, a box per item, × at the top right and no Close button at the bottom", () => {
    const html = renderToStaticMarkup(createElement(RecordingDialog, { ref: null, retentionMonths: 6 }));
    expect(textOf(html)).toMatch(/^What we record while you work The workspace is a remote container run by Coding Assessment\. Nothing on your own computer is read\. Work /);
    expect(html.match(/<li class="record-box">/g)).toHaveLength(6);
    expect(html).toContain('aria-label="Close"');
    expect(html).not.toContain(">Close</button>");
    // Commands are kept; typing in the editor is not recorded keystroke by keystroke: no contradiction.
    expect(textOf(html)).toContain("Not recorded: what you type in the editor, keystroke by keystroke");
    expect(textOf(html)).not.toMatch(/Not recorded: keystrokes,/);
  });
});

describe("the browser editor's own tab", () => {
  it("shows VS Code across the window while it runs, and three lines once the assessment is submitted", () => {
    const open = renderToStaticMarkup(createElement(EditorWindow, { url: "https://sb-1.vercel.run/?tkn=t&folder=/x" }));
    expect(open).toContain('<iframe src="https://sb-1.vercel.run/?tkn=t&amp;folder=/x" title="Your workspace"');
    expect(open).toContain('referrerPolicy="no-referrer"');
    expect(textOf(renderToStaticMarkup(createElement(EditorClosed)))).toBe("Assessment submitted This workspace was shut down because the assessment is submitted. Nothing else to do in this tab.");
  });

  it("lets the workspace's editor sit in that page: only the token cookie changes, at boot", () => {
    const script = embedPatchScript();
    expect(script).toContain('sameSite:\\"none\\",secure:!0,partitioned:!0');
    expect(script).not.toContain("defaultLayout");
  });
});

describe("a late share lands in question 1's answer phase", () => {
  it("reads in full when the screen was shared in time, the rest of the read when part of it ran, and answers when all of it did", () => {
    expect(startRun(0, 0, TIMING).run.stage).toBe("reading");
    const part = startRun(0, 0, TIMING, TIMING.readMs / 2);
    expect(part.run.stage).toBe("reading");
    expect(part.events).toEqual([{ type: "question_shown", index: 0, atMs: 0 }]);
    const late = startRun(0, 0, TIMING, TIMING.readMs + 5_000);
    expect(late.run.stage).toBe("answering");
    expect(late.events).toEqual([
      { type: "question_shown", index: 0, atMs: 0 },
      { type: "answer_started", index: 0, atMs: 0 },
    ]);
  });
});

describe("Finish recording", () => {
  it("shows the done view at once, with no line while the upload keeps up", () => {
    const html = renderToStaticMarkup(createElement(FinishingView, { uploads: IDLE_STATUS, sends: IDLE_STATUS, onHold: () => {}, children: createElement("p", null, "All done") }));
    expect(textOf(html)).toBe("All done");
  });

  it("says so when a send has to retry", () => {
    const html = renderToStaticMarkup(createElement(FinishingView, { uploads: { ...IDLE_STATUS, isRetrying: true }, sends: IDLE_STATUS, onHold: () => {}, children: createElement("p", null, "done") }));
    expect(html).toContain('class="error finishing-note"');
  });
});
