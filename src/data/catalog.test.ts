import { describe, expect, it } from "vitest";
import { resolve, validateCatalog, type Catalog } from "./catalog";

const valid = (): Catalog => ({
  version: "v2",
  dataset: "GL-WRF",
  bounds: { west: -96, south: 38, east: -71, north: 52 },
  grid: { crs: "EPSG:3857", width: 2, height: 2 },
  couplings: { uncoupled: { label: "Uncoupled", info: "" }, offline: { label: "Offline", info: "" }, glsea: { label: "GLSEA", info: "" } },
  scenarios: {
    historical: { label: "historical", years: "2005–2014", stores: { uncoupled: "v2/uncoupled/historical.zarr", offline: "x" } },
    ssp245_mid: { label: "ssp245 midcentury", ssp: "ssp245", period: "midcentury", years: "2045–2054", stores: { uncoupled: "y" } },
    ssp585_mid: { label: "ssp585 midcentury", ssp: "ssp585", period: "midcentury", years: "2045–2054", stores: {} },
  },
  months: ["Jan", "Feb"],
  variables: {
    mean_T2: { label: "Mean T2", units: "°C", colormap: "RdBu_r", range: [-20, 25], month: true, diff_colormap: "RdBu_r", diff_range: [-5, 5] },
  },
  defaults: { var: "mean_T2", cpl: "uncoupled", scn: "historical", m: 0 },
});

describe("validateCatalog", () => {
  it("accepts a valid catalog", () => {
    expect(validateCatalog(valid())).toBeTruthy();
  });

  it("accepts a categorical variable", () => {
    const c = valid();
    c.variables.basin = {
      label: "Basin", units: "", colormap: ["#000000", "#ffffff"], range: [1, 2], month: false,
      categories: ["A", "B"], centers: [[-90, 45], [-80, 44]],
    };
    expect(validateCatalog(c)).toBeTruthy();
  });

  it.each<[string, (c: Catalog) => void]>([
    ["missing bound", (c) => delete (c.bounds as Partial<Catalog["bounds"]>).north],
    ["inverted range", (c) => (c.variables.mean_T2.range = [5, 1])],
    ["unknown default var", (c) => (c.defaults.var = "nope")],
    ["default scenario without store", (c) => (c.defaults.scn = "ssp585_mid")],
    ["unknown default coupling", (c) => (c.defaults.cpl = "nope")],
    ["asymmetric diff range", (c) => (c.variables.mean_T2.diff_range = [-1, 2])],
    ["default month out of range", (c) => (c.defaults.m = 2)],
    ["categories without matching colors", (c) => (c.variables.mean_T2.categories = ["A", "B"])],
    ["categories without centers", (c) => Object.assign(c.variables.mean_T2, { categories: ["A"], colormap: ["#000000"] })],
  ])("rejects %s", (_, mutate) => {
    const c = valid();
    mutate(c);
    expect(() => validateCatalog(c)).toThrow(/Invalid catalog/);
  });
});

describe("resolve", () => {
  const c = valid();
  it("keeps a pair with data", () => expect(resolve(c, "uncoupled", "ssp245_mid")).toEqual({ cpl: "uncoupled", scn: "ssp245_mid" }));
  it("falls back to historical", () => expect(resolve(c, "offline", "ssp245_mid")).toEqual({ cpl: "offline", scn: "historical" }));
  it("falls back to the first scenario with data", () => {
    const d = valid();
    d.scenarios.historical.stores = { uncoupled: "x" };
    d.scenarios.ssp585_mid.stores = { offline: "z" };
    expect(resolve(d, "offline", "historical")).toEqual({ cpl: "offline", scn: "ssp585_mid" });
  });
  it("ignores couplings without data", () => expect(resolve(c, "glsea", "ssp245_mid")).toEqual({ cpl: "uncoupled", scn: "ssp245_mid" }));
});
