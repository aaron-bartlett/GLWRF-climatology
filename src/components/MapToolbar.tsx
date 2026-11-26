import type { Variable } from "../data/catalog";
import Colorbar from "./Colorbar";
import OptionsMenu from "./OptionsMenu";
import ExportMenu from "./ExportMenu";

interface Props {
  variable: Variable;
  range: [number, number]; // effective colormap range
  local: boolean;
  onLocal: (v: boolean) => void;
  opacity: number; // 0–1
  onOpacity: (v: number) => void;
  labels: boolean;
  onLabels: (v: boolean) => void;
  outlines: boolean;
  onOutlines: (v: boolean) => void;
  onExport: () => Promise<void>;
  exportDisabled: boolean; // nothing loaded (yet) to export
}

/** Floating bar over the map: colorbar, Export, and the options menu (which holds the overlay opacity). */
export default function MapToolbar({ variable, range, local, onLocal, onExport, exportDisabled, ...options }: Props) {
  const categorical = !!variable.categories;
  return (
    <div className="toolbar">
      <Colorbar variable={variable} range={range} local={local && !categorical} />
      <div className="toolbar-group toolbar-menus">
        <ExportMenu onExport={onExport} disabled={exportDisabled} />
        <OptionsMenu {...options} local={local} onLocal={onLocal} localDisabled={categorical} />
      </div>
    </div>
  );
}
