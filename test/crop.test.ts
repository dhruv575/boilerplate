import { describe, expect, it } from "bun:test";

import { clampCrop } from "../src/client/lib/crop";

const img = { naturalWidth: 2000, naturalHeight: 1000 };

describe("clampCrop", () => {
  it("clamps zoom to 1..4", () => {
    expect(clampCrop(img, { zoom: 0.2, cx: 0.5, cy: 0.5 }).zoom).toBe(1);
    expect(clampCrop(img, { zoom: 9, cx: 0.5, cy: 0.5 }).zoom).toBe(4);
  });
  it("keeps the square inside the image when panning", () => {
    // zoom 1: square side = 1000px, so center x is limited to [0.25, 0.75], y fixed at 0.5
    expect(clampCrop(img, { zoom: 1, cx: 0, cy: 0 })).toEqual({ zoom: 1, cx: 0.25, cy: 0.5 });
    expect(clampCrop(img, { zoom: 1, cx: 1, cy: 1 })).toEqual({ zoom: 1, cx: 0.75, cy: 0.5 });
  });
  it("allows more travel when zoomed in", () => {
    const c = clampCrop(img, { zoom: 2, cx: 0, cy: 0 });
    expect(c.cx).toBeCloseTo(0.125);
    expect(c.cy).toBeCloseTo(0.25);
  });
});
