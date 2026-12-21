import { describe, expect, it } from "vitest";
import type { Catalog } from "../data/catalog";
import { carryCustom, parseSelection, serializeSelection, type Selection } from "./urlState";

const catalog = {
  couplings: { uncoupled: {}, offline: {}, glsea: {} },
  scenarios: {
    historical: { label: "Historical", years: "", stores: { uncoupled: "u/h", offline: "o/h" } },
    ssp245_mid: { label: "", years: "", stores: { uncoupled: "u/m" } },
    ssp585_late: { label: "", years: "", stores: {} },
  },
  months: Array.from({ length: 12 }, (_, i) => `M${i}`),
  variables: {
    mean_T2: { label: "", units: "", colormap: "", range: [-10, 40], diff_range: [-5, 5], month: true },
    snow_cover_days: { label: "", units: "", colormap: "", range: [0, 1], month: false },
    basin: { label: "", units: "", colormap: [""], range: [1, 1], month: false, categories: [""], centers: [[0, 0]] },
  },
  defaults: { var: "mean_T2", cpl: "uncoupled", scn: "historical", m: 0 },
} as unknown as Catalog;

const base: Selection = {
  mode: "single", var: "mean_T2", m: 0, local: false, custom: null,
  cpl: "uncoupled", scn: "historical", cpl2: "uncoupled", scn2: "ssp245_mid",
};

describe("parseSelection", () => {
  it("reads a valid single selection", () => {
    expect(parseSelection("?var=snow_cover_days&scn=ssp245_mid&m=6", catalog)).toEqual({
      ...base, var: "snow_cover_days", scn: "ssp245_mid", m: 6, scn2: "historical",
    });
  });

  it("falls back to defaults", () => {
    for (const search of ["", "?var=nope&scn=nope", "?scn=ssp585_late", "?m=12", "?m=-1", "?m=1.5", "?m=x", "?cpl=nope"]) {
      expect(parseSelection(search, catalog)).toEqual(base);
    }
  });

  it("reads the compare modes and local colormap", () => {
    expect(parseSelection("?mode=diff&cpl2=offline&scn2=historical&cmap=local", catalog)).toEqual({
      ...base, mode: "diff", local: true, cpl2: "offline", scn2: "historical",
    });
    expect(parseSelection("?mode=split&scn=ssp245_mid&scn2=historical", catalog)).toMatchObject({
      mode: "split", scn: "ssp245_mid", scn2: "historical",
    });
  });

  it("reads a custom colormap range, ignoring an invalid one", () => {
    expect(parseSelection("?cmap=custom&min=-2.5&max=30", catalog).custom).toEqual([-2.5, 30]);
    for (const q of ["?cmap=custom&min=5&max=5", "?cmap=custom&min=6&max=5", "?cmap=custom&min=x&max=5", "?cmap=custom&max=5", "?min=0&max=5"]) {
      expect(parseSelection(q, catalog).custom).toBeNull();
    }
  });

  it("opens side by side for old links with scn2", () => {
    expect(parseSelection("?scn2=ssp245_mid", catalog)).toMatchObject({ mode: "split", scn2: "ssp245_mid" });
  });

  it("switches to historical when the coupling has no data for the scenario", () => {
    expect(parseSelection("?cpl=offline&scn=ssp245_mid", catalog)).toMatchObject({ cpl: "offline", scn: "historical" });
  });

  it("ignores a coupling without any data", () => {
    expect(parseSelection("?cpl=glsea&scn=ssp245_mid", catalog)).toMatchObject({ cpl: "uncoupled", scn: "ssp245_mid" });
  });

  it("keeps B distinct from A", () => {
    expect(parseSelection("?mode=split&scn2=historical", catalog)).toMatchObject({ scn: "historical", scn2: "ssp245_mid" });
  });

  it("has no difference for categorical variables", () => {
    expect(parseSelection("?mode=diff&var=basin", catalog).mode).toBe("single");
  });
});

describe("serializeSelection", () => {
  it("includes m only for monthly variables", () => {
    expect(serializeSelection({ ...base, m: 6 }, catalog)).toBe("?var=mean_T2&scn=historical&m=6");
    expect(serializeSelection({ ...base, var: "snow_cover_days", m: 6 }, catalog)).toBe("?var=snow_cover_days&scn=historical");
  });

  it("writes cpl only when not the default, and B only in the compare modes", () => {
    expect(serializeSelection({ ...base, cpl: "offline" }, catalog)).toBe("?var=mean_T2&cpl=offline&scn=historical&m=0");
    expect(serializeSelection({ ...base, mode: "split" }, catalog)).toBe(
      "?mode=split&var=mean_T2&scn=historical&cpl2=uncoupled&scn2=ssp245_mid&m=0",
    );
  });

  it("writes cmap only when set and not categorical", () => {
    expect(serializeSelection({ ...base, local: true }, catalog)).toBe("?var=mean_T2&scn=historical&m=0&cmap=local");
    expect(serializeSelection({ ...base, var: "basin", local: true }, catalog)).toBe("?var=basin&scn=historical");
    expect(serializeSelection({ ...base, custom: [-2, 30] }, catalog)).toBe("?var=mean_T2&scn=historical&m=0&cmap=custom&min=-2&max=30");
    expect(serializeSelection({ ...base, var: "basin", custom: [1, 2] }, catalog)).toBe("?var=basin&scn=historical");
  });

  it.each<Selection["mode"]>(["single", "split", "diff"])("round-trips %s", (mode) => {
    const sel = { ...base, mode, m: 11, local: true, scn: "ssp245_mid", cpl2: "offline", scn2: "historical" };
    const expected = mode === "single" ? { ...sel, cpl2: "uncoupled", scn2: "historical" } : sel;
    expect(parseSelection(serializeSelection(sel, catalog), catalog)).toEqual(expected);
  });

  it("round-trips a custom range", () => {
    const sel = { ...base, custom: [-0.5, 12.25] as [number, number] };
    expect(parseSelection(serializeSelection(sel, catalog), catalog)).toEqual(sel);
  });
});

describe("carryCustom", () => {
  const custom = { ...base, custom: [3, 4] as [number, number] };
  it("keeps the range across month, scenario and side-by-side changes", () => {
    for (const next of [{ ...custom, m: 5 }, { ...custom, scn: "ssp245_mid" }, { ...custom, mode: "split" as const }]) {
      expect(carryCustom(catalog, custom, next)).toEqual(next);
    }
  });

  it("restarts from the global range for a new variable or the difference", () => {
    expect(carryCustom(catalog, custom, { ...custom, var: "snow_cover_days" }).custom).toEqual([0, 1]);
    expect(carryCustom(catalog, custom, { ...custom, mode: "diff" }).custom).toEqual([-5, 5]);
    expect(carryCustom(catalog, { ...custom, mode: "diff" }, { ...custom, mode: "split" }).custom).toEqual([-10, 40]);
  });

  it("leaves global and local selections alone", () => {
    expect(carryCustom(catalog, base, { ...base, var: "snow_cover_days" })).toEqual({ ...base, var: "snow_cover_days" });
  });
});
