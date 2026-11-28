/*
 * Onboarding after sign-up, modeled on Cosign's (docs/ONBOARDING_DESIGN.md): one short
 * thought per screen, quiet progress, generous space, a 260ms rise between steps, and
 * a skip on every step. Progress is saved server-side after each step, so an
 * abandoned flow resumes where it stopped (Account and Discover show "Continue").
 *
 *   1 handle + photo  →  2 three or more topics  →  3 follow publications  →  4 rate or save a few  →  Discover
 */
import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";

import { type ArticleCard, CATEGORIES, type Onboarding, type PublicationSummary } from "../../shared/types";
import { PubMark } from "../components/articles";
import { AvatarEditor } from "../components/avatar-editor";
import { Seo } from "../components/Seo";
import { saveRating, setSaved } from "../components/shelf";
import { api, invalidate, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { compact } from "../lib/format";
import { Cover } from "../ui/Cover";
import { Spinner } from "../ui/feedback";
import { Button, buttonClass, cx, Icon, Sep } from "../ui/primitives";
import { StarPicker } from "../ui/stars";
import { PrefixInput } from "../ui/text-input";
import { notify } from "../ui/Toaster";
import { useHandleCheck } from "./Account";

const TOTAL = 4;
const MIN_TOPICS = 3;

async function saveProgress(patch: Partial<Onboarding>) {
  await api("/me/onboarding", { method: "PUT", json: patch }).catch(() => {});
}

export function Welcome() {
  const { user, loading } = useSession();
  if (loading) return null;
  if (!user) return <Navigate to="/" replace />;
  // Mount the flow only once the session (and saved progress) is known.
  return <Flow key={user.id} saved={user.onboarding ?? null} />;
}

function Flow({ saved }: { saved: Onboarding | null }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState<number>(() => Number(params.get("step")) || Math.min(saved?.step ?? 1, TOTAL));
  const [topics, setTopics] = useState<string[]>(saved?.categories ?? []);
  const [followed, setFollowed] = useState<string[]>([]);

  async function go(next: number, patch: Partial<Onboarding> = {}) {
    if (next > TOTAL) {
      await saveProgress({ ...patch, step: 5, done: true });
      invalidate("/");
      navigate("/", { replace: true });
      return;
    }
    setStep(next);
    window.scrollTo({ top: 0 });
    void saveProgress({ ...patch, step: next });
  }
  const later = async () => {
    await saveProgress({ step });
    invalidate("/session");
    navigate("/", { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-[var(--gutter)] pt-[max(18px,env(safe-area-inset-top))] pb-6 md:min-h-[calc(100dvh-var(--header-h))] md:pt-10">
      <Seo title="Welcome" index={false} />
      <div className="flex items-center justify-between">
        <span className="text-[16px] font-medium tracking-[-0.03em]">Stxcks</span>
        <button type="button" onClick={later} className="min-h-[44px] px-1 text-[14px] text-muted hover:text-fg">
          I'll do this later
        </button>
      </div>
      <div
        className="flex justify-center gap-[5px] pt-3 pb-2"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={TOTAL}
        aria-valuenow={step}
        aria-label={`Step ${step} of ${TOTAL}`}
      >
        {Array.from({ length: TOTAL }, (_, i) => (
          <span
            // oxlint-disable-next-line react/no-array-index-key -- fixed, positional progress dots.
            key={i}
            className={cx(
              "h-1 rounded-full transition-[width,background-color] duration-200 ease-out",
              i + 1 === step ? "w-6 bg-fg" : i + 1 < step ? "w-3 bg-fg" : "w-3 bg-line-strong",
            )}
          />
        ))}
      </div>
      <div key={step} className="rise-in flex flex-1 flex-col">
        {step === 1 && <StepProfile onNext={() => go(2)} />}
        {step === 2 && <StepTopics topics={topics} setTopics={setTopics} onNext={() => go(3, { categories: topics })} onBack={() => go(1)} />}
        {step === 3 && (
          <StepFollow
            topics={topics}
            onNext={(slugs) => {
              setFollowed(slugs);
              go(4);
            }}
            onBack={() => go(2)}
          />
        )}
        {step === 4 && <StepRate slugs={followed} topics={topics} onNext={() => go(5)} onBack={() => go(3)} />}
      </div>
    </div>
  );
}

function Title({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="pt-8 pb-2 text-center">
      <h1 className="text-[31px] leading-[36px] font-medium tracking-[-0.04em] text-balance">{children}</h1>
      {sub && <p className="mx-auto mt-2.5 max-w-[380px] text-[15px] leading-[1.5] text-muted">{sub}</p>}
    </div>
  );
}

function Footer({ children, onBack, note }: { children: React.ReactNode; onBack?: () => void; note?: string }) {
  return (
    <div className="sticky bottom-0 mt-auto pb-[max(12px,env(safe-area-inset-bottom))] flex flex-col gap-3 bg-bg pt-3.5 md:bottom-4">
      {note && <p className="text-center text-[13px] text-muted">{note}</p>}
      <div className="flex gap-3">
        {onBack && (
          <button type="button" onClick={onBack} className={buttonClass("secondary", "md", "h-[52px] rounded-[26px] px-5")} aria-label="Back">
            <Icon name="back" className="size-4" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

const primary = buttonClass("primary", "md", "h-[52px] flex-1 rounded-[26px] text-[15px]");

/* 1 ─ handle and photo */
function StepProfile({ onNext }: { onNext: () => void }) {
  const { user } = useSession();
  const [handle, setHandle] = useState(user?.handle ?? "");
  const [image, setImage] = useState(user?.image ?? null);
  const [busy, setBusy] = useState(false);
  const h = useHandleCheck(handle, user?.handle ?? null);
  return (
    <>
      <Title sub="This is how other readers find your shelf.">Make it yours</Title>
      <div className="mt-6 flex flex-col items-center gap-6">
        <AvatarEditor name={user?.name ?? ""} image={image} onChange={setImage} size={96} />
        <div className="w-full">
          <label htmlFor="ob-handle" className="mb-1.5 block text-[14px] font-medium">
            Handle
          </label>
          <PrefixInput
            prefix="@"
            id="ob-handle"
            value={handle}
            maxLength={21}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={!!h.problem}
            aria-describedby="ob-handle-hint"
            onChange={(e) => setHandle(e.currentTarget.value.toLowerCase())}
          />
          <p id="ob-handle-hint" aria-live="polite" className={cx("mt-1.5 text-[12.5px]", h.problem ? "text-danger" : "text-muted")}>
            {h.problem ?? (h.checking ? "Checking…" : `Your profile: /u/${h.value}`)}
          </p>
        </div>
      </div>
      <Footer>
        <button
          type="button"
          className={primary}
          disabled={!h.ok || busy}
          aria-busy={busy}
          onClick={async () => {
            if (h.value !== user?.handle) {
              setBusy(true);
              try {
                await api("/me/profile", { method: "PATCH", json: { handle: h.value } });
                invalidate("/");
              } catch (err) {
                notify((err as Error).message);
                setBusy(false);
                return;
              }
            }
            onNext();
          }}
        >
          {busy && <Spinner />}
          Continue
        </button>
      </Footer>
    </>
  );
}

/* 2 ─ topics */
function StepTopics({ topics, setTopics, onNext, onBack }: { topics: string[]; setTopics: (t: string[]) => void; onNext: () => void; onBack: () => void }) {
  const need = Math.max(0, MIN_TOPICS - topics.length);
  return (
    <>
      <Title sub="Pick at least three. We'll suggest publications from them.">What do you like to read?</Title>
      <fieldset className="grid grid-cols-2 gap-2.5 pt-6" aria-label="Topics">
        {CATEGORIES.map((c) => {
          const on = topics.includes(c);
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => setTopics(on ? topics.filter((t) => t !== c) : [...topics, c])}
              className={cx(
                "press flex h-12 items-center justify-between rounded-[var(--radius-lg)] border px-4 text-[15px] transition-[background-color,border-color,color] duration-150 ease-out",
                on ? "border-fg bg-fg text-bg" : "border-line-strong hover:bg-surface-subtle",
              )}
            >
              {c}
              {on && <Icon name="check" className="size-4" />}
            </button>
          );
        })}
      </fieldset>
      <Footer onBack={onBack}>
        <button type="button" className={primary} disabled={need > 0} onClick={onNext}>
          {need > 0 ? `Pick ${need} more` : "Continue"}
        </button>
      </Footer>
    </>
  );
}

/* 3 ─ follow */
function StepFollow({ topics, onNext, onBack }: { topics: string[]; onNext: (slugs: string[]) => void; onBack: () => void }) {
  const { data, loading } = useQuery<{ publications: (PublicationSummary & { ratingCount: number; following: boolean })[] }>(
    `/onboarding/publications?categories=${encodeURIComponent(topics.join(","))}`,
  );
  const pubs = data?.publications ?? [];
  // Pre-select what you already follow, else the top five in your topics (derived until you change it).
  const [picked, setPicked] = useState<string[] | null>(null);
  const already = pubs.filter((p) => p.following).map((p) => p.slug);
  const selected = picked ?? (already.length ? already : pubs.slice(0, 5).map((p) => p.slug));
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Title sub="New posts from these land at the top of Discover.">Follow a few publications</Title>
      <ul className="pt-4" aria-busy={loading}>
        {loading
          ? Array.from({ length: 6 }, (_, i) => (
              // oxlint-disable-next-line react/no-array-index-key -- static loading placeholders.
              <li key={i} className="my-2 h-[60px] rounded-[var(--radius-lg)] bg-surface" />
            ))
          : pubs.map((p) => {
              const on = selected.includes(p.slug);
              return (
                <li key={p.slug}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked(on ? selected.filter((s) => s !== p.slug) : [...selected, p.slug])}
                    className="press flex min-h-[60px] w-full items-center gap-3 rounded-[var(--radius-lg)] px-2 text-left hover:bg-surface-subtle"
                  >
                    <PubMark p={p} className="size-10 rounded-[var(--radius)]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{p.name}</span>
                      <span className="block text-[13px] text-muted">
                        {p.category}
                        {p.ratingCount > 0 && (
                          <>
                            <Sep />
                            {compact(p.ratingCount)} ratings
                          </>
                        )}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cx(
                        "grid size-7 shrink-0 place-items-center rounded-full border transition-colors duration-150",
                        on ? "border-fg bg-fg text-bg" : "border-line-strong",
                      )}
                    >
                      {on && <Icon name="check" className="size-4" />}
                    </span>
                  </button>
                </li>
              );
            })}
      </ul>
      <Footer onBack={onBack} note={selected.length ? `${selected.length} selected` : "You can follow publications any time."}>
        <button
          type="button"
          className={primary}
          disabled={busy || loading}
          aria-busy={busy}
          onClick={async () => {
            setBusy(true);
            const todo = selected.filter((s) => !already.includes(s));
            const results = await Promise.allSettled(todo.map((s) => api(`/publications/${s}/follow`, { method: "PUT" })));
            if (results.some((r) => r.status === "rejected")) notify("Some follows didn't save", "You can follow them from Discover.");
            invalidate("/");
            onNext(selected);
          }}
        >
          {busy && <Spinner />}
          {selected.length ? `Follow ${selected.length}` : "Skip"}
        </button>
      </Footer>
    </>
  );
}

/* 4 ─ rate or save a few */
function StepRate({ slugs, topics, onNext, onBack }: { slugs: string[]; topics: string[]; onNext: () => void; onBack: () => void }) {
  // After a resume we may not know what was picked on step 3: fall back to the topic suggestions.
  const fallback = useQuery<{ publications: PublicationSummary[] }>(
    slugs.length ? null : `/onboarding/publications?categories=${encodeURIComponent(topics.join(","))}`,
  );
  const pubs = slugs.length ? slugs : (fallback.data?.publications.slice(0, 6).map((p) => p.slug) ?? []);
  const { data, loading } = useQuery<{ articles: ArticleCard[] }>(pubs.length ? `/onboarding/articles?pubs=${pubs.join(",")}` : null);
  const [stars, setStars] = useState<Record<number, number>>({});
  const [want, setWant] = useState<Record<number, boolean>>({});
  const count = Object.keys(stars).length + Object.values(want).filter(Boolean).length;
  return (
    <>
      <Title sub="Rate anything you've read, or save it for later.">Start your shelf</Title>
      <ul className="pt-4">
        {loading || !data
          ? Array.from({ length: 4 }, (_, i) => (
              // oxlint-disable-next-line react/no-array-index-key -- static loading placeholders.
              <li key={i} className="my-3 h-[112px] rounded-[var(--radius-lg)] bg-surface" />
            ))
          : data.articles.map((a) => (
              <li key={a.id} className="border-b border-line py-3.5 last:border-b-0">
                <div className="flex gap-3">
                  <Cover src={a.cover} seed={a.publication.name} sizes="64px" className="size-16 rounded-[var(--radius-sm)]" />
                  <div className="min-w-0 flex-1">
                    <p className="clamp-2 text-[15px] leading-[1.35] font-medium">{a.title}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">{a.publication.name}</p>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <StarPicker
                    size="size-6"
                    value={stars[a.id] ?? null}
                    label={`Rate ${a.title}`}
                    onChange={(v) => {
                      setStars({ ...stars, [a.id]: v });
                      void saveRating(a.id, v, null).catch(() => notify("Couldn't save that rating"));
                    }}
                  />
                  <button
                    type="button"
                    aria-pressed={!!want[a.id]}
                    disabled={stars[a.id] != null}
                    onClick={() => {
                      const next = !want[a.id];
                      setWant({ ...want, [a.id]: next });
                      void setSaved(a.id, next).catch(() => notify("Couldn't update your shelf"));
                    }}
                    className={cx(
                      "press inline-flex h-11 items-center gap-1.5 rounded-[var(--radius)] border px-3 text-[13px] font-medium disabled:opacity-40",
                      want[a.id] ? "border-transparent bg-surface" : "border-line-strong",
                    )}
                  >
                    {want[a.id] && <Icon name="check" className="size-3.5" />}
                    {want[a.id] ? "Saved" : "Save for later"}
                  </button>
                </div>
              </li>
            ))}
      </ul>
      <Footer onBack={onBack} note={count ? `${count} on your shelf` : undefined}>
        <Button variant="primary" size="md" className={primary} onClick={onNext}>
          {count ? "Finish" : "Skip and finish"}
        </Button>
      </Footer>
    </>
  );
}
