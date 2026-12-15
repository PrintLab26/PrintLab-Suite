import { useState, type ReactNode } from "react";
import { parseLocalizedNumber } from "../../../domain/die-cut/engine";

// Field components ported from legacy DigitalDieDesigner.tsx (lines 43-73).
// Input handling is unchanged: values commit on blur or Enter through the
// engine's parseLocalizedNumber, non-numbers are ignored, and integer fields
// silently truncate fractions (approved legacy quirk, D-040).

export function NumberField({ label, value, onChange, min, step = "0.1", unit = "mm", integer = false, help }: {
  label: string; value: number | undefined; onChange: (value: number) => void; min?: number; step?: string; unit?: string; integer?: boolean; help?: string;
}) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [focused, setFocused] = useState(false);
  const commit = () => { const parsed = parseLocalizedNumber(draft); if (Number.isFinite(parsed)) onChange(integer ? Math.trunc(parsed) : parsed); };
  return <label className="dd-field">
    <span>{label}{help && <small className="dd-help" title={help}>?</small>}</span>
    <span className="dd-input-unit">
      <input
        aria-label={label}
        inputMode="decimal"
        value={focused ? draft : value === undefined ? "" : String(value)}
        min={min}
        step={step}
        onFocus={() => { setDraft(value === undefined ? "" : String(value)); setFocused(true); }}
        onChange={(e) => { setDraft(e.target.value); }}
        onBlur={() => { commit(); setFocused(false); }}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
        onWheel={(e) => { e.currentTarget.blur(); }}
      />
      <b>{unit}</b>
    </span>
  </label>;
}

export function OptionalNumberField({ label, value, onChange, min = 0, unit = "mm", help, placeholder }: {
  label: string; value: number | undefined; onChange: (value: number | undefined) => void; min?: number; unit?: string; help?: string; placeholder: string;
}) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [focused, setFocused] = useState(false);
  const commit = () => { if (draft.trim() === "") { onChange(undefined); return; } const parsed = parseLocalizedNumber(draft); if (Number.isFinite(parsed)) onChange(parsed); };
  return <label className="dd-field">
    <span>{label}{help && <small className="dd-help" title={help}>?</small>}</span>
    <span className="dd-input-unit">
      <input
        aria-label={label}
        inputMode="decimal"
        placeholder={placeholder}
        value={focused ? draft : value === undefined ? "" : String(value)}
        min={min}
        onFocus={() => { setDraft(value === undefined ? "" : String(value)); setFocused(true); }}
        onChange={(e) => { setDraft(e.target.value); }}
        onBlur={() => { commit(); setFocused(false); }}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
      />
      <b>{unit}</b>
    </span>
  </label>;
}

export function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return <label className="dd-field"><span>{label}</span><select aria-label={label} value={value} onChange={(e) => { onChange(e.target.value); }}>{children}</select></label>;
}

export function Section({ id, title, note, children, open = false }: { id?: string; title: string; note?: string; children: ReactNode; open?: boolean }) {
  return <details id={id} className="dd-section" open={open}>
    <summary><span>{title}</span><span className="dd-summary-note">{note}</span></summary>
    <div className="dd-section-body">{children}</div>
  </details>;
}

export function Metric({ label, value, unit, detail, accent = false }: { label: string; value: string | number; unit: string; detail: string; accent?: boolean }) {
  return <article className={accent ? "dd-metric dd-accent" : "dd-metric"}><span>{label}</span><strong>{value} <i>{unit}</i></strong><small>{detail}</small></article>;
}
