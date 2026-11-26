import { describe, expect, it } from "vitest";
import { difference, symmetricRange } from "./difference";

describe("difference", () => {
  it("is B − A with NaN where either side is missing", () => {
    const d = difference(new Float32Array([1, NaN, 3]), new Float32Array([4, 2, NaN]));
    expect(d[0]).toBe(3);
    expect(Number.isNaN(d[1]) && Number.isNaN(d[2])).toBe(true);
  });
});

describe("symmetricRange", () => {
  it("takes the 98th percentile of |v| and rounds up to 2 significant digits", () => {
    // |v| = 0..100 → p98 = 98
    const v = Float32Array.from({ length: 101 }, (_, i) => (i % 2 ? -i : i));
    expect(symmetricRange([v])).toEqual([-98, 98]);
    // 0..1000 step 1 → p98 = 980; 0.123 → 0.13
    expect(symmetricRange([new Float32Array([0.123])])).toEqual([-0.13, 0.13]);
  });

  it("ignores NaN and pools fields", () => {
    expect(symmetricRange([new Float32Array([NaN, 2]), new Float32Array([-2])])).toEqual([-2, 2]);
  });

  it("is null without anything to show", () => {
    expect(symmetricRange([new Float32Array([0, 0])])).toBeNull();
    expect(symmetricRange([new Float32Array([NaN])])).toBeNull();
  });
});
