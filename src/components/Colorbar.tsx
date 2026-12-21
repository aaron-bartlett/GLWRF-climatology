import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cssGradient, interpolator } from "../map/colormap";
import { niceTicks } from "../map/ticks";
import type { Variable } from "../data/catalog";
import type { RangeMode } from "../state/urlState";

interface Props {
  variable: Variable;
  range: [number, number]; // catalog, local or custom range
  mode: RangeMode;
  onRange: (range: [number, number]) => void; // a custom end was edited
}

const fmt = (v: number) => (v < 0 ? `−${-v}` : String(v));

/** A typed number, accepting the typographic minus; null if it isn't one. */
export function parseNumber(text: string): number | null {
  const s = text.trim().replace(/^[−–]/, "-");
  const v = s === "" ? NaN : Number(s);
  return Number.isFinite(v) ? v : null;
}

/** A range end as a text box. It commits when it loses focus (or on Enter); Escape, or a value `accept` refuses,
 *  puts the old value back. */
function EndInput({ value, label, accept }: { value: number; label: string; accept: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null); // the draft while editing
  const cancel = useRef(false);
  const shown = text ?? fmt(value);
  return (
    <input
      className="colorbar-input"
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={shown}
      style={{ width: `${Math.max(shown.length, 1)}ch` }}
      onFocus={(e) => {
        setText(fmt(value));
        e.target.select();
      }}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancel.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        const v = text === null ? null : parseNumber(text);
        if (!cancel.current && v !== null && v !== value) accept(v);
        cancel.current = false;
        setText(null);
      }}
    />
  );
}

/** Calibrated scale: ramp with pointed caps (values beyond the range are drawn in the end colors),
 *  ruled ticks at round values plus both range ends, and the units. With a custom range the two end labels are
 *  text boxes (min must stay below max). Categorical variables get a swatch legend. */
export default function Colorbar({ variable, range, mode, onRange }: Props) {
  if (variable.categories) {
    const colors = variable.colormap as string[];
    return (
      <figure className="legend" aria-label="Legend">
        {variable.categories.map((name, i) => (
          <span key={name} className="legend-item">
            <span className="legend-swatch" style={{ background: colors[i] }} />
            {name}
          </span>
        ))}
      </figure>
    );
  }
  const [lo, hi] = range;
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const color = interpolator(variable.colormap);
  const near = (a: number, b: number) => Math.abs(a - b) < (hi - lo) * 0.08;
  const inner = niceTicks(lo, hi).filter((v) => !near(v, lo) && !near(v, hi));
  const custom = mode === "custom";
  const tick = (key: string | number, v: number, content: ReactNode) => (
    <span key={key} className="colorbar-tick" style={{ left: pos(v) }}>
      {content}
    </span>
  );
  const name = { global: "Color scale", local: "Local color scale", custom: "Custom color scale" }[mode];
  return (
    <figure
      className="colorbar"
      aria-label={`${name} from ${lo} to ${hi} ${variable.units}; values beyond either end use the end colors`}
    >
      <div className="colorbar-bar">
        <span className="colorbar-cap is-low" style={{ "--cap": color(0) } as CSSProperties} title={`≤ ${lo} ${variable.units}`} />
        <div className="colorbar-ramp" style={{ background: cssGradient(variable.colormap) }} />
        <span className="colorbar-cap is-high" style={{ "--cap": color(1) } as CSSProperties} title={`≥ ${hi} ${variable.units}`} />
      </div>
      <div className="colorbar-scale">
        {tick("lo", lo, custom ? <EndInput value={lo} label="Color scale minimum" accept={(x) => x < hi && onRange([x, hi])} /> : fmt(lo))}
        {inner.map((v) => tick(v, v, fmt(v)))}
        {tick("hi", hi, custom ? <EndInput value={hi} label="Color scale maximum" accept={(x) => x > lo && onRange([lo, x])} /> : fmt(hi))}
      </div>
      <figcaption className="colorbar-units">{variable.units}</figcaption>
    </figure>
  );
}
