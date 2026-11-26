import { storeFor, type Catalog } from "../data/catalog";

/** Five flat scenario buttons along the bottom of a map in the side-by-side view. */
export default function ScenarioBar({ catalog, cpl, value, onChange, label }: {
  catalog: Catalog;
  cpl: string; // coupling whose stores decide which scenarios are available
  value: string;
  onChange: (scn: string) => void;
  label: string;
}) {
  return (
    <div className="scenario-bar" role="radiogroup" aria-label={label}>
      {Object.entries(catalog.scenarios).map(([key, s]) => {
        const available = !!storeFor(catalog, cpl, key);
        return (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          className={`scenario${available ? "" : " is-unavailable"}`}
          disabled={!available}
          onClick={() => onChange(key)}
        >
          <span className="scenario-name">{s.ssp_label ?? s.label}</span>
          <span className="scenario-note">{s.period_label ?? s.years}</span>
        </button>
        );
      })}
    </div>
  );
}
