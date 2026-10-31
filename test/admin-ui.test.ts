/** The shared admin components (components/admin/ui), rendered to HTML, and their pure helpers. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "../components/admin/ui/button.tsx";
import { Card } from "../components/admin/ui/card.tsx";
import { CHIP_STATUSES, chipToneOf, STATUS_CHIPS } from "../components/admin/ui/chip-tones.ts";
import { Chip, StatusChip } from "../components/admin/ui/chip.tsx";
import { Dialog } from "../components/admin/ui/dialog.tsx";
import { EmptyState } from "../components/admin/ui/empty-state.tsx";
import { CountPill } from "../components/admin/ui/count-pill.tsx";
import { EntityChip } from "../components/admin/ui/entity-chip.tsx";
import { Field, Input, Select } from "../components/admin/ui/field.tsx";
import { optionsOfChildren, optionStartingWith, selectedOption } from "../components/admin/ui/select-options.ts";
import { FilterMenu } from "../components/admin/ui/filter-menu.tsx";
import { activeFilterCount, toggleFilter } from "../components/admin/ui/filter-state.ts";
import { Menu } from "../components/admin/ui/menu.tsx";
import { nextFocusIndex } from "../components/admin/ui/menu-focus.ts";
import { EDGE_PX, placeMenu } from "../components/admin/ui/menu-placement.ts";
import { PageHeader } from "../components/admin/ui/page-header.tsx";
import { SearchInput } from "../components/admin/ui/search-input.tsx";
import { Table } from "../components/admin/ui/table.tsx";
import { TableWrap } from "../components/admin/ui/table-wrap.tsx";
import { nextSort, sortRows } from "../components/admin/ui/table-sort.ts";
import { Tabs } from "../components/admin/ui/tabs.tsx";
import { scrollEdgesOf } from "../components/use-scroll-edges.ts";

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const noop = () => {};

describe("Button", () => {
  it("wears its variant and is a plain button unless told otherwise", () => {
    for (const variant of ["primary", "secondary", "subtle", "ghost", "danger"] as const) {
      const html = renderToStaticMarkup(h(Button, { variant }, "Go"));
      expect(html).toBe(`<button type="button" class="ui-button ui-button--${variant}">Go</button>`);
    }
  });

  it("is disabled and busy while its action runs, and square with only an icon", () => {
    expect(renderToStaticMarkup(h(Button, { variant: "primary", isBusy: true, type: "submit" }, "Sending…"))).toContain('type="submit" disabled="" aria-busy="true"');
    expect(renderToStaticMarkup(h(Button, { icon: h("svg"), "aria-label": "More" }))).toContain("ui-button--icon");
  });
});

describe("StatusChip", () => {
  it("labels every status, the state in the dot for each workflow state", () => {
    const chips = CHIP_STATUSES.map((status) => textOf(renderToStaticMarkup(h(StatusChip, { status }))));
    expect(chips).toEqual(["Not started", "In progress", "Review pending", "Reviewed", "Expired"]);
    expect(CHIP_STATUSES.map((status) => STATUS_CHIPS[status].tone)).toEqual(["neutral", "neutral", "caution", "good", "neutral"]);
    expect(renderToStaticMarkup(h(StatusChip, { status: "reviewed", label: "2 Reviewed" }))).toBe('<span class="ui-chip ui-chip--good ui-chip--status">2 Reviewed</span>');
  });

  it("shows every status as a grey status badge", () => {
    expect(renderToStaticMarkup(h(StatusChip, { status: "review_pending" }))).toBe('<span class="ui-chip ui-chip--caution ui-chip--status">Review pending</span>');
  });

  it("renders a count pill in mono and an entity chip with its icon, as a link when it has one", () => {
    expect(renderToStaticMarkup(h(CountPill, { count: 46, title: "46 pending" }))).toBe('<span class="ui-count" title="46 pending">46</span>');
    expect(renderToStaticMarkup(h(EntityChip, { icon: h("svg"), children: "Ada Lovelace" }))).toBe('<span class="ui-entity"><svg></svg><span class="ui-entity-text">Ada Lovelace</span></span>');
    expect(renderToStaticMarkup(h(EntityChip, { href: "/r/abc", children: "225537" }))).toContain('<a class="ui-entity ui-entity--link" href="/r/abc">');
  });

  it("reads the first tone names as base tones and unknown ones as neutral", () => {
    expect([chipToneOf("good"), chipToneOf("caution"), chipToneOf("done")]).toEqual(["good", "caution", "neutral"]);
    expect(["success", "danger", "progress", "submitted", "walkthrough"].map(chipToneOf)).toEqual(["good", "bad", "warning", "info", "accent"]);
    expect(renderToStaticMarkup(h(Chip, { tone: "success", children: "Live" }))).toBe('<span class="ui-chip ui-chip--good">Live</span>');
  });
});

describe("Table", () => {
  const columns = [
    { id: "name", header: "Name", isSortable: true },
    { id: "submitted", header: "Submitted", isSortable: true },
    { id: "status", header: "Status" },
  ];
  const rows = [
    { id: "a", cells: { name: "Bea", submitted: "Oct 2", status: "Submitted" }, sortValues: { name: "Bea", submitted: 2 } },
    { id: "b", cells: { name: "ada", submitted: "—", status: "In progress" }, sortValues: { name: "ada", submitted: null } },
    { id: "c", cells: { name: "Cy", submitted: "Oct 9", status: "Transcribed" }, sortValues: { name: "Cy", submitted: 9 } },
  ];

  it("renders sortable headers with their sort state and rows in the initial order", () => {
    const html = renderToStaticMarkup(h(Table, { label: "Submissions", columns, rows, initialSort: { columnId: "submitted", direction: "descending" } }));
    expect(html).toContain('<th scope="col" aria-sort="none"><button type="button" class="ui-sort">Name');
    expect(html).toContain('<th scope="col" aria-sort="descending">');
    expect(html).toContain('<th scope="col">Status</th>');
    expect([...html.matchAll(/<tr><td>(\w+)<\/td>/g)].map((match) => match[1])).toEqual(["Cy", "Bea", "ada"]);
  });

  it("shows the empty state instead of a table without rows", () => {
    const html = renderToStaticMarkup(h(Table, { label: "Submissions", columns, rows: [], empty: h(EmptyState, { title: "No submissions yet" }) }));
    expect(html).not.toContain("<table");
    expect(textOf(html)).toBe("No submissions yet");
  });

  it("sorts case-insensitively and numerically, empty values last both ways, without touching the input", () => {
    const names = (sorted: readonly (typeof rows)[number][]) => sorted.map((row) => row.id);
    expect(names(sortRows(rows, { columnId: "name", direction: "ascending" }))).toEqual(["b", "a", "c"]);
    expect(names(sortRows(rows, { columnId: "submitted", direction: "ascending" }))).toEqual(["a", "c", "b"]);
    expect(names(sortRows(rows, { columnId: "submitted", direction: "descending" }))).toEqual(["c", "a", "b"]);
    expect(names(rows)).toEqual(["a", "b", "c"]);
    expect(sortRows(rows, null)).toBe(rows);
  });

  it("sorts a new column ascending and flips the same column", () => {
    expect(nextSort(null, "name")).toEqual({ columnId: "name", direction: "ascending" });
    expect(nextSort({ columnId: "name", direction: "ascending" }, "name")).toEqual({ columnId: "name", direction: "descending" });
    expect(nextSort({ columnId: "name", direction: "descending" }, "submitted")).toEqual({ columnId: "submitted", direction: "ascending" });
  });
});

describe("Menu", () => {
  it("starts closed: only the … button, named for screen readers", () => {
    const html = renderToStaticMarkup(h(Menu, { label: "Actions for Ada", items: [{ id: "details", label: "Candidate details" }], onSelect: noop }));
    expect(html).toContain('aria-haspopup="menu" aria-expanded="false" aria-label="Actions for Ada"');
    expect(html).not.toContain("menuitem");
  });

  it("moves the focus with the arrow keys, wrapping, and ignores other keys", () => {
    expect([nextFocusIndex(0, 3, "ArrowDown"), nextFocusIndex(2, 3, "ArrowDown"), nextFocusIndex(0, 3, "ArrowUp"), nextFocusIndex(-1, 3, "ArrowDown")]).toEqual([1, 0, 2, 0]);
    expect([nextFocusIndex(1, 3, "Home"), nextFocusIndex(1, 3, "End"), nextFocusIndex(1, 3, "a"), nextFocusIndex(0, 0, "ArrowDown")]).toEqual([0, 2, null, null]);
  });

  describe("placement", () => {
    const menu = { width: 224, height: 270 };
    const desktop = { width: 1400, height: 800 };
    const phone = { width: 390, height: 844 };

    it("opens 4 px under a row's … at its right edge", () => {
      expect(placeMenu({ top: 100, left: 1340, right: 1368, bottom: 128 }, menu, desktop, "bottom-end")).toEqual({ top: 132, left: 1144 });
    });

    it("stays inside the screen when the right edge would push it past (a phone's row menu in a table that scrolls)", () => {
      const placed = placeMenu({ top: 100, left: 470, right: 498, bottom: 128 }, menu, phone, "bottom-end");
      expect(placed).toEqual({ top: 132, left: phone.width - EDGE_PX - menu.width });
      expect(placeMenu({ top: 100, left: 0, right: 20, bottom: 128 }, menu, phone, "bottom-end").left).toBe(EDGE_PX);
    });

    it("flips above a trigger near the bottom, and clamps when neither side has room", () => {
      expect(placeMenu({ top: 700, left: 340, right: 368, bottom: 728 }, menu, phone, "bottom-end")).toEqual({ top: 700 - 4 - menu.height, left: 144 });
      const tall = { width: 224, height: 900 };
      expect(placeMenu({ top: 400, left: 340, right: 368, bottom: 428 }, tall, phone, "bottom-end").top).toBe(EDGE_PX);
    });

    it("opens the sidebar's user row 8 px above at the left, below when the row sits at the top", () => {
      expect(placeMenu({ top: 740, left: 8, right: 216, bottom: 788 }, menu, desktop, "top-start")).toEqual({ top: 740 - 8 - menu.height, left: 8 });
      expect(placeMenu({ top: 10, left: 8, right: 216, bottom: 58 }, menu, desktop, "top-start")).toEqual({ top: 58 + 8, left: 8 });
    });
  });
});

describe("TableWrap", () => {
  it("puts the table in a scroll box and shows no fade until the browser measures", () => {
    const html = renderToStaticMarkup(h(TableWrap, { className: "submissions-table-wrap", children: h("table", null) }));
    expect(html).toBe('<div class="ui-table-wrap submissions-table-wrap"><div class="ui-scroll"><div class="ui-scroll-box"><table></table></div></div></div>');
  });

  it("knows which edge hides more columns from the box's scroll metrics", () => {
    expect(scrollEdgesOf({ scrollLeft: 0, scrollWidth: 800, clientWidth: 390 })).toEqual({ hasMoreAtStart: false, hasMoreAtEnd: true });
    expect(scrollEdgesOf({ scrollLeft: 200, scrollWidth: 800, clientWidth: 390 })).toEqual({ hasMoreAtStart: true, hasMoreAtEnd: true });
    expect(scrollEdgesOf({ scrollLeft: 409.5, scrollWidth: 800, clientWidth: 390 })).toEqual({ hasMoreAtStart: true, hasMoreAtEnd: false });
    expect(scrollEdgesOf({ scrollLeft: 0, scrollWidth: 390, clientWidth: 390 })).toEqual({ hasMoreAtStart: false, hasMoreAtEnd: false });
  });
});

describe("FilterMenu", () => {
  const groups = [{ id: "status", label: "Status", options: [{ value: "invited", label: "Invited" }, { value: "expired", label: "Expired" }] }];

  it("shows how many values are ticked on the Filter button, nothing when none", () => {
    expect(textOf(renderToStaticMarkup(h(FilterMenu, { groups, selection: { status: [] }, onChange: noop })))).toBe("Filter");
    expect(textOf(renderToStaticMarkup(h(FilterMenu, { groups, selection: { status: ["invited", "expired"] }, onChange: noop })))).toBe("Filter 2");
  });

  it("toggles values without changing the old selection", () => {
    const empty = { status: [] };
    const ticked = toggleFilter(empty, "status", "invited");
    expect(ticked).toEqual({ status: ["invited"] });
    expect(empty).toEqual({ status: [] });
    expect(toggleFilter(ticked, "status", "invited")).toEqual({ status: [] });
    expect(activeFilterCount({ status: ["a", "b"], role: ["c"] })).toBe(3);
  });
});

describe("PageHeader, Tabs, Card, Field, SearchInput, Dialog", () => {
  it("renders breadcrumbs in the topbar, the last one as the page's h1, with the actions at the right", () => {
    const html = renderToStaticMarkup(h(PageHeader, { breadcrumbs: [{ label: "Submissions", href: "/r/submissions" }, { label: "Ada Lovelace", chip: h(EntityChip, { children: "Ada Lovelace" }) }], actions: h(Button, { variant: "primary" }, "Invite") }));
    expect(html).toContain('<header class="ui-topbar"><nav class="ui-breadcrumbs" aria-label="Breadcrumb"><a class="ui-crumb ui-crumb--link" href="/r/submissions">Submissions</a>');
    expect(html).toContain('<h1 class="ui-crumb ui-crumb--current"><span class="ui-entity">');
    expect(textOf(html)).toBe("Submissions Ada Lovelace Invite");
  });

  it("still takes the old title, back link, chips and subtitle: the back link and title become crumbs", () => {
    const html = renderToStaticMarkup(h(PageHeader, { title: "Founding Engineer", subtitle: "Library Loans • 30 min", chips: h(StatusChip, { status: "not_started", label: "Stale > 5d: 2" }), actions: h(Button, { variant: "primary" }, "Invite"), back: { href: "/r", label: "All submissions" } }));
    expect(textOf(html)).toBe("All submissions Founding Engineer Stale > 5d: 2 Invite Library Loans • 30 min");
    expect(html).toContain('<a class="ui-crumb ui-crumb--link" href="/r">All submissions</a>');
    expect(html).toContain('<h1 class="ui-crumb ui-crumb--current">Founding Engineer</h1>');
    expect(html).toContain('<p class="ui-page-lead">Library Loans • 30 min</p>');
  });

  it("marks the active tab as the current page", () => {
    const html = renderToStaticMarkup(h(Tabs, { label: "Review sections", activeId: "code", items: [{ id: "overview", label: "Overview", href: "/r/x" }, { id: "code", label: "Code", href: "/r/x?tab=code", count: 12 }] }));
    expect(html).toContain('<a class="ui-tab" aria-current="page" href="/r/x?tab=code">Code<span class="ui-count ui-tab-count">12</span></a>');
    expect(html).toContain('<a class="ui-tab" href="/r/x">Overview</a>');
  });

  it("gives a card a title row only when it has a title or actions", () => {
    expect(renderToStaticMarkup(h(Card, { children: "Body" }))).toBe('<section class="ui-card"><div class="ui-card-body">Body</div></section>');
    expect(textOf(renderToStaticMarkup(h(Card, { title: "NOTES.md", padding: "none", children: "Body" })))).toBe("NOTES.md Body");
  });

  it("shows a field's error instead of its hint", () => {
    expect(textOf(renderToStaticMarkup(h(Field, { label: "Email", hint: "Their work email", children: h(Input, { name: "email" }) })))).toBe("Email Their work email");
    const wrong = renderToStaticMarkup(h(Field, { label: "Email", hint: "Their work email", error: "Not an email address", children: h(Input, { name: "email" }) }));
    expect(textOf(wrong)).toBe("Email Not an email address");
    expect(wrong).toContain("ui-field--error");
  });

  it("keeps a field's note out of the control's name: the label points at the control, the note describes it", () => {
    const html = renderToStaticMarkup(h(Field, { label: "Extra days", error: "Extra days: 1 to 30.", children: h(Input, { name: "days" }) }));
    const [, controlId] = html.match(/<label class="ui-field-label" for="([^"]+)">Extra days<\/label>/) ?? [];
    const [, noteId] = html.match(/<span id="([^"]+)" class="ui-field-error">/) ?? [];
    expect(controlId).toBeDefined();
    expect(html).toContain(`id="${controlId}" aria-describedby="${noteId}" aria-invalid="true"`);
    expect(html).not.toMatch(/<label[^>]*>[^<]*<input/);
    const own = renderToStaticMarkup(h(Field, { label: "Role", children: h(Input, { id: "role-field", name: "role" }) }));
    expect(own).toContain('<label class="ui-field-label" for="role-field">Role</label>');
    expect(renderToStaticMarkup(h(Field, { label: "Days", children: ["a", "b"] }))).toContain('<label class="ui-field"><span class="ui-field-label">Days</span>ab</label>');
  });

  it("puts a marker such as Required beside the label, outside it, so the control's name stays the label", () => {
    const html = renderToStaticMarkup(h(Field, { label: "Reason", marker: "Required", children: h(Input, { name: "reason", required: true }) }));
    expect(textOf(html)).toBe("Reason Required");
    expect(html).toMatch(/<span class="ui-field-head"><label class="ui-field-label" for="[^"]+">Reason<\/label><span class="ui-field-marker">Required<\/span><\/span>/);
    expect(renderToStaticMarkup(h(Field, { label: "Reason", children: h(Input, { name: "reason" }) }))).not.toContain("ui-field-head");
  });

  it("renders the select as a trigger with the current label and a hidden input, never a native select", () => {
    const children = [h("option", { key: "a", value: "any" }, "Any time"), h("option", { key: "b", value: "7d" }, "Last 7 days")];
    const html = renderToStaticMarkup(h(Select, { name: "date", value: "7d", "aria-label": "Date range", children }));
    expect(html).toContain('<input type="hidden" name="date" value="7d"/>');
    expect(html).toContain('role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-label="Date range"');
    expect(html).toContain('<span class="ui-select-value">Last 7 days</span>');
    expect(html).not.toContain("<select");
  });

  it("reads the options of a select, picks the first enabled one by default and jumps by typed letters", () => {
    const options = optionsOfChildren([h("option", { key: "a", value: "a", disabled: true }, "Alpha"), h("option", { key: "b" }, "Beta"), h("option", { key: "c", value: "c" }, "Gamma")]);
    expect(options).toEqual([{ value: "a", label: "Alpha", isDisabled: true }, { value: "Beta", label: "Beta", isDisabled: false }, { value: "c", label: "Gamma", isDisabled: false }]);
    expect(selectedOption(options, undefined)?.value).toBe("Beta");
    expect(selectedOption(options, "c")?.label).toBe("Gamma");
    expect([optionStartingWith(options, "g", 1), optionStartingWith(options, "a", 1), optionStartingWith(options, "b", 1), optionStartingWith(options, "", 1)]).toEqual([2, null, 1, null]);
  });

  it("names the search box for screen readers and offers a clear X only once something is typed (Coding Assessment)", () => {
    const html = (value: string) => renderToStaticMarkup(h(SearchInput, { label: "Search candidates", placeholder: "Find a candidate", value, onSearch: noop }));
    expect(html("")).toContain('type="search" class="ui-input ui-search-input" aria-label="Search candidates"');
    expect(html("")).not.toContain('aria-label="Clear search"');
    expect(html("ada")).toContain('aria-label="Clear search"');
  });

  it("labels the dialog by its title, describes it by its description and offers an X named Dismiss", () => {
    const html = renderToStaticMarkup(h(Dialog, { title: "Candidate details", description: "Change how this candidate is listed.", onClose: noop, children: "Body" }));
    const labelledBy = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`<h2 id="${labelledBy}">Candidate details</h2>`);
    expect(textOf(html)).toBe("Candidate details Change how this candidate is listed. Body");
    expect(html).toContain('aria-label="Dismiss"');
  });
});
