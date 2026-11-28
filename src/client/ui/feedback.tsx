/*
 * Lightweight feedback cues with no animation library (they ship in the main bundle).
 * The drawn check uses a CSS stroke animation; reduced motion shows it instantly.
 */

/** Small busy ring that sits beside a label that stays visible (Cosign keeps labels while busy). */
export function Spinner({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`${className} animate-spin motion-reduce:animate-none`} aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** A checkmark that draws itself in ~220ms. */
export function DrawnCheck({ className = "size-3.5", delay = 0 }: { className?: string; delay?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        pathLength={1}
        className="draw-check"
        style={{ animationDelay: `${delay}s` }}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
