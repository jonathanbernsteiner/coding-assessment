import { describe, expect, it } from "vitest";
import { chooseValue, chosenLabelsOf, clearedSelection, type FilterGroup, isChosen, searchHits } from "../components/submissions/filter-model.ts";

const STATUS: FilterGroup = { id: "status", label: "Status", icon: null, options: [{ value: "review_pending", label: "Review pending" }, { value: "reviewed", label: "Reviewed" }] };
const DATE: FilterGroup = { id: "date", label: "Date range", icon: null, options: [{ value: "any", label: "Any time" }, { value: "7d", label: "Last 7 days" }], single: { defaultValue: "any" } };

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

  it("names what is chosen for the chips, finds values by their own or their field's name, and clears every field", () => {
    expect(chosenLabelsOf(STATUS, { status: ["reviewed", "review_pending"] })).toEqual(["Review pending", "Reviewed"]);
    expect(chosenLabelsOf(DATE, {})).toEqual([]);
    expect(searchHits([STATUS, DATE], "  REVIEWED ").map((hit) => hit.option.label)).toEqual(["Reviewed"]);
    expect(searchHits([STATUS, DATE], "date").map((hit) => hit.option.label)).toEqual(["Any time", "Last 7 days"]);
    expect(searchHits([STATUS, DATE], " ")).toEqual([]);
    expect(clearedSelection([STATUS, DATE])).toEqual({ status: [], date: [] });
  });
});
