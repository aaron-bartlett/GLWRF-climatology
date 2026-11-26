import { useRef, useState } from "react";
import { useDismiss } from "./useDismiss";

/** "Export" dropdown left of Options. One item for now: a PNG of what's on screen. */
export default function ExportMenu({ onExport, disabled }: { onExport: () => Promise<void>; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismiss(open, () => setOpen(false), root, trigger);

  const exportPng = async () => {
    setBusy(true);
    try {
      await onExport();
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <div className="options" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="toggle options-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Export"
        onClick={() => setOpen(!open)}
      >
        <svg className="export-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M2.5 11v2.5h11V11" />
        </svg>
        <span className="options-text">Export</span>
      </button>
      {open && (
        <div className="menu" role="menu" aria-label="Export">
          <button type="button" role="menuitem" className="menu-item" disabled={disabled || busy} onClick={exportPng}>
            <span className="menu-check" />
            {busy ? "Exporting…" : "Export as PNG"}
          </button>
        </div>
      )}
    </div>
  );
}
