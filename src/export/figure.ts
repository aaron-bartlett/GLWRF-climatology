// PNG figure of what's on screen, drawn with Canvas 2D in the style of a matplotlib figure: suptitle, one or three
// map panels (data over a grey ground, lat/lon gridlines, optional lake outlines, no basemap) and a colorbar under each.
import type { Feature, MultiPolygon } from "geojson";
import type { Bounds, Catalog } from "../data/catalog";
import type { Slice } from "../data/zarrClient";
import type { Selection } from "../state/urlState";
import { buildLut, colorize, colorizeCategories, interpolator } from "../map/colormap";
import { difference, symmetricRange } from "../map/difference";
import { mercX, mercY } from "../map/projection";
import { localRange } from "../map/range";
import { formatLat, formatLon, niceTicks } from "../map/ticks";
import greatLakes from "../map/greatLakes.json";

export interface PanelSpec {
  title?: string;
  values: Float32Array; // row-major, row 0 = north
  colormap: string | string[];
  range: [number, number];
  units: string;
  categories?: string[];
}

export interface FigureSpec {
  title: string;
  subtitle?: string;
  panels: PanelSpec[];
  width: number; // grid cells
  height: number;
  bounds: Bounds;
  outlines: boolean;
  filename: string;
}

/** Everything the figure shows, from the selection and the loaded A (and B) fields. */
export function figureSpec(catalog: Catalog, sel: Selection, sources: Slice[], outlines: boolean): FigureSpec {
  const v = catalog.variables[sel.var];
  const local = sel.local && !v.categories;
  // A custom range applies to what's on screen: the A/B maps, or in the Diffs Viewer the difference.
  const custom = (!v.categories && sel.custom) || null;
  const month = v.month ? catalog.months[sel.m] : undefined;
  const name = (cpl: string, scn: string) =>
    `${catalog.couplings[cpl].label} · ${catalog.scenarios[scn].label}, ${catalog.scenarios[scn].years}`;
  const panel = (values: Float32Array, range: [number, number], title?: string): PanelSpec => ({
    title, values, range, colormap: v.colormap, units: v.units, categories: v.categories,
  });
  const values = sources.map((s) => s.values);
  const range = (sel.mode !== "diff" && custom) || (local && localRange(values)) || v.range; // A and B share one range, as on screen
  const tag = month ? `_${month.slice(0, 3).toLowerCase()}` : "";
  const base = {
    title: v.units ? `${v.label} (${v.units})` : v.label,
    width: sources[0].width,
    height: sources[0].height,
    bounds: catalog.bounds,
    outlines,
  };
  if (sel.mode === "single") {
    return {
      ...base,
      subtitle: [month, name(sel.cpl, sel.scn)].filter(Boolean).join(" · "),
      panels: [panel(values[0], range)],
      filename: `glwrf_${sel.var}${tag}_${sel.cpl}-${sel.scn}.png`,
    };
  }
  const panels = [panel(values[0], range, name(sel.cpl, sel.scn)), panel(values[1], range, name(sel.cpl2, sel.scn2))];
  if (!v.categories) {
    const d = difference(values[0], values[1]);
    const dRange = (sel.mode === "diff" && custom) || (local && symmetricRange([d])) || v.diff_range!;
    panels.push({ ...panel(d, dRange, "Difference (B − A)"), colormap: v.diff_colormap! });
  }
  return {
    ...base,
    subtitle: month,
    panels,
    filename: `glwrf_${sel.var}${tag}_${sel.cpl}-${sel.scn}_vs_${sel.cpl2}-${sel.scn2}.png`,
  };
}

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SCALE = 2; // pixel density of the PNG
const GROUND = "#e5e5e5"; // no data
const GRID = "#b4b4b4";
const OUTLINE = "#15283f";
const fmt = (v: number) => (v < 0 ? `−${-v}` : `${v}`);

/** Draw the figure and encode it as a PNG. */
export async function renderFigure(spec: FigureSpec): Promise<Blob> {
  const n = spec.panels.length;
  const mapW = n === 1 ? 720 : 500;
  const mapH = Math.round((mapW * spec.height) / spec.width);
  const left = 56; // room for the latitude labels
  const blockW = left + mapW + 28;
  const top = spec.subtitle ? (n === 1 ? 84 : 100) : 76;
  const panelTop = top + (n > 1 ? 10 : 0);
  const cbTop = panelTop + mapH + 40;
  const W = blockW * n + 12;
  const H = cbTop + 74;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  const text = (s: string, x: number, y: number, size: number, align: CanvasTextAlign = "center", weight = 400) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillStyle = "#000";
    ctx.fillText(s, x, y);
  };
  text(spec.title, W / 2, 34, 20);
  if (spec.subtitle) text(spec.subtitle, W / 2, 60, 14);

  spec.panels.forEach((p, i) => {
    const x0 = 6 + i * blockW + left;
    drawMap(ctx, spec, p, x0, panelTop, mapW, mapH);
    if (p.title) text(p.title, x0 + mapW / 2, panelTop - 10, 14);
    if (p.categories) drawLegend(ctx, p, x0 + mapW / 2, cbTop);
    else drawColorbar(ctx, p, x0 + mapW * 0.075, cbTop, mapW * 0.85);
  });

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("PNG encoding failed"))), "image/png"));
}

function drawMap(ctx: CanvasRenderingContext2D, spec: FigureSpec, p: PanelSpec, x: number, y: number, w: number, h: number) {
  const { west, south, east, north } = spec.bounds;
  const px = (lon: number) => x + ((mercX(lon) - mercX(west)) / (mercX(east) - mercX(west))) * w;
  const py = (lat: number) => y + ((mercY(north) - mercY(lat)) / (mercY(north) - mercY(south))) * h;

  ctx.fillStyle = GROUND;
  ctx.fillRect(x, y, w, h);
  // Data: the grid is already regular in Web Mercator, so it maps straight onto the panel.
  const rgba = p.categories ? colorizeCategories(p.values, p.colormap as string[]) : colorize(p.values, buildLut(p.colormap), p.range);
  const img = document.createElement("canvas");
  img.width = spec.width;
  img.height = spec.height;
  img.getContext("2d")!.putImageData(new ImageData(rgba, spec.width, spec.height), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  // Gridlines
  const lons = niceTicks(west, east, 6).filter((v) => v > west && v < east);
  const lats = niceTicks(south, north, 4).filter((v) => v > south && v < north);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (const lon of lons) ctx.moveTo(px(lon), y), ctx.lineTo(px(lon), y + h);
  for (const lat of lats) ctx.moveTo(x, py(lat)), ctx.lineTo(x + w, py(lat));
  ctx.stroke();
  // Lake outlines (the site's option); never basemap labels
  if (spec.outlines) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (const poly of (greatLakes as Feature<MultiPolygon>).geometry.coordinates) {
      for (const ring of poly) ring.forEach(([lon, lat], k) => (k ? ctx.lineTo(px(lon), py(lat)) : ctx.moveTo(px(lon), py(lat))));
    }
    ctx.stroke();
  }
  ctx.restore();

  // Frame and degree labels outside the left and bottom edges
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = "#000";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const lat of lats) ctx.fillText(formatLat(lat), x - 6, py(lat));
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const lon of lons) ctx.fillText(formatLon(lon), px(lon), y + h + 6);
  ctx.textBaseline = "alphabetic";
}

function drawColorbar(ctx: CanvasRenderingContext2D, p: PanelSpec, x: number, y: number, w: number) {
  const [lo, hi] = p.range;
  const color = interpolator(p.colormap);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  for (let i = 0; i <= 32; i++) grad.addColorStop(i / 32, color(i / 32));
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, 14);
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 13);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.beginPath();
  for (const v of niceTicks(lo, hi)) {
    const tx = x + ((v - lo) / (hi - lo)) * w;
    ctx.moveTo(tx, y + 14);
    ctx.lineTo(tx, y + 18);
    ctx.fillText(fmt(v), tx, y + 30);
  }
  ctx.stroke();
  ctx.font = `12px ${FONT}`;
  ctx.fillText(p.units, x + w / 2, y + 48);
}

function drawLegend(ctx: CanvasRenderingContext2D, p: PanelSpec, cx: number, y: number) {
  ctx.font = `12px ${FONT}`;
  const items = p.categories!.map((label, i) => ({ label, color: (p.colormap as string[])[i], w: 18 + ctx.measureText(label).width }));
  const total = items.reduce((s, it) => s + it.w, 0) + 14 * (items.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = "left";
  for (const it of items) {
    ctx.fillStyle = it.color;
    ctx.fillRect(x, y + 2, 12, 12);
    ctx.strokeStyle = "#000";
    ctx.strokeRect(x + 0.5, y + 2.5, 11, 11);
    ctx.fillStyle = "#000";
    ctx.fillText(it.label, x + 18, y + 12);
    x += it.w + 14;
  }
}
