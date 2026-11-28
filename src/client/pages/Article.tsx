import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { ArticleDetail, ShelfStatus } from "../../shared/types";
import { Empty, PubMark } from "../components/articles";
import { saveRating, setShelf, useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { longDate, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { Sheet, useIsMobile } from "../ui/Sheet";
import { notify } from "../ui/Toaster";
import { Avatar, Button, Icon, RatingInput, Segmented, Skeleton, StarRow, TextInput, buttonClass } from "../ui/primitives";

const SHELF_OPTIONS: { value: ShelfStatus; label: React.ReactNode }[] = [
  { value: "want", label: "Want" },
  { value: "read", label: "Read" },
  { value: "shelved", label: "Shelved" },
];

function withCheck(value: ShelfStatus | null) {
  return SHELF_OPTIONS.map((o) => ({
    ...o,
    label:
      o.value === value ? (
        <>
          <Icon name="check" className="size-3.5" />
          {o.label}
        </>
      ) : (
        o.label
      ),
  }));
}

function readMinutes(a: ArticleDetail) {
  // We don't store bodies; estimate from nothing rather than invent. Show the date instead.
  return longDate(a.publishedAt);
}

/** Your rating + shelf + note. Used in the desktop panel and the mobile sheet. */
function YourRating({ a, onSaved, big = false }: { a: ArticleDetail; onSaved?: () => void; big?: boolean }) {
  const { requireSignIn } = useUi();
  const [stars, setStars] = useState<number | null>(a.myStars);
  const [note, setNote] = useState(a.myNote ?? "");
  const [status, setStatus] = useState<ShelfStatus | null>(a.myStatus);
  useEffect(() => {
    setStars(a.myStars);
    setNote(a.myNote ?? "");
    setStatus(a.myStatus);
  }, [a.id, a.myStars, a.myNote, a.myStatus]);

  async function rate(v: number | null) {
    if (!requireSignIn()) return;
    setStars(v);
    if (v != null && !status) setStatus("read");
    if (!big) {
      await saveRating(a.id, v, note || null).catch(() => notify("Couldn't save rating"));
    }
  }
  async function shelve(v: ShelfStatus | null) {
    if (!requireSignIn()) return;
    setStatus(v);
    if (!big) await setShelf(a.id, v).catch(() => notify("Couldn't update shelf"));
  }
  async function saveAll() {
    if (!requireSignIn()) return;
    try {
      if (status !== a.myStatus) await setShelf(a.id, status);
      if (stars !== a.myStars || (note || null) !== a.myNote) await saveRating(a.id, stars, note || null);
      notify("Saved");
      onSaved?.();
    } catch {
      notify("Couldn't save");
    }
  }

  return (
    <div>
      <RatingInput
        value={stars}
        onChange={rate}
        size={big ? "size-9" : "size-7"}
        gap={big ? "gap-2.5" : "gap-1.5"}
        className={big ? "my-5 justify-center" : "mt-3"}
      />
      <Segmented
        label="Shelf"
        value={status}
        onChange={shelve}
        options={withCheck(status)}
        className={big ? "!bg-bg" : "mt-3.5"}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (big) return void saveAll();
          if (!requireSignIn()) return;
          if (stars == null) return notify("Rate it first", "Notes sit with your rating.");
          void saveRating(a.id, stars, note || null).then(() => notify("Note saved"));
        }}
      >
        <TextInput
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
          placeholder="Add a note…"
          aria-label="Note"
          maxLength={280}
          className="mt-3.5"
          onBlur={() => {
            if (!big && stars != null && (note || null) !== a.myNote) void saveRating(a.id, stars, note || null);
          }}
        />
        {big && (
          <Button type="submit" variant="primary" size="lg" className="mt-4 w-full">
            Save
          </Button>
        )}
      </form>
    </div>
  );
}

function Distribution({ a }: { a: ArticleDetail }) {
  const total = a.ratingCount || 1;
  return (
    <div className="num mt-3.5 grid grid-cols-[14px_1fr_30px] items-center gap-x-2.5 gap-y-1.5 text-[12px] text-muted">
      {[5, 4, 3, 2, 1].map((s) => {
        const pct = Math.round((a.distribution[s - 1] / total) * 100);
        return (
          <div key={s} className="contents">
            <span>{s}</span>
            <i className="relative h-1.5 overflow-hidden rounded-[3px] bg-surface">
              <b className="absolute inset-y-0 left-0 rounded-[3px] bg-fg" style={{ width: `${pct}%` }} />
            </i>
            <span>{pct}%</span>
          </div>
        );
      })}
    </div>
  );
}

function ArticleSkeleton() {
  return (
    <div className="shell grid gap-14 pt-9 md:grid-cols-[1fr_320px]" aria-busy="true">
      <div>
        <Skeleton className="aspect-[2/1] w-full rounded-[var(--radius-lg)]" />
        <Skeleton className="mt-6 h-4 w-64" />
        <Skeleton className="mt-4 h-9 w-4/5" />
        <Skeleton className="mt-5 h-4 w-full" />
        <Skeleton className="mt-2 h-4 w-11/12" />
      </div>
      <div className="max-md:hidden">
        <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
        <Skeleton className="mt-4 h-40 w-full rounded-[var(--radius-lg)]" />
      </div>
    </div>
  );
}

export function Article() {
  const { id } = useParams();
  const { data: a, loading, error } = useQuery<ArticleDetail>(`/articles/${id}`);
  const { user } = useSession();
  const { requireSignIn } = useUi();
  const mobile = useIsMobile();
  const [sheet, setSheet] = useState(false);

  if (loading) return <ArticleSkeleton />;
  if (error || !a)
    return (
      <div className="shell pt-12">
        <Empty title="Article not found">
          <Link to="/" className="text-accent">
            Back to Discover
          </Link>
        </Empty>
      </div>
    );

  return (
    <div className="shell grid gap-14 pt-9 max-md:gap-8 max-md:pt-[max(12px,env(safe-area-inset-top))] md:grid-cols-[1fr_320px]">
      <article>
        <Cover src={a.cover} seed={a.publication.name} className="aspect-[2/1] w-full rounded-[var(--radius-lg)] max-md:aspect-[16/10] max-md:rounded-[14px]" />
        <div className="mt-[22px] mb-2.5 flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <PubMark p={a.publication} className="size-[22px] rounded-[var(--radius-sm)]" />
          <Link to={`/p/${a.publication.slug}`} className="hover:text-fg">
            {a.publication.name}
          </Link>
          {a.author && <span>· {a.author}</span>}
          <span>· {readMinutes(a)}</span>
        </div>
        <h1 className="text-[32px] leading-[1.15] font-semibold tracking-[-0.04em] max-md:text-[26px]">{a.title}</h1>
        {a.excerpt && <p className="mt-4 max-w-[620px] text-[16px] leading-[1.7] text-muted-strong">{a.excerpt}</p>}
        <div className="mt-6 flex flex-wrap gap-2.5 max-md:grid max-md:grid-cols-2 max-md:[&>*:first-child]:col-span-2">
          <a href={a.url} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "max-md:h-11")}>
            Read on Substack <span aria-hidden="true">↗</span>
          </a>
          {mobile && (
            <Button
              className="h-11"
              onClick={() => {
                if (requireSignIn()) setSheet(true);
              }}
            >
              {a.myStars ? `Your rating · ${a.myStars}★` : "Rate"}
            </Button>
          )}
          <Button
            className="max-md:h-11"
            onClick={async () => {
              const url = `${location.origin}/a/${a.id}`;
              if (navigator.share) await navigator.share({ title: a.title, url }).catch(() => {});
              else {
                await navigator.clipboard.writeText(url);
                notify("Link copied");
              }
            }}
          >
            Share
          </Button>
        </div>

        {mobile && (
          <div className="mt-8 flex items-baseline gap-2">
            <span className="num text-[28px] font-semibold tracking-[-0.04em]">{a.avg?.toFixed(1) ?? "–"}</span>
            <span className="num text-[13px] text-muted">
              {a.ratingCount ? `from ${a.ratingCount.toLocaleString("en-US")} ratings` : "No ratings yet"}
            </span>
          </div>
        )}

        <h2 className="mt-11 mb-1 text-[18px] font-medium tracking-[-0.02em]">Notes from readers</h2>
        {a.notes.length ? (
          a.notes.map((n, i) => (
            <div key={i} className="border-b border-line py-3.5 text-[14px] leading-[1.5] last:border-b-0">
              <div className="mb-1.5 flex items-center gap-2 text-[13px]">
                <Avatar name={n.user.name} src={n.user.image} size={22} />
                {n.user.handle ? (
                  <Link to={`/u/${n.user.handle}`} className="font-medium hover:underline">
                    {n.user.name}
                  </Link>
                ) : (
                  <b className="font-medium">{n.user.name}</b>
                )}
                <StarRow value={n.stars} />
                <span className="text-muted">· {relativeDate(n.createdAt)}</span>
              </div>
              {n.note}
            </div>
          ))
        ) : (
          <p className="py-3.5 text-[14px] text-muted">No notes yet. Rate it and leave the first one.</p>
        )}
      </article>

      {!mobile && (
        <aside>
          <div className="rounded-[var(--radius-lg)] border border-line p-5">
            <div className="text-[14px] font-medium">Your rating</div>
            {user ? (
              <YourRating a={a} />
            ) : (
              <>
                <RatingInput value={null} onChange={() => requireSignIn()} className="mt-3" />
                <p className="mt-3 text-[13px] text-muted">Sign in to rate, shelve and add a note.</p>
              </>
            )}
          </div>
          <div className="mt-4 rounded-[var(--radius-lg)] border border-line p-5">
            <div className="flex items-baseline gap-2">
              <span className="num text-[34px] font-semibold tracking-[-0.04em]">{a.avg?.toFixed(1) ?? "–"}</span>
              <span className="num text-[13px] text-muted">
                {a.ratingCount ? `from ${a.ratingCount.toLocaleString("en-US")} ratings` : "No ratings yet"}
              </span>
            </div>
            <Distribution a={a} />
          </div>
        </aside>
      )}

      {mobile && (
        <Sheet open={sheet} onOpenChange={setSheet} title="Rate this article">
          <YourRating a={a} big onSaved={() => setSheet(false)} />
        </Sheet>
      )}
    </div>
  );
}
