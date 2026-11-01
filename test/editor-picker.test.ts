/** Step 1 of the workspace page: the editor and OS dropdowns with the labelled commands, and the AI tools tab. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DesktopCommands } from "../components/desktop-commands.tsx";
import { EditorPicker, OpenWorkspace } from "../components/editor-picker.tsx";
import { ToolsTab } from "../components/tools-tab.tsx";
import { CODING_TOOLS, openWorkspacePath } from "../lib/assessment.ts";
import { clientSourceFor, connectCommand, forwardCommand } from "../lib/editor-commands.ts";

const TOKEN = "ab".repeat(32);
const SOURCE = clientSourceFor("https://coding-assessment.example.com");
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
/** The options of the dropdown with this aria-label, and the one selected. */
function dropdown(html: string, label: string) {
  const select = new RegExp(`<select [^>]*aria-label="${label}"[^>]*>(.*?)</select>`).exec(html)?.[1] ?? "";
  const options = [...select.matchAll(/<option value="[^"]+"( selected="")?>([^<]+)<\/option>/g)];
  return { options: options.map((match) => match[2]), selected: options.filter((match) => match[1] !== undefined).map((match) => match[2]) };
}

describe("the editor picker", () => {
  it("offers VS Code (default), Cursor, Browser and SSH, and macOS, Windows, Linux, as dropdowns", () => {
    const html = renderToStaticMarkup(createElement(EditorPicker, { token: TOKEN, openHref: openWorkspacePath(TOKEN), source: SOURCE, hasDesktopAccess: true }));
    expect(dropdown(html, "Editor")).toEqual({ options: ["VS Code", "Cursor", "Browser", "SSH"], selected: ["VS Code"] });
    expect(dropdown(html, "Operating system")).toEqual({ options: ["macOS", "Windows", "Linux"], selected: ["macOS"] });
    expect(html).not.toContain("aria-pressed");
    expect(textOf(html)).toContain(connectCommand(SOURCE, TOKEN, "vscode"));
  });

  it("greys out Open workspace while a submit or reset runs", () => {
    const browser = (isLocked: boolean) => renderToStaticMarkup(createElement(OpenWorkspace, { href: openWorkspacePath(TOKEN), isLocked }));
    // A POST button, never a link: a GET to the open route starts nothing.
    expect(browser(false)).toMatch(new RegExp(`action="${openWorkspacePath(TOKEN)}" method="post" target="_blank"><button type="submit" class="button primary start">Open workspace<svg`));
    expect(browser(true)).toMatch(/<button type="button" class="button primary start" disabled="">Open workspace<svg/);
  });

  it("says when the workspace has no desktop access instead of showing commands", () => {
    const html = renderToStaticMarkup(createElement(EditorPicker, { token: TOKEN, openHref: "/x", source: SOURCE, hasDesktopAccess: false }));
    expect(textOf(html)).toContain("Desktop editors are not available for this workspace.");
    expect(html).not.toContain("npx");
  });

  it("shows one labelled npx line, written for the chosen OS's shell", () => {
    const render = (os: "macos" | "windows" | "linux", editor: "vscode" | "cursor" | "ssh" = "vscode") =>
      textOf(renderToStaticMarkup(createElement(DesktopCommands, { token: TOKEN, editor, os, source: SOURCE })));
    // One line "with no further explanation": no install line, no Node.js note.
    expect(render("macos")).toBe(`Open the workspace with VS Code npx -y ${SOURCE.packageSpec} connect ${TOKEN} --ide vscode`);
    for (const os of ["macos", "windows", "linux"] as const) {
      expect(render(os)).not.toContain("Node.js");
      expect(render(os)).not.toContain("Install");
      expect(render(os)).not.toContain("npm install");
    }
    expect(render("macos", "cursor")).toBe(`Open the workspace with Cursor npx -y ${SOURCE.packageSpec} connect ${TOKEN} --ide cursor`);
    // npx runs from the user's own npm cache: Linux needs no global folder, so no sudo and no ~/.local.
    expect(render("linux", "ssh")).toBe(`Connect to the workspace over SSH npx -y ${SOURCE.packageSpec} connect ${TOKEN} --ide ssh`);
    // PowerShell refuses npm's .ps1 shims under Windows' default script policy; the .cmd one runs in any Windows shell.
    expect(render("windows")).toBe(`Open the workspace with VS Code npx.cmd -y ${SOURCE.packageSpec} connect ${TOKEN} --ide vscode`);
    expect(render("macos")).not.toContain("Nothing on your computer is recorded");
  });

  it("keeps short words whole and lets only the URL and the token break, so a phone shows every command", () => {
    const command = connectCommand(SOURCE, TOKEN, "vscode");
    const html = renderToStaticMarkup(createElement(DesktopCommands, { token: TOKEN, editor: "vscode", os: "macos", source: SOURCE }));
    const code = [...html.matchAll(/<code class="command-text">(.*?)<\/code>/g)].map((match) => match[1] ?? "");
    expect(code).toHaveLength(1);
    const connect = code[0] ?? "";
    const words = [...connect.matchAll(/<span class="(command-word(?: is-long)?)">([^<]*)<\/span>/g)].map((match) => ({ word: match[2], isLong: match[1] === "command-word is-long" }));
    expect(words.map(({ word }) => word)).toEqual(command.split(" "));
    expect(words.filter(({ isLong }) => isLong).map(({ word }) => word)).toEqual([SOURCE.packageSpec, TOKEN]);
    expect(words.find(({ word }) => word === "--ide")?.isLong).toBe(false);
    expect(connect.replace(/<span class="command-word(?: is-long)?">([^<]*)<\/span>/g, "$1")).toBe(command);
    expect(html).not.toContain("command-scroll");
  });
});

describe("the AI tools tab", () => {
  it("shows claude, codex, copilot and aider as chips that copy, then the browser port forwarding note", () => {
    const html = renderToStaticMarkup(createElement(ToolsTab, { tools: CODING_TOOLS, forward: { source: SOURCE, token: TOKEN } }));
    const chips = [...html.matchAll(/<button type="button" class="chip chip-[a-z]+ tool-chip" data-tool="([a-z]+)"[^>]*aria-label="Copy \1"[^>]*><code>\1<\/code>/g)].map((match) => match[1]);
    expect(chips).toEqual(["claude", "codex", "copilot", "aider"]);
    const codes = [...html.matchAll(/<code[^>]*>(.*?)<\/code>/g)].map((match) => textOf(match[1] ?? ""));
    expect(codes).toEqual(["claude", "codex", "copilot", "aider", `npx -y ${SOURCE.packageSpec} forward ${TOKEN} --port 8000`]);
    expect(textOf(html)).toContain("These AI assistants are preinstalled. Start one from a workspace terminal and log in with an account of your own:");
    expect(textOf(html)).toContain("Opening a running app from the browser editor");
  });

  it("writes the forward line for the same shell as the connect line: npx.cmd on Windows, where PowerShell refuses npx.ps1", () => {
    expect(forwardCommand(SOURCE, TOKEN, "windows")).toBe(`npx.cmd -y ${SOURCE.packageSpec} forward ${TOKEN} --port 8000`);
    expect(forwardCommand(SOURCE, TOKEN, "linux")).toBe(`npx -y ${SOURCE.packageSpec} forward ${TOKEN} --port 8000`);
    expect(forwardCommand(SOURCE, TOKEN)).toBe(`npx -y ${SOURCE.packageSpec} forward ${TOKEN} --port 8000`);
    const preview = clientSourceFor("https://coding-assessment-abc-example-team.vercel.app");
    expect(forwardCommand(preview, TOKEN, "windows")).toBe(`npx.cmd -y ${preview.packageSpec} forward ${TOKEN} --port 8000 --server ${preview.server}`);
    expect(forwardCommand(SOURCE, TOKEN, "windows").split(" ")[0]).toBe(connectCommand(SOURCE, TOKEN, "vscode", "windows").split(" ")[0]);
  });

  it("leaves the forward line out when the workspace has no SSH", () => {
    const html = renderToStaticMarkup(createElement(ToolsTab, { tools: CODING_TOOLS, forward: null }));
    expect(html).not.toContain("npx");
    expect(textOf(html)).not.toContain("Opening a running app from the browser editor");
  });
});
