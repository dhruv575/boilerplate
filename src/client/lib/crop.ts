/* Square avatar crop math (pure, unit-tested). */
export interface Crop {
  zoom: number; // 1..4
  cx: number; // crop center, 0..1 of image width
  cy: number; // crop center, 0..1 of image height
}

export const MAX_ZOOM = 4;

/** Clamp the center so the square never leaves the image. */
export function clampCrop(img: { naturalWidth: number; naturalHeight: number }, c: Crop): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, c.zoom));
  const side = Math.min(img.naturalWidth, img.naturalHeight) / zoom;
  const hx = side / 2 / img.naturalWidth;
  const hy = side / 2 / img.naturalHeight;
  return { zoom, cx: Math.min(1 - hx, Math.max(hx, c.cx)), cy: Math.min(1 - hy, Math.max(hy, c.cy)) };
}

