/*
 * /p/:id: the reading view. Title, subtitle, byline (author, follow, date, reading time),
 * cover, the body (HTML rendered and sanitized on the server, styled by `.prose` in app.css),
 * then like, share, and flat comments. Drafts and scheduled posts are visible to their author
 * only, with a banner saying so.
 */
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { COMMENT_MAX, type Comment, type PostDetail } from "../../shared/types";
import { setLike, useUi } from "../components/actions";
import { FollowButton } from "../components/FollowButton";
import { AuthorName, PrefetchLink } from "../components/posts";
import { SAMPLE_DETAIL } from "../components/samples";
import { Seo } from "../components/Seo";
import { ApiError, api, invalidate, patchCache, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { clock, compact, longDate, relativeDate } from "../lib/format";
import { shareLink } from "../lib/share";
import { Cover } from "../ui/Cover";
import { EmptyAction, Spinner } from "../ui/feedback";
import { Ticker } from "../ui/motion";
import { Avatar, Button, buttonClass, HeartIcon, Icon, Sep } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { TextArea } from "../ui/text-input";
import { notify } from "../ui/Toaster";

function Byline({ a }: { a: PostDetail }) {
  return (
    <div className="mt-6 flex items-center gap-3">
      <Avatar name={a.author.name} src={a.author.image} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-14_5">
          <AuthorName a={a.author} className="truncate font-medium hover:underline" />
        </div>
        <div className="mt-0.5 flex flex-wrap items-center text-13 text-muted">
          <span suppressHydrationWarning>{a.publishedAt ? longDate(a.publishedAt) : "Not published"}</span>
          <Sep />
          <span>{a.readingMinutes} min read</span>
        </div>
      </div>
      {!a.isOwner && a.author.handle && <FollowButton handle={a.author.handle} following={a.followingAuthor} />}
    </div>
  );
}

function StatusBanner({ a }: { a: PostDetail }) {
  if (a.status === "published") return null;
  return (
    <p role="status" suppressHydrationWarning className="mb-6 rounded-md bg-surface px-4 py-3 text-14 text-muted-strong">
      {a.status === "draft"
        ? "This is a draft. Only you can see it."
        : `Scheduled for ${longDate(a.publishedAt ?? 0)}, ${clock(a.publishedAt ?? 0)}. Only you can see it until then.`}
    </p>
  );
}

function LikeButton({ a }: { a: PostDetail }) {
  const { requireSignIn } = useUi();
  return (
    <Button
      size="md"
      aria-pressed={a.liked}
      disabled={a.status !== "published"}
      onClick={async () => {
        if (!requireSignIn("Sign up to like this")) return;
        try {
          await setLike(a.id, !a.liked);
        } catch {
          notify("Couldn't save your like", "Your change was undone.");
        }
      }}
    >
      <HeartIcon filled={a.liked} className="size-4.5" />
      <span className="sr-only">{a.liked ? "Unlike" : "Like"}</span>
      <span className="num">
        <Ticker value={a.likeCount} />
      </span>
    </Button>
  );
}

function PostSkeleton() {
  const a = SAMPLE_DETAIL;
  return (
    <MeasuredSkeleton label="Loading post">
      <article className="shell max-w-shell-720 pt-10 max-md:pt-safe-16">
        <h1 data-testid="post-head" className="text-40 leading-110 font-semibold tracking-n040 text-balance max-md:text-30">
          {a.title}
        </h1>
        <p className="mt-3 text-20 leading-140 text-muted-strong max-md:text-18">{a.subtitle}</p>
        <Byline a={a} />
        {/* oxlint-disable-next-line react/no-danger -- inert sample markup, no user content */}
        <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: a.html }} />
      </article>
    </MeasuredSkeleton>
  );
}

export function Post() {
  const { id } = useParams();
  const { data: a, loading, error } = useQuery<PostDetail>(`/posts/${id}`);
  const navigate = useNavigate();

  if (loading) return <PostSkeleton />;
  if (error || !a)
    return (
      <div className="shell pt-12">
        <Seo title="Post not found" index={false} />
        <EmptyAction
          title="Post not found"
          body="It may have been unpublished or deleted."
          action={
            <Link to="/" className={buttonClass("primary", "md")}>
              Back to home
            </Link>
          }
        />
      </div>
    );

  return (
    <div className="pb-12">
      <Seo
        title={`${a.title} | ${a.author.name}`}
        description={a.subtitle || a.excerpt || `${a.title}, by ${a.author.name}.`}
        path={`/p/${a.id}`}
        index={a.status === "published"}
      />
      <article className="shell max-w-shell-720 pt-10 max-md:pt-safe-16">
        <StatusBanner a={a} />
        <h1 data-testid="post-head" className="text-40 leading-110 font-semibold tracking-n040 text-balance max-md:text-30">
          {a.title}
        </h1>
        {a.subtitle && <p className="mt-3 text-20 leading-140 text-muted-strong max-md:text-18">{a.subtitle}</p>}
        <Byline a={a} />
        {a.cover && <Cover priority sizes="(max-width: 767px) 100vw, 720px" src={a.cover} seed={a.title} className="mt-8 aspect-2/1 w-full rounded-lg" />}
        {/* Sanitized on the server: src/shared/markdown.ts escapes all text and emits only known tags. */}
        {/* oxlint-disable-next-line react/no-danger -- server-rendered, sanitized Markdown (PostDetail.html) */}
        <div className="prose mt-8" data-testid="post-body" dangerouslySetInnerHTML={{ __html: a.html }} />

        <div data-testid="post-actions" className="mt-10 flex items-center gap-2 border-y border-line py-3">
          <LikeButton a={a} />
          <a href="#comments" className={buttonClass("ghost", "md")}>
            <Icon name="comment" className="size-4.5" />
            <span className="num">{compact(a.commentCount)}</span>
            <span className="sr-only">comments</span>
          </a>
          <Button variant="ghost" size="md" className="ml-auto" aria-label="Share" onClick={() => shareLink(a.title, `/p/${a.id}`)}>
            <Icon name="share" className="size-4" />
          </Button>
        </div>

        {a.isOwner && <OwnerTools a={a} onDeleted={() => navigate("/me", { replace: true })} />}

        <Comments a={a} />
      </article>
    </div>
  );
}

/** Author-only: Edit, Unpublish and a two-step Delete. */
function OwnerTools({ a, onDeleted }: { a: PostDetail; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <PrefetchLink to={`/p/${a.id}/edit`} data={`/posts/${a.id}`} className={buttonClass("secondary", "md")}>
        Edit
      </PrefetchLink>
      {a.status !== "draft" && (
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/posts/${a.id}/unpublish`, { method: "POST" });
              invalidate("/");
            } catch {
              notify("Couldn't unpublish the post");
            } finally {
              setBusy(false);
            }
          }}
        >
          Unpublish
        </Button>
      )}
      <Button
        variant={confirm ? "danger" : "secondary"}
        disabled={busy}
        onClick={async () => {
          if (!confirm) return setConfirm(true);
          setBusy(true);
          try {
            await api(`/posts/${a.id}`, { method: "DELETE" });
            invalidate("/");
            onDeleted();
          } catch {
            setBusy(false);
            notify("Couldn't delete the post");
          }
        }}
      >
        {confirm ? "Delete for good" : "Delete"}
      </Button>
    </div>
  );
}

function CommentRow({ c, postId }: { c: Comment; postId: number }) {
  const key = `/posts/${postId}`;
  async function remove() {
    const rollback = patchCache((k, d) =>
      k === key
        ? { ...(d as PostDetail), comments: (d as PostDetail).comments.filter((x) => x.id !== c.id), commentCount: (d as PostDetail).commentCount - 1 }
        : d,
    );
    try {
      await api(`/posts/${postId}/comments/${c.id}`, { method: "DELETE" });
      invalidate("/feed", { refetch: false });
    } catch {
      rollback();
      notify("Couldn't delete the comment", "Your change was undone.");
    }
  }
  return (
    <li className="border-b border-line py-4 last:border-b-0">
      <div className="mb-1.5 flex items-center gap-2 text-13">
        <Avatar name={c.user.name} src={c.user.image} size={24} />
        <AuthorName a={c.user} className="font-medium hover:underline" />
        <span className="text-muted" suppressHydrationWarning>
          <Sep className="ml-0" />
          {relativeDate(c.createdAt)}
        </span>
        {c.canDelete && (
          <Button variant="quiet-danger" size="inline" className="ml-auto" onClick={() => void remove()}>
            Delete
          </Button>
        )}
      </div>
      <p className="text-15 leading-160 whitespace-pre-line">{c.body}</p>
    </li>
  );
}

function Comments({ a }: { a: PostDetail }) {
  const { user } = useSession();
  const { requireSignIn } = useUi();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = `/posts/${a.id}`;

  async function submit() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      const c = await api<Comment>(`${key}/comments`, { method: "POST", json: { body } });
      patchCache((k, d) =>
        k === key ? { ...(d as PostDetail), comments: [...(d as PostDetail).comments, c], commentCount: (d as PostDetail).commentCount + 1 } : d,
      );
      setText("");
      invalidate("/feed", { refetch: false });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't post your comment. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="comments" aria-labelledby="comments-title" className="mt-10 scroll-mt-24">
      <h2 id="comments-title" className="text-20 font-semibold tracking-n030">
        Comments{a.commentCount > 0 && <span className="num ml-2 text-muted">{a.commentCount}</span>}
      </h2>
      {a.status === "published" &&
        (user ? (
          <form
            className="mt-4 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <TextArea
              aria-label="Write a comment"
              rows={3}
              value={text}
              maxLength={COMMENT_MAX}
              placeholder="Add a comment"
              onChange={(e) => setText(e.currentTarget.value)}
            />
            {error && (
              <p role="alert" className="text-13 text-danger">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={!text.trim() || busy} aria-busy={busy}>
                {busy && <Spinner />}
                Comment
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-3 flex items-center gap-3 text-14 text-muted">
            <Button size="sm" onClick={() => requireSignIn("Sign up to comment")}>
              Sign in to comment
            </Button>
          </div>
        ))}
      {a.comments.length ? (
        <ul className="mt-4">
          {a.comments.map((c) => (
            <CommentRow key={c.id} c={c} postId={a.id} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-14 text-muted">No comments yet.</p>
      )}
    </section>
  );
}
