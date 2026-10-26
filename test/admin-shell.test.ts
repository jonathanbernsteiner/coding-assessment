/** The admin shell: which sidebar item a path belongs to, greyed items, the collapsed cookie, and the shell as rendered. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminShell } from "../components/admin/shell/admin-shell.tsx";
import { SidebarNav } from "../components/admin/shell/sidebar-nav.tsx";
import { initialsOf } from "../lib/team/display-name.ts";
import { ADMIN_NAV, BARE_ADMIN_PATHS } from "../lib/admin/nav.ts";
import { activeNavId, isBarePath, sidebarCookie } from "../lib/admin/sidebar.ts";

/** The visible words; the log-out form's replay script (a function action rendered statically) is dropped. */
const textOf = (html: string) => html.replace(/<script[^>]*>[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("admin sidebar", () => {
  it("lists Dashboard, Submissions, Assessments and Roles; Settings lives in the user menu", () => {
    expect(ADMIN_NAV.map((item) => item.label)).toEqual(["Dashboard", "Submissions", "Assessments", "Roles"]);
  });

  it("highlights the section a page belongs to, the most specific path winning", () => {
    const active = (path: string) => activeNavId(ADMIN_NAV, path);
    expect(active("/r")).toBe("submissions");
    expect(active("/r/0123456789abcdef01234567")).toBe("submissions");
    expect(active("/r/settings/team")).toBeNull();
    expect(active("/r/invitesx")).toBe("submissions");
    expect(active("/c/abc")).toBeNull();
  });

  it("shows the login prompt without the sidebar", () => {
    expect([isBarePath(BARE_ADMIN_PATHS, "/r/login"), isBarePath(BARE_ADMIN_PATHS, "/r"), isBarePath(BARE_ADMIN_PATHS, "/r/loginx")]).toEqual([true, false, false]);
  });

  it("links built pages, marks the current one, and greys the ones not built yet", () => {
    const items = [
      { id: "roles", label: "Roles", href: "/r/invites", paths: ["/r/invites"] },
      { id: "challenges", label: "Challenges", href: null, paths: ["/r/challenges"] },
    ] as const;
    const html = renderToStaticMarkup(h(SidebarNav, { label: "Main", items, activeId: "roles" }));
    expect(html).toContain('<a class="admin-nav-item" aria-current="page" title="Roles" href="/r/invites">');
    expect(html).toContain('<span class="admin-nav-item" aria-disabled="true" title="Challenges">');
    expect(html).not.toContain('href="null"');
  });

  it("stores the collapsed choice for every page under /r", () => {
    expect(sidebarCookie(true)).toBe("admin_sidebar=collapsed; Path=/r; Max-Age=31536000; SameSite=Lax");
    expect(sidebarCookie(false)).toMatch(/^admin_sidebar=open; Path=\/r;/);
  });

  it("renders the brand, the nav, the collapse button, the user row and the page", () => {
    const actor = { name: "Ada Lovelace", role: "Owner" };
    const html = renderToStaticMarkup(h(AdminShell, { nav: ADMIN_NAV, barePaths: BARE_ADMIN_PATHS, initialCollapsed: true, actor, children: h("h1", null, "Submissions") }));
    expect(html).toContain('<div class="admin-shell" data-collapsed="true" data-narrow-open="false" data-drawer="closed">');
    expect(textOf(html)).toBe("Coding Assessment Dashboard Submissions Assessments Roles AL Ada Lovelace Owner Coding Assessment Submissions");
    expect(html).toContain('<span class="admin-wordmark">Coding Assessment</span>');
    expect(html).toContain('aria-label="Expand sidebar" aria-pressed="true"');
    expect(html).toContain('aria-haspopup="menu" aria-expanded="false"');
    expect(html).toContain('<main class="admin-main"><div class="admin-content reviewer"><h1>Submissions</h1></div></main>');
  });

  it("shows no user row while nobody is logged in, and no account bar above the page", () => {
    const html = renderToStaticMarkup(h(AdminShell, { nav: ADMIN_NAV, barePaths: BARE_ADMIN_PATHS, initialCollapsed: false, children: h("p", null, "Page") }));
    expect(html).not.toContain("admin-user");
    expect(html).not.toContain("account-bar");
    expect(textOf(html)).toBe("Coding Assessment Dashboard Submissions Assessments Roles Coding Assessment Page");
  });

  it("takes the first letters of the first and last name for the avatar", () => {
    expect([initialsOf("Ada Lovelace"), initialsOf("Ada"), initialsOf("  jean luc  picard "), initialsOf("")]).toEqual(["AL", "A", "JP", ""]);
  });
});
