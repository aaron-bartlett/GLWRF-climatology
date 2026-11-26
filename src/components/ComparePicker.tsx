import { resolve, type Catalog } from "../data/catalog";
import CouplingPicker from "./CouplingPicker";
import ScenarioBar from "./ScenarioBar";

/** One side (A or B) of the compare modes, along the bottom of a map: coupling row above the five scenarios. */
export default function ComparePicker({ catalog, side, cpl, scn, onChange }: {
  catalog: Catalog;
  side: "A" | "B";
  cpl: string;
  scn: string;
  onChange: (pick: { cpl: string; scn: string }) => void;
}) {
  return (
    <div className="compare-picker">
      <span className="compare-tag">{side}</span>
      <CouplingPicker
        catalog={catalog}
        variant="bar"
        value={cpl}
        label={`${side} coupling method`}
        onChange={(c) => onChange(resolve(catalog, c, scn))}
      />
      <ScenarioBar catalog={catalog} cpl={cpl} value={scn} label={`${side} scenario`} onChange={(s) => onChange({ cpl, scn: s })} />
    </div>
  );
}
