/** The candidate screens' wording and the record page's file view, rendered to HTML. */
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import NotFound from "../app/not-found.tsx";
import { BootingPanel } from "../components/booting-panel.tsx";
import { AssessmentHeader } from "../components/assessment-header.tsx";
import { CandidateFrame } from "../components/candidate-frame.tsx";
import { InvalidLink } from "../components/invalid-link.tsx";
import { MarkdownView } from "../components/markdown-view.tsx";
import { chosenMicLabel } from "../components/permissions/mic-chevron.tsx";
import { PermissionRow } from "../components/permissions/permission-row.tsx";
import { SmallScreenNote } from "../components/small-screen-note.tsx";
import { StartCard } from "../components/start-card.tsx";
import { StartFlow } from "../components/start-flow.tsx";
import { isResetConfirmed, ResetDialog } from "../components/reset-dialog.tsx";
import { SubmitConfirm } from "../components/submit-confirm.tsx";
import { FileContent } from "../components/walkthrough/file-content.tsx";
import { GetReadyPanel } from "../components/walkthrough/get-ready-panel.tsx";
import { WalkthroughIntro } from "../components/walkthrough/walkthrough-intro.tsx";
import { WorkspaceStatus } from "../components/workspace-status.tsx";
import { OPENVSCODE_INSTALL_SCRIPT } from "../workspace/tools.ts";
import { OPENVSCODE_DEFAULT_SETTINGS, OPTIONS_ANCHOR, withDefaultSettings } from "../workspace/vscode-defaults.ts";

const READ_MS = 20_000;
const EXPLORE_MS = 60_000;
/** Rendered text without tags, entities decoded the way the candidate reads them. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

describe("the wording on the candidate screens", () => {
  it("names only the browser on the consent card when desktop editors are off", () => {
    const html = renderToStaticMarkup(createElement(StartCard, { token: "a".repeat(64), lastError: null, timeLimitMs: 30 * 60_000, retentionMonths: 6, isBrowserOnly: true }));
    expect(textOf(html)).toContain("Coding Assessment runs a remote development container for this assessment. You work in the browser editor.");
    expect(textOf(html)).not.toContain("Cursor");
  });

  it("names the Coding Assessment hosted workspace on the consent card", () => {
    const html = renderToStaticMarkup(createElement(StartCard, { token: "a".repeat(64), lastError: null, timeLimitMs: 30 * 60_000, retentionMonths: 6 }));
    expect(textOf(html)).toContain("Coding Assessment runs a remote development container for this assessment.");
  });

  it("shows a ready workspace as Connected, and nothing connected while it resets or is gone", () => {
    const ready = renderToStaticMarkup(createElement(WorkspaceStatus, { hasWorkspace: true, isResetting: false }));
    expect(textOf(ready)).toBe("The workspace is up Connected");
    expect(ready).toContain('<span class="chip chip-green state-chip"><span class="chip-dot" aria-hidden="true"></span>Connected</span>');
    expect(textOf(renderToStaticMarkup(createElement(WorkspaceStatus, { hasWorkspace: false, isResetting: true })))).toBe("Resetting your workspace…");
    expect(textOf(renderToStaticMarkup(createElement(WorkspaceStatus, { hasWorkspace: false, isResetting: false })))).not.toContain("Connected");
  });

  it("never says Connected above a failed submit or entry: one state at a time", () => {
    const failed = renderToStaticMarkup(createElement(WorkspaceStatus, { hasWorkspace: true, isResetting: false, hasError: true }));
    expect(textOf(failed)).toBe("Your workspace could not be reached Not connected");
    expect(failed).toContain('class="chip chip-amber state-chip"');
    expect(failed).not.toContain("chip-green");
  });

  it("shows the workspace page booting: clock at the full limit, Booting…, one plain line and its seconds", () => {
    const text = textOf(renderToStaticMarkup(createElement(BootingPanel, { timeLimitMs: 30 * 60_000 })));
    expect(text).toContain("Time left 0h 30m 0s");
    expect(text).toContain("Starting your workspace… Booting…");
    expect(text).toContain("Enter the workspace Setting up your workspace… 0s");
    expect(text).toContain("Instructions AI tools");
    expect(text).not.toContain("The workspace is up");
    expect(text).not.toContain("Starting up");
  });

  it("shows the walkthrough intro with the support contact", () => {
    const text = textOf(renderToStaticMarkup(createElement(WalkthroughIntro, { readMs: READ_MS, questionCount: 7, contact: "support@example.org" })));
    expect(text).toBe(
      "The video walkthrough " +
        "Your assessment is only complete with this recording. If something technical stops you from making it, write to support@example.org . " +
        "What to expect: " +
        "Prepare. Use a single monitor. The recording covers your whole screen and runs without a pause. " +
        "Look around. The next page shows your submitted code in a browser editor. " +
        "Answer 7 questions. You have 20 seconds of reading time per question before the answer clock starts. You can go to the next one sooner. " +
        "Finish. The recording is sent in when the last question ends.",
    );
  });

  it("lists what happens next on the record page", () => {
    const timing = { breatherMs: EXPLORE_MS, exploreMs: EXPLORE_MS, readMs: READ_MS, answerMs: [120_000, 60_000, 240_000] };
    const html = renderToStaticMarkup(createElement(GetReadyPanel, { remainingMs: EXPLORE_MS, timing, isWaiting: false, onStartNow: () => {} }));
    const items = [...html.matchAll(/<li>(.*?)<\/li>/g)].map((match) => textOf(match[1] ?? ""));
    expect(textOf(html)).toContain("Before you start:");
    expect(items).toEqual([
      "Recording begins by itself at the end of this countdown.",
      "The editor on this page holds the code you submitted. Use the time to find the files you want to show.",
      "This panel then shows one question at a time.",
      "Per question: 20 seconds of reading, then 1 minute or more of speaking.",
    ]);
  });
});

describe("file content on the record page", () => {
  it("opens Markdown rendered, with a switch to its source", () => {
    const html = renderToStaticMarkup(createElement(FileContent, { file: { path: "README.md", bytes: 40, content: "## Your task (30 mins)\n\nWrite `NOTES.md`." } }));
    expect(html).toContain("<h2>Your task (30 mins)</h2>");
    expect(html).toMatch(/aria-pressed="true"[^>]*>Rendered<\/button>/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Source<\/button>/);
    expect(html).not.toContain("## Your task");
  });

  it("shows other files as source lines without a switch, and says when a file cannot be shown", () => {
    const code = renderToStaticMarkup(createElement(FileContent, { file: { path: "app/main.py", bytes: 18, content: "import os\nprint(1)" } }));
    expect(code).toContain('<span class="code-line">import os');
    expect(code).not.toContain("Rendered");
    const binary = renderToStaticMarkup(createElement(FileContent, { file: { path: "logo.png", bytes: 2048, content: null } }));
    expect(textOf(binary)).toContain("logo.png is not shown here (binary or very large).");
  });

  it("never renders raw HTML or loads images from a candidate's Markdown, and opens links in a new tab", () => {
    const html = renderToStaticMarkup(createElement(MarkdownView, { text: '<script>alert(1)</script>\n\n![x](https://e.example/a.png) [l](https://e.example)' }));
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain('target="_blank"');
  });
});

interface ElementProps {
  readonly children?: ReactNode;
  readonly onClick?: () => void;
  readonly onKeyDown?: (event: { readonly key: string }) => void;
  readonly role?: string;
}

/** Every element in a rendered tree, depth first: enough to reach the confirm's buttons without a DOM. */
function elementsOf(node: ReactNode): readonly ReactElement<ElementProps>[] {
  if (Array.isArray(node)) return node.flatMap((child: ReactNode) => elementsOf(child));
  if (!isValidElement<ElementProps>(node)) return [];
  // A component without hooks (the confirm dialog) renders by calling it.
  if (typeof node.type === "function") return elementsOf((node.type as (props: ElementProps) => ReactNode)(node.props));
  return [node, ...elementsOf(node.props.children)];
}

function confirmWithSpies() {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();
  const elements = elementsOf(SubmitConfirm({ onCancel, onConfirm }));
  const button = (label: string) => elements.find((element) => element.type === "button" && element.props.children === label);
  const dialog = elements.find((element) => element.props.role === "alertdialog");
  return { onCancel, onConfirm, button, dialog };
}

describe("the submit confirm", () => {
  it("asks once more before the submit, with Cancel then OK", () => {
    const html = renderToStaticMarkup(createElement(SubmitConfirm, { onCancel: () => {}, onConfirm: () => {} }));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(textOf(html)).toBe(
      "Submit? We save the current state of your repository and shut the workspace down. You cannot edit anything afterwards. Cancel OK",
    );
  });

  it("submits only on OK; Cancel and Escape close it without submitting", () => {
    const { onCancel, onConfirm, button, dialog } = confirmWithSpies();
    button("Cancel")?.props.onClick?.();
    dialog?.props.onKeyDown?.({ key: "Escape" });
    dialog?.props.onKeyDown?.({ key: "Enter" });
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
    button("OK")?.props.onClick?.();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("asks before Reset workspace in its own dialog, the red button off until the phrase is typed", () => {
    const html = renderToStaticMarkup(createElement(ResetDialog, { onCancel: () => {}, onConfirm: () => {} }));
    expect(html).toContain('role="alertdialog"');
    expect(textOf(html)).toBe(
      "Start over with a clean workspace? You get a fresh copy of the starter project. All files and commits made so far are lost for good, and the clock does not stop. Enter start over to confirm Cancel Reset workspace",
    );
    expect(html).toContain('placeholder="start over"');
    expect(html).toMatch(/<button type="button" class="button danger" disabled=""><svg/);
    expect(html).toContain('aria-label="Close"');
    expect(["start over", "  Start over ", "START OVER"].every(isResetConfirmed)).toBe(true);
    expect(["yes", "yes im sure", ""].some(isResetConfirmed)).toBe(false);
  });
});

describe("the candidate pages", () => {
  it("stops a phone at the start with a card to switch to a computer, instead of the permissions check", () => {
    const html = renderToStaticMarkup(createElement(StartFlow, { token: "a".repeat(64), lastError: null, version: 1, timeLimitMs: 30 * 60_000, retentionMonths: 6 }));
    expect(html).toMatch(/^<section class="card phone-only phone-stop"/);
    expect(textOf(html)).toMatch(/^Switch to a computer You need a computer with Chrome, Edge or Firefox for this assessment\. The assessment records your screen, camera and microphone/);
    expect(html).toMatch(/<div class="computer-only"><section class="card permissions-card"/);
    // The note above the pages that still need a computer is for phones only; the frame no longer carries it on every page.
    expect(renderToStaticMarkup(createElement(SmallScreenNote))).toBe('<p class="small-screen-note phone-only" role="note">You need a computer with Chrome, Edge or Firefox for this assessment.</p>');
    expect(renderToStaticMarkup(createElement(CandidateFrame, null, createElement("p", null, "page")))).not.toContain("small-screen-note");
  });

  it("names the chosen microphone under the label and draws Ready with a check icon, Access required plain", () => {
    const html = renderToStaticMarkup(createElement(PermissionRow, { kind: "microphone", isReady: true, detail: "MacBook Pro Microphone" }));
    expect(textOf(html)).toBe("Microphone MacBook Pro Microphone Ready");
    expect(html).toContain('<span class="permission-detail" title="MacBook Pro Microphone">MacBook Pro Microphone</span>');
    expect(html).toMatch(/<span class="chip chip-green state-chip permission-state"><svg class="icon"[^>]*><path d="M20 6 9 17l-5-5"><\/path><\/svg>Ready<\/span>/);
    const camera = renderToStaticMarkup(createElement(PermissionRow, { kind: "camera", isReady: false }));
    expect(camera).toContain('<span class="chip chip-slate state-chip permission-state">Access required</span>');
    expect(camera).not.toContain("permission-detail");
    expect(chosenMicLabel([{ deviceId: "a", label: "Default" }, { deviceId: "b", label: "USB" }], "b")).toBe("USB");
    expect(chosenMicLabel([{ deviceId: "a", label: "Default" }], "gone")).toBe("Default");
    expect(chosenMicLabel([], null)).toBeNull();
  });

  it("keeps the consent ticked after a failed boot, so Start workspace is one click away", () => {
    const failed = renderToStaticMarkup(createElement(StartCard, { token: "a".repeat(64), lastError: "We couldn't start your workspace. Please try again in a moment.", timeLimitMs: 30 * 60_000, retentionMonths: 6 }));
    expect(failed).toContain('checked=""');
    expect(textOf(failed)).toContain("Start workspace We couldn't start your workspace.");
    const fresh = renderToStaticMarkup(createElement(StartCard, { token: "a".repeat(64), lastError: null, timeLimitMs: 30 * 60_000, retentionMonths: 6 }));
    expect(fresh).not.toContain('checked=""');
    expect(textOf(fresh)).toContain("Please give your consent first.");
  });

  it("labels the back link above the title with its word, not an arrow alone", () => {
    const html = renderToStaticMarkup(createElement(AssessmentHeader, { title: "Library Loans", company: "Coding Assessment", deadlineIso: "2026-11-01T06:59:00.000Z", timeLimitMs: 30 * 60_000, backHref: "/c/x/dashboard" }));
    expect(html).toMatch(/^<div class="assessment-header"><a class="back-link" href="\/c\/x\/dashboard"><svg[^>]*>.*?<\/svg><span>Dashboard<\/span><\/a><h1>Library Loans<\/h1>/);
  });

  it("links the support address under an invalid link, and shows unknown addresses in the app's own card", async () => {
    expect(renderToStaticMarkup(createElement(InvalidLink, { contact: "support@example.org" }))).toContain('Questions? Write to <a href="mailto:support@example.org">support@example.org</a>.');
    const notFoundHtml = renderToStaticMarkup(await NotFound());
    expect(notFoundHtml).toContain('<span class="brand">Coding Assessment</span>');
    expect(textOf(notFoundHtml)).toMatch(/Page not found This page doesn't exist\. Please check the address, or use the link from your invitation email\. Questions\? Write to support@example.org \.$/);
  });
});

describe("browser editor defaults in the workspace image", () => {
  /** The spot in OpenVSCode 1.109.5's workbench.js, as minified there. */
  const WORKBENCH_SNIPPET =
    'const s=document.getElementById("vscode-workbench-web-configuration"),e=s?s.getAttribute("data-settings"):void 0;' +
    'if(!s||!e)throw new Error("Missing web configuration element");const t=JSON.parse(e),i=1;return t;';

  it("hands the workbench VS Code's chat off as a default before its first layout", () => {
    const patched = withDefaultSettings(WORKBENCH_SNIPPET);
    const options: unknown = new Function("document", patched)({ getElementById: () => ({ getAttribute: () => '{"folderUri":"x"}' }) });
    expect(options).toEqual({ folderUri: "x", configurationDefaults: OPENVSCODE_DEFAULT_SETTINGS });
    expect(OPENVSCODE_DEFAULT_SETTINGS).toEqual({
      "chat.disableAIFeatures": true,
      "workbench.secondarySideBar.defaultVisibility": "hidden",
      "workbench.startupEditor": "readme",
    });
  });

  it("fails the install instead of shipping an editor without the defaults when the spot moved", () => {
    expect(() => withDefaultSettings("const t=JSON.parse(e)")).toThrow(/not found/);
    expect(OPENVSCODE_INSTALL_SCRIPT).toContain(JSON.stringify(OPTIONS_ANCHOR.source));
    expect(OPENVSCODE_INSTALL_SCRIPT).toContain("process.exit(1)");
  });

  it("opens the README instead of the welcome tab, and leaves the trust prompt alone", () => {
    expect(OPENVSCODE_INSTALL_SCRIPT).toContain('\\"workbench.startupEditor\\":\\"readme\\"');
    expect(OPENVSCODE_INSTALL_SCRIPT).not.toMatch(/security\.workspace\.trust/);
  });
});
