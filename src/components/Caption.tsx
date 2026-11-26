import type { Catalog } from "../data/catalog";
import type { Selection } from "../state/urlState";

/** Figure caption for the current selection; doubles as the error slot. */
export default function Caption({ catalog, sel, error }: { catalog: Catalog; sel: Selection; error: string | null }) {
  const v = catalog.variables[sel.var];
  const scenario = (cpl: string, key: string) =>
    `${catalog.couplings[cpl].label} · ${catalog.scenarios[key].label}, ${catalog.scenarios[key].years}`;
  return (
    <div className="caption" aria-live="polite">
      <h2 className="caption-title">
        {v.label}
        {v.units && <span className="caption-units">({v.units})</span>}
      </h2>
      <p className="caption-detail">
        {v.month && <span className="caption-month">{catalog.months[sel.m]}</span>}
        {sel.mode === "single" ? (
          scenario(sel.cpl, sel.scn)
        ) : (
          <>
            {sel.mode === "diff" && <>Difference (B − A)<br /></>}
            A: {scenario(sel.cpl, sel.scn)}
            <br />
            B: {scenario(sel.cpl2, sel.scn2)}
          </>
        )}
      </p>
      {error ? <p className="caption-error" role="alert">{error}</p> : <p className="caption-dataset">{catalog.dataset}</p>}
    </div>
  );
}
