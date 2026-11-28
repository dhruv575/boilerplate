import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import type { MeProfile } from "../../shared/types";
import { AvatarEditor } from "../components/avatar-editor";
import { Badge, useFriendBadge } from "../components/friends";
import { CompletenessCard, EmptyAction, ProfileHeader, ShareIcon } from "../components/profile";
import { Seo } from "../components/Seo";
import { useUi } from "../components/shelf";
import { ApiError, api, invalidate, useQuery } from "../lib/api";
import { signOut, useSession } from "../lib/auth";
import { relativeDate } from "../lib/format";
import { shareLink } from "../lib/share";
import { setTheme, type ThemePref, useTheme } from "../lib/theme";
import { Spinner } from "../ui/feedback";
import { Button, buttonClass, cx, Icon, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { PrefixInput, TextInput } from "../ui/text-input";

const SAMPLE_ME: MeProfile = {
  user: { name: "Sample Reader", handle: "reader", image: null, bio: "A short line about what they like to read.", joinedAt: 0 },
  counts: { read: 12, want: 4, ratings: 8, notes: 3, following: 6 },
  completeness: { photo: false, bio: true, rated: true, following: true, done: 3, total: 4 },
  recent: [],
  onboarding: null,
};

function meStats(m: MeProfile) {
  const h = m.user.handle;
  return [
    { label: "read", value: m.counts.read, to: "/me" },
    { label: "ratings", value: m.counts.ratings, to: h ? `/u/${h}` : undefined },
    { label: "notes", value: m.counts.notes, to: h ? `/u/${h}` : undefined },
    { label: "following", value: m.counts.following, to: "/following" },
  ];
}

/** Account home: who you are, what to do next, what you did lately, then quiet settings. */
export function Account() {
  const { user, loading: sessionLoading } = useSession();
  const { requireSignIn } = useUi();
  const { data, loading } = useQuery<MeProfile>(user ? "/me/profile" : null);
  const friendBadge = useFriendBadge();

  if (!user && !sessionLoading) {
    return (
      <div className="shell max-w-[calc(640px+var(--gutter)*2)] pt-[max(20px,env(safe-area-inset-top))] pb-10 md:pt-12">
        <Seo title="Account" index={false} />
        <h1 className="text-[30px] leading-[1.1] font-semibold tracking-[-0.04em]">Your reading, in one place</h1>
        <p className="mt-2 text-[15px] leading-[1.55] text-muted">
          Rate the Substack articles you read, keep a shelf, follow publications and see what other readers think.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2.5 md:flex">
          <button type="button" className={buttonClass("primary", "md")} onClick={() => requireSignIn("Create your account")}>
            Create free account
          </button>
          <button type="button" className={buttonClass("secondary", "md")} onClick={() => requireSignIn()}>
            Sign in
          </button>
        </div>
        <Settings />
      </div>
    );
  }

  const m = data;
  const resume = m?.onboarding && !m.onboarding.done;
  return (
    <div className="shell max-w-[calc(720px+var(--gutter)*2)] pt-[max(20px,env(safe-area-inset-top))] pb-10 md:pt-10">
      <Seo title="Your account" index={false} />
      <MeasuredSkeleton label="Loading your account" loading={loading || sessionLoading || !m}>
        <ProfileHeader
          user={(m ?? SAMPLE_ME).user}
          stats={meStats(m ?? SAMPLE_ME)}
          actions={
            <>
              <button
                type="button"
                className={buttonClass("primary", "md")}
                onClick={() => m?.user.handle && shareLink(`${m.user.name} on Stxcks`, `/u/${m.user.handle}`)}
              >
                <ShareIcon /> Share profile
              </button>
              <Link to="/account/edit" className={buttonClass("secondary", "md")}>
                Edit profile
              </Link>
              <Link to="/account/settings" aria-label="Settings" className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")}>
                <Icon name="settings" className="size-5" />
              </Link>
            </>
          }
        />
      </MeasuredSkeleton>

      {m && (
        <Link
          to="/friends"
          className="press mt-4 flex min-h-[52px] items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-surface px-4 hover:bg-surface-subtle"
        >
          <span className="flex items-center gap-2 text-[15px] font-medium">
            Friends <Badge n={friendBadge} />
          </span>
          <span className="flex items-center gap-1 text-[13px] text-muted">
            {friendBadge ? "New requests" : "Requests and friends"} <Icon name="chevron" className="size-4" />
          </span>
        </Link>
      )}
      {m && (
        <div className="mt-8 flex flex-col gap-6">
          {resume && (
            <section className="flex items-center gap-4 rounded-[var(--radius-lg)] bg-surface p-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-semibold">Finish setting up</h2>
                <p className="text-[13.5px] text-muted">Step {Math.min(m.onboarding!.step, 4)} of 4: pick topics and follow a few publications.</p>
              </div>
              <Link to="/welcome" className={buttonClass("primary", "sm")}>
                Continue
              </Link>
            </section>
          )}
          <section aria-labelledby="recent-title">
            <h2 id="recent-title" className="text-[16px] font-semibold tracking-[-0.02em]">
              Recent activity
            </h2>
            {m.recent.length ? (
              <ul className="mt-1">
                {m.recent.map((r) => (
                  <li key={r.id} className="border-b border-line last:border-b-0">
                    <Link
                      to={`/a/${r.id}`}
                      className="press -mx-3 flex min-h-[56px] items-center gap-3 rounded-[var(--radius)] px-3 py-3 hover:bg-surface-subtle active:bg-surface-subtle"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-[12.5px] text-muted">
                          <StarRow value={r.stars} size="size-3" />
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{r.pub}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{relativeDate(r.at)}</span>
                        </span>
                        <span className="t mt-0.5 block text-[15px] leading-[1.35] font-medium">{r.title}</span>
                        {r.note && <span className="clamp-2 mt-1 block text-[14px] leading-[1.5] text-muted-strong">“{r.note}”</span>}
                      </span>
                      <Icon name="chevron" className="size-4 shrink-0 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyAction
                title="Nothing rated yet"
                body="Your ratings and notes show up here and on your public profile."
                action={
                  <Link to="/" className={buttonClass("primary", "md")}>
                    Rate your first article
                  </Link>
                }
              />
            )}
          </section>
          <CompletenessCard c={m.completeness} counts={m.counts} />
        </div>
      )}
    </div>
  );
}

/** /account/settings: appearance and account actions, opened from the gear on the Me page. */
export function AccountSettings() {
  const { user, loading } = useSession();
  const navigate = useNavigate();
  if (!user && !loading) return <Navigate to="/account" replace />;
  return (
    <div className="shell max-w-[calc(640px+var(--gutter)*2)] pt-[max(12px,env(safe-area-inset-top))] pb-10 md:pt-10">
      <Seo title="Settings" index={false} />
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Back"
          onClick={() => (history.length > 1 ? navigate(-1) : navigate("/account"))}
          className={buttonClass("ghost", "md", "-ml-3 aspect-square px-0")}
        >
          <Icon name="back" className="size-6" />
        </button>
        <h1 className="text-[24px] font-semibold tracking-[-0.03em]">Settings</h1>
      </div>
      <Settings signedIn className="mt-4" />
    </div>
  );
}

const THEMES: { value: ThemePref; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Settings, grouped and quiet (Cosign's account sections). */
function Settings({ signedIn = false, className = "mt-10" }: { signedIn?: boolean; className?: string }) {
  const { openAddPublication } = useUi();
  const theme = useTheme();
  const row = "flex min-h-[52px] w-full items-center justify-between gap-3 px-4 text-left text-[15px] hover:bg-surface-subtle";
  return (
    <div className={cx("flex flex-col gap-6", className)}>
      <section aria-labelledby="appearance">
        <h2 id="appearance" className="mb-2 px-1 text-[13px] text-muted">
          Appearance
        </h2>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-[var(--radius)] bg-surface p-[3px]">
          {THEMES.map((t) => (
            // biome-ignore lint/a11y/useSemanticElements: custom-styled segmented radiogroup (roving arrows handled), native radios can't take this styling.
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={theme.pref === t.value}
              onClick={() => setTheme(t.value)}
              className={cx(
                "press h-11 rounded-[var(--radius-sm)] text-[14px] md:h-9",
                theme.pref === t.value ? "bg-[var(--raised)] font-medium text-fg [box-shadow:0_1px_2px_rgb(0_0_0/0.06)]" : "text-muted-strong",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>
      {signedIn && (
        <section aria-labelledby="acct">
          <h2 id="acct" className="mb-2 px-1 text-[13px] text-muted">
            Account
          </h2>
          <div className="overflow-hidden rounded-[var(--radius-lg)] border border-line [&>*+*]:border-t [&>*+*]:border-line">
            <Link to="/following" className={row}>
              Publications you follow <Icon name="chevron" className="size-4 text-muted" />
            </Link>
            <button type="button" onClick={openAddPublication} className={row}>
              Add a publication by URL <Icon name="plus" className="size-4 text-muted" />
            </button>
            <button type="button" onClick={() => void signOut()} className={cx(row, "text-danger")}>
              Sign out
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------------- Edit profile ---------------- */

/** Debounced value for network checks (the timer is the external system). */
function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

export function useHandleCheck(handle: string, current: string | null) {
  const h = handle.trim().toLowerCase().replace(/^@/, "");
  const debounced = useDebounced(h, 300);
  const local = !h ? "Pick a handle." : HANDLE_RE.test(h) ? null : "3–20 characters: lowercase letters, numbers or _.";
  const check = useQuery<{ available: boolean; reason?: string }>(!local && debounced === h && h !== current ? `/handles/${h}` : null);
  const problem = local ?? (h !== current && check.data && !check.data.available ? (check.data.reason ?? "That handle is taken.") : null);
  const checking = !local && h !== current && (debounced !== h || check.loading);
  return { value: h, problem, checking, ok: !problem && !checking };
}

export function EditProfile() {
  const navigate = useNavigate();
  const { user } = useSession();
  const { data } = useQuery<MeProfile>(user ? "/me/profile" : null);
  if (!data) {
    return (
      <div className="shell max-w-[calc(640px+var(--gutter)*2)] pt-10">
        <Seo title="Edit profile" index={false} />
        <MeasuredSkeleton label="Loading profile">
          <ProfileHeader user={SAMPLE_ME.user} />
        </MeasuredSkeleton>
      </div>
    );
  }
  return <EditForm key={data.user.handle} me={data} onDone={() => navigate("/account")} />;
}

function EditForm({ me, onDone }: { me: MeProfile; onDone: () => void }) {
  const [name, setName] = useState(me.user.name);
  const [handle, setHandle] = useState(me.user.handle ?? "");
  const [bio, setBio] = useState(me.user.bio ?? "");
  const [image, setImage] = useState(me.user.image);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const h = useHandleCheck(handle, me.user.handle);
  const dirty = name.trim() !== me.user.name || h.value !== me.user.handle || bio.trim() !== (me.user.bio ?? "");

  async function save() {
    if (!h.ok || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api("/me/profile", { method: "PATCH", json: { name, handle: h.value, bio } });
      invalidate("/");
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="shell max-w-[calc(880px+var(--gutter)*2)] pt-[max(16px,env(safe-area-inset-top))] pb-12 md:pt-10">
      <Seo title="Edit profile" index={false} />
      <div className="flex items-center gap-2">
        <Link to="/account" className="press -ml-2 grid size-11 place-items-center rounded-full hover:bg-surface md:size-9" aria-label="Back to account">
          <Icon name="back" className="size-5" />
        </Link>
        <h1 className="text-[24px] font-semibold tracking-[-0.03em]">Edit profile</h1>
      </div>
      <div className="mt-6 grid gap-10 md:grid-cols-[1fr_300px]">
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <AvatarEditor name={name} image={image} onChange={setImage} />
          <Field label="Name" htmlFor="name">
            <TextInput id="name" value={name} maxLength={50} autoComplete="name" onChange={(e) => setName(e.currentTarget.value)} />
          </Field>
          <Field
            label="Handle"
            htmlFor="handle"
            hint={h.problem ?? (h.checking ? "Checking…" : h.value !== me.user.handle ? "Available" : `${location.host}/u/${h.value}`)}
            tone={h.problem ? "danger" : h.value !== me.user.handle && h.ok ? "success" : undefined}
          >
            <PrefixInput
              prefix="@"
              id="handle"
              value={handle}
              maxLength={21}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={!!h.problem}
              aria-describedby="handle-hint"
              onChange={(e) => setHandle(e.currentTarget.value.toLowerCase())}
            />
          </Field>
          <Field label="Bio" htmlFor="bio" hint={`${bio.length}/160`}>
            <textarea
              id="bio"
              value={bio}
              maxLength={160}
              rows={3}
              placeholder="What do you like to read?"
              onChange={(e) => setBio(e.currentTarget.value)}
              className="note-field min-h-[96px]"
            />
          </Field>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2.5 max-md:grid max-md:grid-cols-2">
            <Link to="/account" className={buttonClass("secondary", "md")}>
              Cancel
            </Link>
            <Button type="submit" variant="primary" size="md" disabled={!dirty || !h.ok || !name.trim() || saving} aria-busy={saving}>
              {saving && <Spinner />}
              Save
            </Button>
          </div>
        </form>
        <aside aria-label="Preview">
          <p className="mb-3 text-[13px] text-muted">Preview</p>
          <div className="rounded-[var(--radius-lg)] border border-line p-5">
            <ProfileHeader
              as="h2"
              user={{ name: name.trim(), handle: h.value || null, bio: bio.trim() || null, image }}
              stats={meStats(me)
                .slice(0, 2)
                .map(({ to: _to, ...s }) => s)}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  tone,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  tone?: "danger" | "success";
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[14px] font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p
          id={`${htmlFor}-hint`}
          aria-live="polite"
          className={cx(
            "mt-1.5 text-[12.5px]",
            tone === "danger" ? "text-danger" : tone === "success" ? "text-success" : "text-muted",
            htmlFor === "bio" && "num text-right",
          )}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
