import { resolve, storeFor, type Catalog } from "../data/catalog";

export type Mode = "single" | "split" | "diff";
const MODES: Mode[] = ["single", "split", "diff"];

export interface Selection {
  mode: Mode; // Single Viewer, Side by Side, or Difference Viewer (B − A)
  var: string;
  m: number; // 0-based month; kept while a month-less variable is shown so it can be restored
  local: boolean; // colormap range from the field(s) on screen instead of the catalog range
  custom: [number, number] | null; // typed colormap range (Custom colormap); takes precedence over `local`
  cpl: string; // A: the single map, or the left map / subtrahend in the compare modes
  scn: string;
  cpl2: string; // B: the right map / minuend; always set, used only in the compare modes
  scn2: string;
}

export type RangeMode = "global" | "local" | "custom";

/** Which colormap range the selection asks for (a custom range wins over local). */
export const rangeMode = (sel: Selection): RangeMode => (sel.custom ? "custom" : sel.local ? "local" : "global");

/** A B that isn't A: keeps (cpl2, scn2) if it differs, else the first other scenario with data under cpl2. */
export function distinctB(catalog: Catalog, sel: Selection): Pick<Selection, "cpl2" | "scn2"> {
  if (sel.cpl2 !== sel.cpl || sel.scn2 !== sel.scn) return { cpl2: sel.cpl2, scn2: sel.scn2 };
  const other = Object.keys(catalog.scenarios).find((k) => k !== sel.scn && storeFor(catalog, sel.cpl2, k));
  return { cpl2: sel.cpl2, scn2: other ?? sel.scn2 };
}

/** Keep a custom range only where it means the same thing: a new variable, or switching into or out of the
 *  difference (other units), restarts it from the newly displayed global range. */
export function carryCustom(catalog: Catalog, prev: Selection, next: Selection): Selection {
  if (!next.custom || (next.var === prev.var && (next.mode === "diff") === (prev.mode === "diff"))) return next;
  const v = catalog.variables[next.var];
  return { ...next, custom: [...(next.mode === "diff" && v.diff_range ? v.diff_range : v.range)] as [number, number] };
}

/** `min`/`max` of a custom range from the URL, if both are numbers and min < max. */
function parseCustom(q: URLSearchParams): [number, number] | null {
  if (q.get("cmap") !== "custom" || !q.get("min") || !q.get("max")) return null;
  const lo = Number(q.get("min"));
  const hi = Number(q.get("max"));
  return Number.isFinite(lo) && Number.isFinite(hi) && lo < hi ? [lo, hi] : null;
}

/** Read ?mode&var&m&cmap&min&max&cpl&scn&cpl2&scn2, falling back to catalog defaults for anything unknown or unavailable. */
export function parseSelection(search: string, catalog: Catalog): Selection {
  const q = new URLSearchParams(search);
  const d = catalog.defaults;
  const v = q.get("var") ?? "";
  const m = Number(q.get("m"));
  const variable = v in catalog.variables ? v : d.var;
  let mode: Mode = MODES.includes(q.get("mode") as Mode) ? (q.get("mode") as Mode) : q.has("scn2") ? "split" : "single";
  if (mode === "diff" && catalog.variables[variable].categories) mode = "single";
  const a = resolve(catalog, q.get("cpl") ?? d.cpl, q.get("scn") ?? "");
  const b = resolve(catalog, q.get("cpl2") ?? a.cpl, q.get("scn2") ?? "");
  const sel: Selection = {
    mode,
    var: variable,
    m: q.has("m") && Number.isInteger(m) && m >= 0 && m < catalog.months.length ? m : d.m,
    local: q.get("cmap") === "local",
    custom: parseCustom(q),
    cpl: a.cpl,
    scn: a.scn,
    cpl2: b.cpl,
    scn2: b.scn,
  };
  return { ...sel, ...distinctB(catalog, sel) };
}

/** Query string for a selection: `m` only for monthly variables, `cpl` only when not the default coupling, and
 *  `mode`/`cpl2`/`scn2` only in the compare modes. */
export function serializeSelection(sel: Selection, catalog: Catalog): string {
  const variable = catalog.variables[sel.var];
  const q = new URLSearchParams();
  if (sel.mode !== "single") q.set("mode", sel.mode);
  q.set("var", sel.var);
  if (sel.cpl !== catalog.defaults.cpl) q.set("cpl", sel.cpl);
  q.set("scn", sel.scn);
  if (sel.mode !== "single") {
    q.set("cpl2", sel.cpl2);
    q.set("scn2", sel.scn2);
  }
  if (variable?.month) q.set("m", String(sel.m));
  if (sel.custom && !variable?.categories) {
    q.set("cmap", "custom");
    q.set("min", String(sel.custom[0]));
    q.set("max", String(sel.custom[1]));
  } else if (sel.local && !variable?.categories) q.set("cmap", "local");
  return `?${q}`;
}
