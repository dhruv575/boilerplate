/*
 * Profile photo: pick → crop to a square (zoom + position, like Cosign's
 * ProfilePhotoUpload "Adjust profile picture") → 512×512 WebP → PUT /api/me/avatar (R2).
 */

import { useEffect, useRef, useState } from "react";

import { ApiError, invalidate } from "../lib/api";
import { type Crop, clampCrop, MAX_ZOOM } from "../lib/crop";
import { Spinner } from "../ui/feedback";
import { Avatar, Button } from "../ui/primitives";
import { Sheet } from "../ui/Sheet";
import { notify } from "../ui/Toaster";

const OUT = 512;
const MAX_INPUT = 15 * 1024 * 1024; // what we accept from the picker; output is always small
const MAX_UPLOAD = 2 * 1024 * 1024;

export type { Crop };

/** Draw the cropped square into `canvas` at `size` px. */
export function drawCrop(canvas: HTMLCanvasElement, img: HTMLImageElement, crop: Crop, size: number) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const side = Math.min(img.naturalWidth, img.naturalHeight) / crop.zoom;
  const sx = crop.cx * img.naturalWidth - side / 2;
  const sy = crop.cy * img.naturalHeight - side / 2;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
}

async function encode(img: HTMLImageElement, crop: Crop): Promise<Blob> {
  const canvas = document.createElement("canvas");
  drawCrop(canvas, img, crop, OUT);
  for (const q of [0.9, 0.8, 0.65]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
    if (blob && blob.type === "image/webp" && blob.size <= MAX_UPLOAD) return blob;
    // Safari without WebP encode: fall back to JPEG.
    const jpg = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (jpg && jpg.size <= MAX_UPLOAD) return jpg;
  }
  throw new Error("Image too large after resizing.");
}

export async function uploadAvatar(blob: Blob) {
  const res = await fetch("/api/me/avatar", { method: "PUT", body: blob, headers: { "content-type": blob.type }, credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Could not upload your photo");
  invalidate("/");
  return data.image!;
}

/** Avatar with "Change photo"/"Remove" controls and the crop dialog. */
export function AvatarEditor({
  name,
  image,
  onChange,
  size = 88,
}: {
  name: string;
  image: string | null;
  onChange?: (url: string | null) => void;
  size?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState<string | null>(null); // object URL being cropped
  const [busy, setBusy] = useState(false);

  function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return notify("Choose an image", "JPG, PNG, WebP or HEIC.");
    if (file.size > MAX_INPUT) return notify("Choose an image up to 15 MB.");
    setSrc(URL.createObjectURL(file));
  }

  return (
    <div className="flex items-center gap-4">
      {/* oxlint-disable-next-line stxcks/no-raw-controls -- the avatar itself is the trigger (image button owned by AvatarEditor) */}
      <button type="button" onClick={() => input.current?.click()} className="press relative rounded-full" aria-label="Change profile photo">
        <Avatar name={name || "Reader"} src={image} size={size} />
        <span className="absolute right-0 bottom-0 grid size-7 place-items-center rounded-full border border-line bg-bg text-muted-strong" aria-hidden="true">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </span>
      </button>
      <div className="flex flex-col items-start gap-1">
        <Button size="sm" onClick={() => input.current?.click()} disabled={busy}>
          {busy && <Spinner />}
          {image ? "Change photo" : "Upload photo"}
        </Button>
        {image && (
          <Button
            variant="quiet"
            size="inline"
            onClick={async () => {
              setBusy(true);
              try {
                await fetch("/api/me/avatar", { method: "DELETE", credentials: "same-origin" });
                invalidate("/");
                onChange?.(null);
              } finally {
                setBusy(false);
              }
            }}
          >
            Remove photo
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          pick(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      {src && (
        <CropDialog
          src={src}
          onCancel={() => {
            URL.revokeObjectURL(src);
            setSrc(null);
          }}
          onDone={async (blob) => {
            setBusy(true);
            try {
              const url = await uploadAvatar(blob);
              onChange?.(url);
              URL.revokeObjectURL(src);
              setSrc(null);
            } catch (err) {
              notify(err instanceof Error ? err.message : "Could not upload your photo");
            } finally {
              setBusy(false);
            }
          }}
          busy={busy}
        />
      )}
    </div>
  );
}

function CropDialog({ src, onCancel, onDone, busy }: { src: string; onCancel: () => void; onDone: (b: Blob) => void; busy: boolean }) {
  const [crop, setCrop] = useState<Crop>({ zoom: 1, cx: 0.5, cy: 0.5 });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  // Load the picked file (external resource) once.
  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.onerror = () => setError("We couldn't read that image. Try a JPG or PNG.");
    i.src = src;
  }, [src]);
  // Redraw the preview canvas (external system) when the crop changes.
  useEffect(() => {
    if (img && canvas.current) drawCrop(canvas.current, img, crop, 512);
  }, [img, crop]);

  const update = (next: Crop) => img && setCrop(clampCrop(img, next));

  // Drag pans, two pointers pinch-zoom (iOS Safari, trackpads), wheel zooms on desktop.
  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [p1, p2] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), zoom: crop.zoom };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !img) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [p1, p2] = [...pointers.current.values()];
      update({ ...crop, zoom: pinch.current.zoom * (Math.hypot(p1.x - p2.x, p1.y - p2.y) / pinch.current.dist) });
      return;
    }
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect().width;
    const side = Math.min(img.naturalWidth, img.naturalHeight) / crop.zoom;
    const scale = side / box; // image px per screen px
    update({ ...crop, cx: crop.cx - ((e.clientX - prev.x) * scale) / img.naturalWidth, cy: crop.cy - ((e.clientY - prev.y) * scale) / img.naturalHeight });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onCancel()}
      title="Adjust profile photo"
      footer={
        <div className="grid grid-cols-2 gap-3">
          <Button size="md" className="h-12 md:h-10" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            className="h-12 md:h-10"
            disabled={!img || busy}
            aria-busy={busy}
            onClick={async () => {
              if (!img) return;
              try {
                onDone(await encode(img, crop));
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            {busy && <Spinner />}
            Use photo
          </Button>
        </div>
      }
    >
      <div className="mt-4 space-y-3 pb-2">
        <div
          className="relative mx-auto aspect-square w-full max-w-crop cursor-grab touch-none overflow-hidden rounded-full bg-bg select-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={(e) => update({ ...crop, zoom: crop.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08) })}
        >
          <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Cropped photo preview" role="img" />
        </div>
        <p className="text-center text-13 text-muted">Drag to move | pinch or scroll to zoom</p>
        {error && (
          <p role="alert" className="text-center text-13 text-danger">
            {error}
          </p>
        )}
        <label className="flex items-center gap-3">
          <span className="text-13 text-muted">Zoom</span>
          {/* oxlint-disable-next-line stxcks/no-raw-controls -- zoom slider; the UI SDK has no range primitive yet */}
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={crop.zoom}
            onChange={(e) => update({ ...crop, zoom: Number(e.currentTarget.value) })}
            className="range flex-1"
          />
        </label>
      </div>
    </Sheet>
  );
}
