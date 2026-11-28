/*
 * The only owners of Skullet in this app (mirrors Cosign's packages/ui/src/MeasuredSkeleton.tsx
 * and SkeletonBlock.tsx, skullet pinned at 0.0.3).
 *
 * - MeasuredSkeleton: render the REAL presentation with inert sample data; Skullet lays it
 *   out unseen and draws bars/blocks exactly where the content will land, so nothing moves.
 * - SkeletonBlock: a non-measuring box for reserved media/control lanes.
 *
 * Static neutral fill, no shimmer, zero-duration reveal (Cosign's approved defaults).
 * Pages never import skullet directly.
 */
import type { CSSProperties, ReactNode } from "react";
import { Skeleton, SkeletonBox, SkulletProvider } from "skullet/react";

const theme = {
  animation: "none" as const,
  light: { base: "var(--surface)", highlight: "var(--surface)" },
  dark: { base: "var(--surface)", highlight: "var(--surface)" },
};
const reveal = { duration: 0, hold: 0 };

/** One provider for the document (mounted in Layout). */
export function SkeletonTheme({ children }: { children: ReactNode }) {
  return (
    <SkulletProvider theme={theme} reveal={reveal}>
      {children}
    </SkulletProvider>
  );
}

const vars = {
  "--skullet-base": "var(--surface)",
  "--skullet-highlight": "var(--surface)",
  "--skullet-animation": "none",
  "--skullet-speed": "slow",
} as CSSProperties;

/**
 * Measure a query-free, actionless sample of the real presentation.
 * `announce={false}` when a containing region already announces loading.
 */
export function MeasuredSkeleton({
  children,
  label,
  loading = true,
  announce = true,
  className,
}: {
  children: ReactNode;
  label: string;
  loading?: boolean;
  announce?: boolean;
  className?: string;
}) {
  return (
    <div className={className} style={vars}>
      {loading && announce && (
        <span role="status" className="sr-only">
          {label}
        </span>
      )}
      <Skeleton loading={loading}>
        {/* Samples are inert: no focus, no clicks, no links followed. */}
        <div inert={loading || undefined}>{children}</div>
      </Skeleton>
    </div>
  );
}

/** Non-measuring block for fixed lanes (images, controls). The outer span keeps sizing. */
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`block overflow-hidden ${className}`}>
      <SkeletonBox width="100%" height="100%" radius="inherit" style={vars} />
    </span>
  );
}
