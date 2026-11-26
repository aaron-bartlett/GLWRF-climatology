import { percentile } from "./range";

/** B − A element-wise; NaN where either side has no data. */
export function difference(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = b[i] - a[i];
  return out;
}

/** Symmetric range [-R, R] for a difference: R is the 98th percentile of |v| over finite values, rounded up to
 *  2 significant digits (the rule behind the catalog's diff_range). Null when there's nothing to show. */
export function symmetricRange(fields: Float32Array[]): [number, number] | null {
  const abs: number[] = [];
  for (const f of fields) for (const v of f) if (Number.isFinite(v)) abs.push(Math.abs(v));
  if (!abs.length) return null;
  const r = percentile(Float64Array.from(abs).sort(), 98);
  if (!(r > 0)) return null;
  const step = 10 ** (Math.floor(Math.log10(r)) - 1);
  const R = Math.round(Math.ceil(r / step - 1e-9) * step * 1e6) / 1e6;
  return [-R, R];
}
