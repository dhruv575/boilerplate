import { useState } from "react";

/**
 * Signature detail: posts without an image get a generated cover: one flat shape on one
 * flat color, derived from a seed (the post title) so it's stable.
 */

const PALETTES: [string, string][] = [
  ["#1f3a5f", "#f2c14e"],
  ["#e8e1d3", "#c2452d"],
  ["#2f4a3a", "#d9e4c7"],
  ["#f0d9c6", "#3d2c8d"],
  ["#171717", "#f2f2ef"],
  ["#c9dbe8", "#1d4e89"],
  ["#f3e6d0", "#2b6e5a"],
  ["#3b2f2f", "#e8a87c"],
  ["#dfe7d8", "#6b4e9b"],
  ["#8c2f39", "#f6e7cb"],
  ["#e9e4f2", "#2d3a8c"],
  ["#24323f", "#9cc5a1"],
];

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // murmur3 finalizer: spreads FNV's weak low bits so similar names diverge.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function Shape({ kind, fg }: { kind: number; fg: string }) {
  switch (kind) {
    case 0: // sun rising off the right edge
      return <circle cx="250" cy="130" r="105" fill={fg} />;
    case 1: // tilted card
      return <rect x="95" y="38" width="110" height="124" rx="6" fill={fg} transform="rotate(12 150 100)" />;
    case 2: // two bands
      return (
        <>
          <rect x="0" y="48" width="300" height="44" fill={fg} />
          <rect x="0" y="116" width="300" height="44" fill={fg} />
        </>
      );
    case 3: // half moon from the bottom left
      return <circle cx="20" cy="250" r="180" fill={fg} />;
    case 4: // ring
      return <ellipse cx="150" cy="100" rx="52" ry="36" fill="none" stroke={fg} strokeWidth="14" />;
    case 5: // peak
      return <path d="M60 200 L150 60 L240 200 Z" fill={fg} />;
    case 6: // quarter circles
      return (
        <>
          <path d="M0 200 A120 120 0 0 1 120 80 L120 200 Z" fill={fg} />
          <path d="M180 0 A120 120 0 0 0 300 120 L300 0 Z" fill={fg} />
        </>
      );
    default: // dot grid
      return (
        <>
          {Array.from({ length: 9 }, (_, i) => (
            // oxlint-disable-next-line stxcks/no-index-key -- fixed decorative grid.
            <circle key={i} cx={90 + (i % 3) * 60} cy={40 + Math.floor(i / 3) * 60} r="16" fill={fg} />
          ))}
        </>
      );
  }
}

export function GeneratedCover({ seed, className = "" }: { seed: string; className?: string }) {
  const h = hash(seed);
  const [bg, fg] = PALETTES[h % PALETTES.length];
  const kind = (h >>> 8) % 8;
  return (
    <svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} aria-hidden="true">
      <rect width="300" height="200" fill={bg} />
      <Shape kind={kind} fg={fg} />
    </svg>
  );
}

/** Post image with a generated fallback (also used when the image fails). */
export function Cover({
  src,
  seed,
  className = "",
  alt = "",
  priority = false,
  sizes: _sizes = "160px",
  zoom = false,
}: {
  /** Scale up slightly on hover of the nearest `group` (category tiles). */
  zoom?: boolean;
  /** CSS `sizes` for the rendered width (kept for callers; uploads are served at one size). */
  sizes?: string;
  /** The page's LCP image: load eagerly at high priority. Everything else is lazy. */
  priority?: boolean;
  src: string | null | undefined;
  seed: string;
  className?: string;
  alt?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      data-cover
      className={`relative shrink-0 overflow-hidden bg-surface outline outline-1 -outline-offset-1 outline-image-outline ${zoom ? "transition-transform duration-200 ease-snap group-hover:scale-103" : ""} ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding={priority ? "sync" : "async"}
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <GeneratedCover seed={seed} className="absolute inset-0" />
      )}
    </div>
  );
}
