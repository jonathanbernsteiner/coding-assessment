/** The New assessment drop zone named by its words, the settings card's 0.5 px border. */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NewChallengeForm } from "../components/admin/challenges/new-challenge-form.tsx";
import { CHALLENGE_TEXT } from "../components/admin/challenges/texts.ts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

describe("the New assessment drop zone", () => {
  it("is named by its own words, not only by the Starter zip label (WCAG 2.5.3)", () => {
    const html = renderToStaticMarkup(createElement(NewChallengeForm, { roles: ["Software Engineer"], mode: "server" }));
    const labelledBy = /class="new-challenge-drop[^"]*"[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(labelledBy).toBeDefined();
    expect(html).toContain(`<span id="${labelledBy ?? ""}">${CHALLENGE_TEXT.newPage.dropZone}</span>`);
  });
});

describe("the settings rows card", () => {
  it("has the 0.5 px card border", () => {
    const css = readFileSync("components/admin/admin-pages.css", "utf8");
    expect(css).toMatch(/\.dx-settings-card \{[^}]*border: 0\.5px solid var\(--dx-card-border\)/);
  });
});
