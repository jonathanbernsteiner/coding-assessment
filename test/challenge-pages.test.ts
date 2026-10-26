/** The Challenges pages and the Settings sub-nav as rendered: card, starter files with the README first, configuration. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChallengeCard } from "../components/admin/challenges/challenge-card.tsx";
import { ConfigurationForm } from "../components/admin/challenges/configuration-form.tsx";
import { StarterFilesView } from "../components/admin/challenges/starter-files-view.tsx";
import { activeSettingsSection, SETTINGS_HOME, SETTINGS_SECTIONS } from "../lib/admin/settings.ts";
import { challengeCards } from "../lib/challenges/catalog.ts";
import { CHALLENGE_SEEDS } from "../lib/challenges/registry.ts";
import { starterFilesOf } from "../lib/challenges/starter-files.ts";
import { SAMPLE } from "./challenge.ts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("challenge pages as rendered", () => {
  it("renders a card linking to the challenge with its chips and invite count", () => {
    const [card] = challengeCards(CHALLENGE_SEEDS, []);
    if (card === undefined) throw new Error("no card");
    const html = renderToStaticMarkup(h(ChallengeCard, { card, onError: () => undefined }));
    expect(html).toContain('href="/r/assessments/library-loans"');
    // The counts carry their words: never a bare "0".
    expect(textOf(html)).toBe("Library Loans Created Dec 1, 2026 Live Engineering Software Engineer 30 min 0 candidates 4 questions");
    expect(html).toContain('aria-label="Actions for Library Loans"');
  });

  it("opens the README first, rendered, and the file a link names otherwise", async () => {
    const files = await starterFilesOf(SAMPLE);
    const first = renderToStaticMarkup(h(StarterFilesView, { challengeId: "library-loans", files, readme: SAMPLE.readme, selected: null }));
    expect(first).toMatch(/aria-current="true"[^>]*>(<svg class="tree-icon"[^]*?<\/svg>)README\.md</);
    expect(first).toMatch(/<summary class="tree-folder"><svg class="tree-icon"[^]*?<\/svg>loans</);
    expect(first).toContain("<h2>Your task</h2>");
    expect(first).toContain('href="/r/assessments/library-loans?file=loans%2Fdesk.py"');
    const picked = renderToStaticMarkup(h(StarterFilesView, { challengeId: "library-loans", files, readme: SAMPLE.readme, selected: "loans/desk.py" }));
    expect(picked).toMatch(/aria-current="true"[^>]*>(<svg class="tree-icon"[^]*?<\/svg>)desk\.py</);
    expect(picked).toContain('aria-label="Contents of loans/desk.py"');
    const unreadable = renderToStaticMarkup(h(StarterFilesView, { challengeId: "library-loans", files: null, readme: SAMPLE.readme, selected: null }));
    expect(textOf(unreadable)).toBe("The starter files could not be read.");
  });

  it("shows the configuration as settings rows: fixed ones as plain text, the rest editable, the questions and the recording total", () => {
    const html = renderToStaticMarkup(h(ConfigurationForm, { challenge: SAMPLE, hasInvites: true }));
    const text = textOf(html);
    // No locked box, no "Timed" or "After invite" control that cannot change.
    // a fixed row is its plain value alone; hints stay only where they say a limit or what changes for candidates.
    expect(text).toMatch(
      /^Take-home Workspace Hosted workspace Browser VS Code VS Code Cursor SSH Desktop editors Off: browser VS Code only\. Applies to invites sent after you save\. On AI tools in the workspace Candidates sign in with their own accounts\. Claude Code Codex GitHub Copilot Aider Time limit Up to 4 h 55 min\. hr min Submission deadline Ends at 11:59 PM PT on the last day\. days after the invite/,
    );
    expect(html).not.toContain("ui-icon--lock");
    expect(html).not.toContain("Fixed in this app.");
    expect(html).toContain('<span class="challenge-config-value">Hosted workspace</span>');
    // the two "Format" rows nobody could change are cut; the first heading names the format.
    expect(text).not.toContain("Format");
    expect(text).toContain("Walkthrough recording Read time s");
    // A textarea that grows with its text: a long question is never cut.
    expect(html).toMatch(/<textarea aria-label="Text of question 1"[^>]*rows="1"[^>]*>Show the hold queue you built\. What happens, step by step, when a copy with two waiting readers comes back\?<\/textarea>/);
    expect(html).toMatch(/aria-label="Answer seconds of question 1" min="30" max="600" step="1"[^>]*value="120"/);
    expect(text).toContain("9:20 of recording across 4 questions.");
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Save<\/button>/);
    expect(html).not.toMatch(/<select(?![^>]*disabled)/);
  });
});

describe("settings sections", () => {
  it("links Individual, Team, Organisation and Emails, and opens on Individual", () => {
    expect(SETTINGS_SECTIONS.map((section) => [section.label, section.href])).toEqual([
      ["Individual", "/r/settings/individual"],
      ["Team", "/r/settings/team"],
      ["Organisation", "/r/settings/organisation"],
      ["Emails", "/r/settings/emails"],
    ]);
    expect(SETTINGS_HOME).toBe("/r/settings/individual");
  });

  it("knows the section of a path and refuses anything else", () => {
    expect(activeSettingsSection("/r/settings/emails")).toBe("emails");
    expect(activeSettingsSection("/r/settings/team/invite")).toBe("team");
    expect(activeSettingsSection("/r/settings")).toBeNull();
    expect(activeSettingsSection("/r/settings/teamwork")).toBeNull();
  });
});
