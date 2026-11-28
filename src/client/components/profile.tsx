/*
 * Profile building blocks: the header (also edit profile's live preview), stats, the
 * completeness checklist, empty state and sign-up card. The screen itself is
 * ProfileScreen.tsx (one component for the owner and visitors).
 */
import type { CSSProperties, ReactNode } from "react";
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
          <H className="truncate text-26 leading-115 font-semibold tracking-n040 md:text-28">{user.name || "Your name"}</H>
          {user.handle && <p className="mt-0.5 truncate text-14 text-muted">@{user.handle}</p>}
        </div>
      </div>
      {user.bio && <p className="mt-3.5 max-w-560px text-15 leading-155 text-muted-strong">{user.bio}</p>}
      {stats && (
        <ul aria-label="Stats" className="-ml-2 mt-4 flex flex-nowrap gap-x-0.5 overflow-hidden">
          {stats.map((s) => {
            const body = (
              <>
                <span className="num text-15 font-semibold text-fg">{compact(s.value)}</span>
                <span className="text-14 text-muted">{s.label}</span>
              </>
            );
            return s.to ? (
              <li key={s.label} className="flex shrink-0">
                <Link to={s.to} className="press flex min-h-tap shrink-0 items-center gap-1 rounded-sm px-2 whitespace-nowrap hover:bg-surface md:min-h-9">
                  {body}
                </Link>
              </li>
            ) : (
              <li key={s.label} className="flex min-h-tap shrink-0 items-center gap-1 px-2 whitespace-nowrap md:min-h-9">
                {body}
              </li>
            );
          })}
        </ul>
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
    <section aria-labelledby="finish-title" className="rounded-lg border border-line p-4 md:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="finish-title" className="text-16 font-semibold tracking-n020">
          Finish your profile
        </h2>
        <span className="num text-13 text-muted">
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
        <div className="h-full rounded-full bg-fg transition-width duration-200 ease-out w-(--pct)" style={{ "--pct": `${pct}%` } as CSSProperties} />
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
                  "press -mx-2 flex min-h-52px items-center gap-3 rounded-md px-2",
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
                  <span className={cx("block text-14_5 font-medium", ok && "line-through decoration-line-strong")}>{s.label}</span>
                  {!ok && (
                    <span className="block text-13 text-muted">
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
    <section className={cx("rounded-lg bg-surface", compactCard ? "flex items-center gap-4 p-4 max-md:flex-col max-md:items-start" : "p-5 md:p-6")}>
      <div className="min-w-0 flex-1">
        <h2 className="text-16 font-semibold tracking-n020">{title}</h2>
        <p className="mt-1 text-14 leading-150 text-muted">{body}</p>
      </div>
      <button type="button" onClick={onSignUp} className={buttonClass("primary", "md", cx("shrink-0", !compactCard && "mt-4", compactCard && "max-md:w-full"))}>
        Create free account
      </button>
    </section>
  );
}
