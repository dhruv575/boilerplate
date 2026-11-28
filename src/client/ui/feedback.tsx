/*
 * Lightweight feedback cues with no animation library (they ship in the main bundle).
 * The drawn check uses a CSS stroke animation; reduced motion shows it instantly.
 */
import type { CSSProperties, ReactNode } from "react";

import { Icon } from "./primitives";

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
        style={{ "--delay": `${delay}s` } as CSSProperties}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The one empty state: icon, title, optional body and a next step. Never a dashed "empty" box. */
export function EmptyAction({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-surface text-muted">
        <Icon name="shelf" className="size-6" />
      </span>
      <p className="mt-4 text-16 font-semibold tracking-n020">{title}</p>
      {body && <p className="mt-1 max-w-340px text-14 leading-150 text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
