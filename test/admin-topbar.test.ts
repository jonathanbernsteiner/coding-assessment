/** The topbar's Save for a form, the phone's menu button in the topbar, and when the sidebar steps down to its rail beside a side panel. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PageTop } from "../components/admin/page-top.tsx";
import { ShellDrawerContext } from "../components/admin/shell/nav-trigger.tsx";
import { isNarrow, isSqueezed } from "../components/admin/shell/shell-room.ts";
import { sidebarNarrowCookie } from "../lib/admin/sidebar.ts";
import { TopbarSave, TopbarSaveProvider } from "../components/admin/topbar-save.tsx";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

const noYield = () => undefined;

describe("the sidebar beside a side panel", () => {
  it("steps down to its rail when the full sidebar and the panel would leave the page under 640 px", () => {
    // 1024 - 224 - 300 = 500: too little. 1400 - 224 - 300 = 876: room enough.
    expect(isSqueezed(1024, { width: 300, onYield: noYield })).toBe(true);
    expect(isSqueezed(1400, { width: 300, onYield: noYield })).toBe(false);
    // A 900 px panel counts as half the window at most: 1600 - 224 - 800 = 576.
    expect(isSqueezed(1600, { width: 900, onYield: noYield })).toBe(true);
    expect(isSqueezed(1920, { width: 900, onYield: noYield })).toBe(false);
  });

  it("leaves the sidebar alone with no panel, a closed one, or on a phone where it is a drawer", () => {
    expect(isSqueezed(1024, null)).toBe(false);
    expect(isSqueezed(1024, { width: 0, onYield: noYield })).toBe(false);
    expect(isSqueezed(700, { width: 300, onYield: noYield })).toBe(false);
  });
});

describe("the sidebar below 1024 px", () => {
  it("is the rail from 768 to 1023 px, the drawer under that, the reader's choice from 1024 up", () => {
    expect([767, 768, 1023, 1024].map(isNarrow)).toEqual([false, true, true, false]);
  });

  it("keeps an expand there in its own cookie, apart from the wide choice", () => {
    expect(sidebarNarrowCookie(true)).toBe("admin_sidebar_narrow=open; Path=/r; Max-Age=31536000; SameSite=Lax");
    expect(sidebarNarrowCookie(false)).toMatch(/^admin_sidebar_narrow=rail; Path=\/r;/);
  });
});

describe("the topbar", () => {
  it("draws a form's Save as its primary, off until the form says otherwise, submitting the form by its id", () => {
    const initial = { formId: "role-details", label: "Save", isBusy: false, isDisabled: true, note: null };
    const html = renderToStaticMarkup(h(TopbarSaveProvider, { initial, children: h(TopbarSave) }));
    expect(html).toMatch(/^<button form="role-details" type="submit" disabled=""[^>]*class="ui-button ui-button--primary ui-button--sm">Save<\/button>$/);
  });

  it("starts with the phone's menu button inside the shell, and has none outside it", () => {
    const top = h(PageTop, { current: "Dashboard" });
    expect(renderToStaticMarkup(top)).not.toContain("Open menu");
    const html = renderToStaticMarkup(h(ShellDrawerContext, { value: { isOpen: false, open: noYield } }, top));
    expect(html).toMatch(/^<header class="dx-topbar"><span class="admin-nav-trigger"><button type="button" class="admin-icon-button" aria-label="Open menu" aria-expanded="false">/);
  });
});
