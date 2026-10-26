/** The Submissions Filter's fields as data: ticking, the single choice date range, the chips' labels and the search hits. */
import { describe, expect, it } from "vitest";
import { chooseValue, chosenLabelsOf, clearedSelection, type FilterGroup, isChosen, isRadioGroup, searchGroups } from "../components/submissions/filter-model.ts";

const STATUS: FilterGroup = { id: "status", label: "Status", icon: null, options: [{ value: "review_pending", label: "Review pending" }, { value: "reviewed", label: "Reviewed" }] };
const DATE: FilterGroup = { id: "date", label: "Date range", icon: null, options: [{ value: "any", label: "Any time" }, { value: "7d", label: "Last 7 days" }], single: { defaultValue: "any" } };
const NUDGE: FilterGroup = { id: "flag", label: "Needs a nudge", icon: null, options: [{ value: "deadline_24h", label: "Deadline < 24h" }, { value: "stale_5d", label: "Stale > 5d" }], single: { defaultValue: "any" } };

describe("Filter fields", () => {
  it("ticks and unticks values, and keeps one choice in a single choice field, the default meaning none", () => {
    const ticked = chooseValue(STATUS, {}, "reviewed");
    expect(ticked).toEqual({ status: ["reviewed"] });
    expect(chooseValue(STATUS, ticked, "reviewed")).toEqual({ status: [] });
    const week = chooseValue(DATE, ticked, "7d");
    expect(week).toEqual({ status: ["reviewed"], date: ["7d"] });
    expect(chooseValue(DATE, week, "any")).toEqual({ status: ["reviewed"], date: [] });
    expect([isChosen(DATE, {}, "any"), isChosen(DATE, week, "7d"), isChosen(STATUS, week, "review_pending")]).toEqual([true, true, false]);
  });

  it("draws round marks where the default is a choice, tick boxes where it is not, one at a time and unticked by a second click (Needs a nudge)", () => {
    expect([isRadioGroup(DATE), isRadioGroup(NUDGE), isRadioGroup(STATUS)]).toEqual([true, false, false]);
    const stale = chooseValue(NUDGE, {}, "stale_5d");
    expect(chooseValue(NUDGE, stale, "deadline_24h")).toEqual({ flag: ["deadline_24h"] });
    expect(chooseValue(NUDGE, stale, "stale_5d")).toEqual({ flag: [] });
  });

  it("names what is chosen for the chips, narrows the sections to values matching by their own or their field's name, and clears every field", () => {
    expect(chosenLabelsOf(STATUS, { status: ["reviewed", "review_pending"] })).toEqual(["Review pending", "Reviewed"]);
    expect(chosenLabelsOf(DATE, {})).toEqual([]);
    expect(searchGroups([STATUS, DATE], "  REVIEWED ").map((group) => [group.id, group.options.map((option) => option.label)])).toEqual([["status", ["Reviewed"]]]);
    expect(searchGroups([STATUS, DATE], "date").map((group) => group.options.length)).toEqual([2]);
    expect(searchGroups([STATUS, DATE], " ")).toEqual([STATUS, DATE]);
    expect(clearedSelection([STATUS, DATE])).toEqual({ status: [], date: [] });
  });
});
