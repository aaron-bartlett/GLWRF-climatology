import { describe, expect, it } from "vitest";
import type { Catalog } from "../data/catalog";
import type { Selection } from "../state/urlState";
import { figureSpec } from "./figure";

const catalog = {
  bounds: { west: -90, south: 40, east: -80, north: 48 },
  couplings: { uncoupled: { label: "Uncoupled", info: "" }, offline: { label: "Offline Coupled", info: "" } },
  scenarios: {
    historical: { label: "Historical", years: "2005–2014", stores: {} },
    ssp585_late: { label: "SSP5-8.5 late-century", years: "2085–2094", stores: {} },
  },
  months: ["January", "February", "March", "April", "May", "June", "July"],
  variables: {
    mean_T2: { label: "Mean temperature (2 m)", units: "°C", colormap: ["#000000", "#ffffff"], range: [0, 10], month: true, diff_colormap: "RdBu_r", diff_range: [-4, 4] },
    basin: { label: "Basin", units: "", colormap: ["#000000", "#ffffff"], range: [1, 2], month: false, categories: ["A", "B"], centers: [[0, 0], [0, 0]] },
  },
} as unknown as Catalog;

const sel: Selection = { mode: "single", var: "mean_T2", m: 6, local: false, custom: null, cpl: "uncoupled", scn: "historical", cpl2: "offline", scn2: "historical" };
const slice = (values: number[]) => ({ values: Float32Array.from(values), width: 2, height: 2 });
const sources = [slice([1, 2, 3, 4]), slice([2, 2, 5, 2])];

describe("figureSpec", () => {
  it("single: one panel, scenario subtitle with the month", () => {
    const f = figureSpec(catalog, sel, sources.slice(0, 1), true);
    expect(f.title).toBe("Mean temperature (2 m) (°C)");
    expect(f.subtitle).toBe("July · Uncoupled · Historical, 2005–2014");
    expect(f.panels).toHaveLength(1);
    expect(f.panels[0].range).toEqual([0, 10]);
    expect(f.filename).toBe("glwrf_mean_T2_jul_uncoupled-historical.png");
  });

  it("compare modes: A, B and Difference (B − A) with the diff colormap and range", () => {
    for (const mode of ["split", "diff"] as const) {
      const f = figureSpec(catalog, { ...sel, mode }, sources, false);
      expect(f.subtitle).toBe("July");
      expect(f.panels.map((p) => p.title)).toEqual([
        "Uncoupled · Historical, 2005–2014", "Offline Coupled · Historical, 2005–2014", "Difference (B − A)",
      ]);
      expect(Array.from(f.panels[2].values)).toEqual([1, 0, 2, -2]);
      expect(f.panels[2]).toMatchObject({ colormap: "RdBu_r", range: [-4, 4] });
      expect(f.filename).toBe("glwrf_mean_T2_jul_uncoupled-historical_vs_offline-historical.png");
    }
  });

  it("local: A and B share a pooled range, the difference gets a symmetric one", () => {
    const f = figureSpec(catalog, { ...sel, mode: "split", local: true }, sources, false);
    expect(f.panels[0].range).toEqual(f.panels[1].range);
    expect(f.panels[2].range[0]).toBe(-f.panels[2].range[1]);
  });

  it("custom: the A/B range in side by side, the difference range in the Diffs Viewer", () => {
    const split = figureSpec(catalog, { ...sel, mode: "split", custom: [1, 2] }, sources, false);
    expect(split.panels.map((p) => p.range)).toEqual([[1, 2], [1, 2], [-4, 4]]);
    const diff = figureSpec(catalog, { ...sel, mode: "diff", custom: [-1, 3] }, sources, false);
    expect(diff.panels[0].range).toEqual([0, 10]);
    expect(diff.panels[2].range).toEqual([-1, 3]);
  });

  it("categorical: no units in the title, and no difference panel", () => {
    const f = figureSpec(catalog, { ...sel, mode: "split", var: "basin", local: true }, sources, false);
    expect(f.title).toBe("Basin");
    expect(f.subtitle).toBeUndefined();
    expect(f.panels).toHaveLength(2);
    expect(f.panels[0].range).toEqual(catalog.variables.basin.range);
  });
});
