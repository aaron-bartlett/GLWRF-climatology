import { couplingAvailable, type Catalog } from "../data/catalog";
import InfoButton from "./InfoButton";

/** Coupling-method radios, each with an (i) description: a 2×2 grid in the panel, or one row of four over a map. */
export default function CouplingPicker({ catalog, value, onChange, label, variant }: {
  catalog: Catalog;
  value: string;
  onChange: (cpl: string) => void;
  label: string;
  variant: "panel" | "bar";
}) {
  return (
    <div className={`coupling-${variant}`} role="radiogroup" aria-label={label}>
      {Object.entries(catalog.couplings).map(([key, c]) => {
        const available = couplingAvailable(catalog, key);
        return (
          <div key={key} className="coupling-cell">
            <button
              type="button"
              role="radio"
              aria-checked={value === key}
              className={`scenario coupling${available ? "" : " is-unavailable"}`}
              disabled={!available}
              title={available ? (variant === "bar" ? c.label : undefined) : `${c.label}: no data yet`}
              onClick={() => onChange(key)}
            >
              {/* Over a map the row is narrow: the first word ("Offline", "GLSEA", …); the (i) and caption give the full name */}
              <span className="scenario-name">{variant === "bar" ? c.label.split(" ")[0] : c.label}</span>
            </button>
            {/* A sibling, not a child: a button can't hold another button. Works even without data. */}
            <InfoButton label={c.label} text={c.info} placement={variant === "panel" ? "below" : "above"} />
          </div>
        );
      })}
    </div>
  );
}
