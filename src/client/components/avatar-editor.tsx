/*
 * Profile photo: pick → crop to a square (zoom + position, like Cosign's
 * ProfilePhotoUpload "Adjust profile picture") → 512×512 WebP → PUT /api/me/avatar (R2).
 */
import { useEffect, useRef, useState } from "react";
import { ApiError, invalidate } from "../lib/api";
import { Sheet } from "../ui/Sheet";
import { notify } from "../ui/Toaster";
import { Avatar, Button } from "../ui/primitives";
import { Spinner } from "../ui/feedback";

const OUT = 512;
const MAX_INPUT = 15 * 1024 * 1024; // what we accept from the picker; output is always small
const MAX_UPLOAD = 2 * 1024 * 1024;

export interface Crop {
  zoom: number; // 1..3
  x: number; // 0..100
  y: number; // 0..100
}

/** Draw the cropped square into `canvas` at `size` px. Exported for the live preview. */
export function drawCrop(canvas: HTMLCanvasElement, img: HTMLImageElement, crop: Crop, size: number) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const side = Math.min(img.naturalWidth, img.naturalHeight) / crop.zoom;
  const sx = (img.naturalWidth - side) * (crop.x / 100);
  const sy = (img.naturalHeight - side) * (crop.y / 100);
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
export function AvatarEditor({ name, image, onChange, size = 88 }: { name: string; image: string | null; onChange?: (url: string | null) => void; size?: number }) {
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
      <button type="button" onClick={() => input.current?.click()} className="press relative rounded-full" aria-label="Change profile photo">
        <Avatar name={name || "Reader"} src={image} size={size} />
        <span className="absolute right-0 bottom-0 grid size-7 place-items-center rounded-full border border-line bg-bg text-muted-strong" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
          <button
            type="button"
            className="min-h-[44px] px-1 text-[13px] text-muted hover:text-fg md:min-h-8"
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
          </button>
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
  const [crop, setCrop] = useState<Crop>({ zoom: 1, x: 50, y: 50 });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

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

  const slider = (label: string, key: keyof Crop, min: number, max: number, step: number) => (
    <label className="block">
      <span className="flex justify-between text-[13px] text-muted">
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={crop[key]}
        onChange={(e) => setCrop({ ...crop, [key]: Number(e.currentTarget.value) })}
        className="mt-1 h-11 w-full accent-[var(--fg)] md:h-6"
      />
    </label>
  );

  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()} title="Adjust profile photo">
      <div className="mt-4 space-y-3">
        <div className="relative mx-auto aspect-square w-full max-w-64 overflow-hidden rounded-full bg-surface">
          <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label="Cropped photo preview" role="img" />
        </div>
        {error && (
          <p role="alert" className="text-center text-[13px] text-danger">
            {error}
          </p>
        )}
        {slider("Zoom", "zoom", 1, 3, 0.05)}
        {slider("Horizontal position", "x", 0, 100, 1)}
        {slider("Vertical position", "y", 0, 100, 1)}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button size="md" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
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
      </div>
    </Sheet>
  );
}
