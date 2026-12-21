import { useRef, useState } from "react";
import { useDismiss } from "./useDismiss";
import type { RangeMode } from "../state/urlState";

interface Props {
  labels: boolean;
  onLabels: (v: boolean) => void;
  outlines: boolean;
  onOutlines: (v: boolean) => void;
  rangeMode: RangeMode;
  onRangeMode: (v: RangeMode) => void;
  rangeDisabled: boolean; // categorical variables have no range to rescale
  opacity: number; // 0–1
  onOpacity: (v: number) => void;
}

const check = (
  <svg className="menu-check" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2 6.5 5 9.5 10 3" />
  </svg>
);

/** "Options" dropdown: map labels and lake outlines (checkboxes), global, local or custom colormap (radios), overlay opacity. */
export default function OptionsMenu({ labels, onLabels, outlines, onOutlines, rangeMode, onRangeMode, rangeDisabled, opacity, onOpacity }: Props) {
  const percent = Math.round(opacity * 100);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useDismiss(open, () => setOpen(false), root, trigger);

  const item = (role: "menuitemcheckbox" | "menuitemradio", label: string, checked: boolean, onClick: () => void, disabled = false) => (
    <button type="button" role={role} className="menu-item" aria-checked={checked} disabled={disabled} onClick={onClick}>
      {checked ? check : <span className="menu-check" />}
      {label}
    </button>
  );
  const pick = (v: RangeMode) => () => {
    onRangeMode(v);
    setOpen(false);
  };

  return (
    <div className="options" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="toggle options-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Options"
        onClick={() => setOpen(!open)}
      >
        <span className="options-text">Options</span>
        <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className="menu" role="menu" aria-label="Options">
          {item("menuitemcheckbox", "Map labels", labels, () => onLabels(!labels))}
          {item("menuitemcheckbox", "Lake outlines", outlines, () => onOutlines(!outlines))}
          <div className="menu-separator" role="separator" />
          {item("menuitemradio", "Global colormap", rangeMode === "global" || rangeDisabled, pick("global"), rangeDisabled)}
          {item("menuitemradio", "Local colormap", rangeMode === "local" && !rangeDisabled, pick("local"), rangeDisabled)}
          {item("menuitemradio", "Custom colormap", rangeMode === "custom" && !rangeDisabled, pick("custom"), rangeDisabled)}
          <div className="menu-separator" role="separator" />
          <label className="menu-slider">
            <span className="menu-slider-label">
              Opacity <output className="menu-slider-value">{percent}%</output>
            </span>
            <input
              type="range"
              className="slider"
              aria-label="Opacity"
              min={0}
              max={100}
              step={5}
              value={percent}
              onChange={(e) => onOpacity(Number(e.target.value) / 100)}
            />
          </label>
        </div>
      )}
    </div>
  );
}
