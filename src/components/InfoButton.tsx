import { useId, useRef, useState } from "react";
import { useDismiss } from "./useDismiss";

/** Circled "i" that toggles a short description. Opening another one closes this one (it's an outside click). */
export default function InfoButton({ label, text, placement }: {
  label: string; // what the description is about
  text: string;
  placement: "below" | "above";
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useDismiss(open, () => setOpen(false), root, trigger);
  return (
    <span className="info" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="info-button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <circle cx="7" cy="7" r="6" />
          <path d="M7 6.2v3.8M7 4.1v.1" />
        </svg>
      </button>
      {open && (
        <span id={id} role="note" className={`info-popover is-${placement}`}>
          {text}
        </span>
      )}
    </span>
  );
}
