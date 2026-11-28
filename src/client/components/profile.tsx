/*
 * Profile building blocks: the header (also edit profile's live preview), stats, the
 * completeness checklist, empty state and sign-up card. The screen itself is
 * ProfileScreen.tsx (one component for the owner and visitors).
 */
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { MeProfile, ProfileData } from "../../shared/types";
import { compact } from "../lib/format";
import { Avatar, buttonClass, cx, Icon } from "../ui/primitives";

export interface HeaderUser {
  name: string;
  handle: string | null;
  image: string | null;
  bio: string | null;
}

export interface Stat {
  label: string;
  value: number;
  to?: string;
}

/** Stats row: read | ratings | following | friends, each linking to its view. */
export function profileStats(
  d: { counts: Pick<ProfileData["counts"], "read" | "ratings" | "following" | "friends">; user: { handle: string | null } },
  owner: boolean,
): Stat[] {
  const h = d.user.handle;
  return [
    { label: "read", value: d.counts.read, to: owner ? "/me" : h ? `/u/${h}/ratings` : undefined },
    { label: "ratings", value: d.counts.ratings, to: h ? `/u/${h}/ratings` : undefined },
    { label: "following", value: d.counts.following, to: owner ? "/following" : undefined },
    { label: d.counts.friends === 1 ? "friend" : "friends", value: d.counts.friends, to: owner ? "/friends" : h ? `/u/${h}/friends` : undefined },
  ];
}

/** Avatar, name, @handle, bio and a row of tappable stats. Actions sit below. */
export function ProfileHeader({ user, stats, actions, as: H = "h1" }: { user: HeaderUser; stats?: Stat[]; actions?: ReactNode; as?: "h1" | "h2" }) {
  return (
    <header>
      <div className="flex items-center gap-4">
        <Avatar name={user.name || "Reader"} src={user.image} size={76} />
        <div className="min-w-0">
          <H className="truncate text-[26px] leading-[1.15] font-semibold tracking-[-0.04em] md:text-[28px]">{user.name || "Your name"}</H>
          {user.handle && <p className="mt-0.5 truncate text-[14px] text-muted">@{user.handle}</p>}
        </div>
      </div>
      {user.bio && <p className="mt-3.5 max-w-[560px] text-[15px] leading-[1.55] text-muted-strong">{user.bio}</p>}
      {stats && (
        <dl className="-ml-2 mt-4 flex flex-nowrap gap-x-0.5 overflow-hidden">
          {stats.map((s) => {
            const body = (
              <>
                <dd className="num text-[15px] font-semibold text-fg">{compact(s.value)}</dd>
                <dt className="text-[14px] text-muted">{s.label}</dt>
              </>
            );
            return s.to ? (
              <Link
                key={s.label}
                to={s.to}
                className="press flex min-h-[44px] shrink-0 items-center gap-1 rounded-[var(--radius-sm)] px-2 whitespace-nowrap hover:bg-surface md:min-h-9"
              >
                {body}
              </Link>
            ) : (
              <div key={s.label} className="flex min-h-[44px] shrink-0 items-center gap-1 px-2 whitespace-nowrap md:min-h-9">
                {body}
              </div>
            );
          })}
        </dl>
      )}
      {actions && <div className="mt-4 flex gap-2.5 max-md:[&>:not(.aspect-square)]:flex-1">{actions}</div>}
    </header>
  );
}

const STEPS: { key: keyof Omit<MeProfile["completeness"], "done" | "total">; label: string; hint: string; to: string }[] = [
  { key: "photo", label: "Add a photo", hint: "So friends recognize you", to: "/account/edit" },
  { key: "bio", label: "Write a short bio", hint: "What you like to read", to: "/account/edit" },
  { key: "rated", label: "Rate your first 3 articles", hint: "Your ratings shape Discover", to: "/" },
  { key: "following", label: "Follow 5 publications", hint: "New posts land in your feed", to: "/welcome?step=3" },
];

/** "Finish your profile": progress plus one actionable row per missing step. */
export function CompletenessCard({ c, counts }: { c: MeProfile["completeness"]; counts?: MeProfile["counts"] }) {
  if (c.done >= c.total) return null;
  const pct = Math.round((c.done / c.total) * 100);
  return (
    <section aria-labelledby="finish-title" className="rounded-[var(--radius-lg)] border border-line p-4 md:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="finish-title" className="text-[16px] font-semibold tracking-[-0.02em]">
          Finish your profile
        </h2>
        <span className="num text-[13px] text-muted">
          {c.done} of {c.total}
        </span>
      </div>
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={c.total}
        aria-valuenow={c.done}
        aria-label="Profile completeness"
      >
        <div className="h-full rounded-full bg-fg transition-[width] duration-200 ease-out" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-2">
        {STEPS.map((s) => {
          const ok = c[s.key];
          const progress =
            s.key === "rated" && counts
              ? ` | ${Math.min(counts.ratings, 3)}/3`
              : s.key === "following" && counts
                ? ` | ${Math.min(counts.following, 5)}/5`
                : "";
          return (
            <li key={s.key}>
              <Link
                to={s.to}
                aria-disabled={ok || undefined}
                className={cx(
                  "press -mx-2 flex min-h-[52px] items-center gap-3 rounded-[var(--radius)] px-2",
                  ok ? "pointer-events-none text-muted" : "hover:bg-surface-subtle",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx("grid size-6 shrink-0 place-items-center rounded-full border", ok ? "border-transparent bg-fg text-bg" : "border-line-strong")}
                >
                  {ok && <Icon name="check" className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block text-[14.5px] font-medium", ok && "line-through decoration-line-strong")}>{s.label}</span>
                  {!ok && (
                    <span className="block text-[13px] text-muted">
                      {s.hint}
                      {progress}
                    </span>
                  )}
                </span>
                {!ok && <Icon name="chevron" className="size-4 text-muted" />}
                <span className="sr-only">{ok ? "Done" : "Not done"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Signed-out call to action used on profiles and in feeds. */
export function SignUpCard({ title, body, onSignUp, compactCard = false }: { title: string; body: string; onSignUp: () => void; compactCard?: boolean }) {
  return (
    <section
      className={cx("rounded-[var(--radius-lg)] bg-surface", compactCard ? "flex items-center gap-4 p-4 max-md:flex-col max-md:items-start" : "p-5 md:p-6")}
    >
      <div className="min-w-0 flex-1">
        <h2 className="text-[16px] font-semibold tracking-[-0.02em]">{title}</h2>
        <p className="mt-1 text-[14px] leading-[1.5] text-muted">{body}</p>
      </div>
      <button type="button" onClick={onSignUp} className={buttonClass("primary", "md", cx("shrink-0", !compactCard && "mt-4", compactCard && "max-md:w-full"))}>
        Create free account
      </button>
    </section>
  );
}

/** Empty state with a way forward (replaces the dashed "This shelf is empty" box). */
export function EmptyAction({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-surface text-muted">
        <Icon name="shelf" className="size-6" />
      </span>
      <p className="mt-4 text-[16px] font-semibold tracking-[-0.02em]">{title}</p>
      {body && <p className="mt-1 max-w-[340px] text-[14px] leading-[1.5] text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}
