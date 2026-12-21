import { useEffect, useRef, useState } from "react";
import { fetchCatalog, storeFor, type Catalog, type Variable } from "./data/catalog";
import { readSlice, type Slice } from "./data/zarrClient";
import { sliceToImageUrl } from "./map/dataOverlay";
import { localRange } from "./map/range";
import { difference, symmetricRange } from "./map/difference";
import { figureSpec, renderFigure } from "./export/figure";
import MapView, { type Pin } from "./map/MapView";
import MapSync from "./map/MapSync";
import Caption from "./components/Caption";
import { MapProvider } from "react-map-gl/maplibre";
import MapToolbar from "./components/MapToolbar";
import MapNav from "./components/MapNav";
import Controls from "./components/Controls";
import ComparePicker from "./components/ComparePicker";
import Disclaimer from "./components/Disclaimer";
import ModeTabs from "./components/ModeTabs";
import { carryCustom, distinctB, parseSelection, rangeMode, serializeSelection, type Mode, type Selection } from "./state/urlState";
import "./index.css";

interface View {
  key: string; // variable and mode the view was built for
  range: [number, number]; // effective colormap range (catalog, local or custom; local is symmetric for a difference)
  sources: Slice[]; // A (and B) as loaded, for the export
  panes: { url: string; slice: Slice }[]; // left (and right) map; in the Diffs Viewer one pane holding B − A
}

/** What the map and colorbar draw: the variable itself, or its B − A difference (diverging colormap, symmetric range). */
const displayed = (v: Variable, diff: boolean): Variable =>
  diff ? { ...v, colormap: v.diff_colormap!, range: v.diff_range! } : v;

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [sel, setSel] = useState<Selection | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(0.8);
  const [labels, setLabels] = useState(true);
  const [outlines, setOutlines] = useState(true);
  const [probe, setProbe] = useState(false); // pan mode (false) or probe mode (true)
  const [pin, setPin] = useState<Pin | null>(null); // one pinned point, shown on both maps
  const requestId = useRef(0);

  useEffect(() => {
    fetchCatalog().then(
      (c) => {
        setCatalog(c);
        setSel(parseSelection(window.location.search, c));
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  // Keep the URL in step with the selection (normalizes invalid params on load).
  useEffect(() => {
    if (catalog && sel) history.replaceState(null, "", serializeSelection(sel, catalog) + window.location.hash);
  }, [catalog, sel]);

  useEffect(() => {
    if (!catalog || !sel) return;
    const id = ++requestId.current;
    const variable = catalog.variables[sel.var];
    const diff = sel.mode === "diff";
    const display = displayed(variable, diff);
    const stores = [storeFor(catalog, sel.cpl, sel.scn)!];
    if (sel.mode !== "single") stores.push(storeFor(catalog, sel.cpl2, sel.scn2)!);
    setLoading(true);
    setError(null);
    Promise.all(stores.map((s) => readSlice(s, sel.var, variable.month ? sel.m : null)))
      .then(async (sources) => {
        const shown = diff ? [{ ...sources[0], values: difference(sources[0].values, sources[1].values) }] : sources;
        const values = shown.map((s) => s.values);
        // A custom or local range is shared by both maps (a local one pools them), so they share one colorbar.
        const custom = !variable.categories && sel.custom;
        const local = !custom && sel.local && !variable.categories && (diff ? symmetricRange(values) : localRange(values));
        const range = custom || local || display.range;
        const urls = await Promise.all(shown.map((s) => sliceToImageUrl(s, display, range)));
        return { key: `${sel.var}/${sel.mode}`, range, sources, panes: shown.map((slice, i) => ({ slice, url: urls[i] })) };
      })
      .then(
        (next) => {
          if (id !== requestId.current) return next.panes.forEach((p) => URL.revokeObjectURL(p.url)); // a newer selection won
          setView(next);
          setLoading(false);
        },
        (e: Error) => {
          if (id !== requestId.current) return;
          setError(`Couldn't load this field (${e.message}). Try another selection or reload the page.`);
          setLoading(false);
        },
      );
  }, [catalog, sel]);

  useEffect(() => () => view?.panes.forEach((p) => URL.revokeObjectURL(p.url)), [view]);

  if (!catalog || !sel) {
    return (
      <main className="boot">
        <p>{error ? `Couldn't load the dataset catalog (${error}). Reload the page to try again.` : "Loading dataset…"}</p>
      </main>
    );
  }

  const variable = displayed(catalog.variables[sel.var], sel.mode === "diff");
  const split = sel.mode === "split";
  const compare = sel.mode !== "single";
  const panes = split ? ["main", "compare"] as const : ["main"] as const;
  // A new variable or switching into/out of the difference restarts a custom range from the global one.
  const update = (next: Selection) => setSel(carryCustom(catalog, sel, next));
  const picker = (side: "A" | "B") => (
    <ComparePicker
      catalog={catalog}
      side={side}
      cpl={side === "A" ? sel.cpl : sel.cpl2}
      scn={side === "A" ? sel.scn : sel.scn2}
      onChange={({ cpl, scn }) => update(side === "A" ? { ...sel, cpl, scn } : { ...sel, cpl2: cpl, scn2: scn })}
    />
  );
  const setMode = (mode: Mode) => update({ ...sel, mode, ...(mode === "single" ? {} : distinctB(catalog, sel)) });
  const current = view?.key === `${sel.var}/${sel.mode}` ? view : null;
  const custom = !variable.categories && sel.custom;
  const shownRange = custom || (current ? current.range : variable.range); // a typed range shows before the map redraws
  const exportPng = async () => {
    const spec = figureSpec(catalog, sel, current!.sources, outlines);
    const url = URL.createObjectURL(await renderFigure(spec));
    const a = document.createElement("a");
    a.href = url;
    a.download = spec.filename;
    a.click();
    URL.revokeObjectURL(url);
  };
  const toolbar = (
    <MapToolbar
      variable={variable}
      range={shownRange}
      onExport={exportPng}
      exportDisabled={!current || loading || !!error}
      rangeMode={rangeMode(sel)}
      // Custom starts from the range on screen, so choosing it changes nothing until an end is edited.
      onRangeMode={(m) => setSel({ ...sel, local: m === "local", custom: m === "custom" ? sel.custom ?? shownRange : null })}
      onRange={(range) => setSel({ ...sel, local: false, custom: range })}
      opacity={opacity}
      onOpacity={setOpacity}
      labels={labels}
      onLabels={setLabels}
      outlines={outlines}
      onOutlines={setOutlines}
    />
  );

  return (
    <div className={`app${compare ? " is-compare" : ""}`}>
      <aside className="panel">
        <h1 className="nameplate">GL-WRF Climatology Explorer</h1>
        <ModeTabs mode={sel.mode} onChange={setMode} diffDisabled={!!variable.categories} />
        <Caption catalog={catalog} sel={sel} error={error} />
        <Controls catalog={catalog} sel={sel} onChange={update} compare={compare} />
      </aside>
      <MapProvider>
        <main id="map" className={`map${split ? " is-split" : ""}`} aria-label="Map">
          {split && <div className="map-strip">{toolbar}</div>}
          {panes.map((id, i) => {
            return (
              <section key={id} className="map-pane" aria-label={split ? (i ? "Right map" : "Left map") : undefined}>
                <MapView
                  id={id}
                  bounds={catalog.bounds}
                  imageUrl={view?.panes[i]?.url ?? null}
                  slice={view?.panes[i]?.slice ?? null}
                  variable={variable}
                  loading={loading}
                  opacity={opacity}
                  labels={labels}
                  outlines={outlines}
                  probe={probe}
                  pin={pin}
                  onPin={setPin}
                  signed={sel.mode === "diff"}
                />
                <div className="map-top">
                  <MapNav mapId={id} bounds={catalog.bounds} probe={probe} onProbe={setProbe} />
                  {!split && toolbar}
                </div>
                {split && picker(i ? "B" : "A")}
                {sel.mode === "diff" && (
                  <div className="diff-pickers">
                    {picker("A")}
                    {picker("B")}
                  </div>
                )}
              </section>
            );
          })}
          <Disclaimer />
          <MapSync />
        </main>
      </MapProvider>
    </div>
  );
}
