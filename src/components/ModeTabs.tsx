import { useRef, type KeyboardEvent } from "react";
import type { Mode } from "../state/urlState";

const TABS: { mode: Mode; label: string }[] = [
  { mode: "single", label: "Single Viewer" },
  { mode: "split", label: "Side by Side" },
  { mode: "diff", label: "Diffs Viewer" },
];

/** View-mode tabs under the nameplate (WAI-ARIA tabs: roving tabindex, arrows/Home/End select). */
export default function ModeTabs({ mode, onChange, diffDisabled }: {
  mode: Mode;
  onChange: (mode: Mode) => void;
  diffDisabled: boolean; // categorical variables have no difference
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = TABS.filter((t) => !(t.mode === "diff" && diffDisabled));

  const onKey = (e: KeyboardEvent) => {
    const i = enabled.findIndex((t) => t.mode === mode);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: enabled.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const tab = enabled[(next + enabled.length) % enabled.length];
    onChange(tab.mode);
    refs.current[TABS.indexOf(tab)]?.focus();
  };

  return (
    <div className="mode-tabs" role="tablist" aria-label="View mode" onKeyDown={onKey}>
      {TABS.map((t, i) => {
        const disabled = t.mode === "diff" && diffDisabled;
        return (
          <button
            key={t.mode}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="tab"
            className="mode-tab"
            aria-selected={mode === t.mode}
            aria-controls="map"
            tabIndex={mode === t.mode ? 0 : -1}
            disabled={disabled}
            title={disabled ? "Not available for categorical variables" : undefined}
            onClick={() => onChange(t.mode)}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
