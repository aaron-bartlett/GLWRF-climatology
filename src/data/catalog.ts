// catalog.json: the frontend's single source of selectable options (tech_stack.md §3.2).

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface Scenario {
  label: string;
  years: string;
  ssp?: string;
  ssp_label?: string;
  period?: string;
  period_label?: string;
  stores: Record<string, string>; // coupling key → store path; a missing coupling has no data (shown disabled)
}

export interface Coupling {
  label: string;
  info: string; // one-line description shown by the (i) button
}

export interface Variable {
  label: string;
  group?: string; // section in the variable menu, e.g. "Temperature"
  units: string;
  colormap: string | string[]; // d3 scheme name (optional "_r"), or hex color stops from low to high
  range: [number, number];
  month: boolean;
  categories?: string[]; // categorical: code n (1-based) is categories[n - 1], drawn in colormap[n - 1]
  centers?: [number, number][]; // [lon, lat] map label position per category
  diff_colormap?: string | string[]; // diverging colormap for B − A (absent for categorical variables)
  diff_range?: [number, number]; // symmetric [-R, R] for B − A
}

export interface Catalog {
  version: string;
  dataset: string;
  bounds: Bounds;
  grid: { crs: string; width: number; height: number };
  couplings: Record<string, Coupling>;
  scenarios: Record<string, Scenario>;
  months: string[];
  variables: Record<string, Variable>;
  defaults: { var: string; cpl: string; scn: string; m: number };
}

export const DATA_BASE_URL: string = import.meta.env.VITE_DATA_BASE_URL;

/** Store path for a coupling + scenario, or undefined where there's no data. */
export function storeFor(c: Catalog, cpl: string, scn: string): string | undefined {
  return c.scenarios[scn]?.stores[cpl];
}

/** True if any scenario has data under the coupling. */
export const couplingAvailable = (c: Catalog, cpl: string) =>
  Object.values(c.scenarios).some((s) => s.stores[cpl]);

/** A coupling + scenario that has data: the pair itself, else the coupling's default (historical) scenario, else
 *  its first scenario with data. An unknown or empty coupling falls back to the catalog defaults. */
export function resolve(c: Catalog, cpl: string, scn: string): { cpl: string; scn: string } {
  if (!couplingAvailable(c, cpl)) return cpl === c.defaults.cpl ? { cpl, scn: c.defaults.scn } : resolve(c, c.defaults.cpl, scn);
  if (storeFor(c, cpl, scn)) return { cpl, scn };
  if (storeFor(c, cpl, c.defaults.scn)) return { cpl, scn: c.defaults.scn };
  return { cpl, scn: Object.keys(c.scenarios).find((k) => storeFor(c, cpl, k))! };
}

/** Throws with a readable message if the catalog can't drive the UI. */
export function validateCatalog(c: Catalog): Catalog {
  const fail = (msg: string) => {
    throw new Error(`Invalid catalog.json: ${msg}`);
  };
  for (const k of ["west", "south", "east", "north"] as const) {
    if (typeof c.bounds?.[k] !== "number") fail(`bounds.${k} missing`);
  }
  if (!c.variables || !Object.keys(c.variables).length) fail("no variables");
  if (!c.scenarios || !Object.keys(c.scenarios).length) fail("no scenarios");
  for (const [k, v] of Object.entries(c.variables)) {
    if (!(v.range?.length === 2 && v.range[0] < v.range[1])) fail(`variables.${k}.range`);
    if (v.categories) {
      const n = v.categories.length;
      if (!(Array.isArray(v.colormap) && v.colormap.length === n && v.centers?.length === n)) {
        fail(`variables.${k}: categories, colormap and centers differ in length`);
      }
    } else if (v.diff_range && !(v.diff_range[1] > 0 && v.diff_range[0] === -v.diff_range[1])) {
      fail(`variables.${k}.diff_range must be symmetric`);
    }
  }
  const d = c.defaults;
  if (!c.variables[d?.var]) fail("defaults.var not in variables");
  if (!c.couplings?.[d.cpl]) fail("defaults.cpl not in couplings");
  if (!storeFor(c, d.cpl, d.scn)) fail("defaults.cpl/scn has no store");
  if (!(d.m >= 0 && d.m < c.months.length)) fail("defaults.m out of range");
  return c;
}

export async function fetchCatalog(): Promise<Catalog> {
  const res = await fetch(`${DATA_BASE_URL}/v2/catalog.json`);
  if (!res.ok) throw new Error(`catalog.json: HTTP ${res.status}`);
  return validateCatalog(await res.json());
}
