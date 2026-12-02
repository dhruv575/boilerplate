/*
 * /new and /p/:id/edit: the editor. Title, subtitle, cover image and a Markdown body with a
 * live preview (side by side on desktop, a Write | Preview switch on phones). Save as a draft,
 * publish now, or schedule (the cron publishes it at that time). The cover is resized in the
 * browser (longest side 1600px, JPEG so share cards can use it) and sent to
 * PUT /api/posts/:id/cover after the post is saved.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";

import { renderMarkdown } from "../../shared/markdown";
import { BODY_MAX, type PostDetail, SUBTITLE_MAX, TITLE_MAX } from "../../shared/types";
import { useUi } from "../components/actions";
import { BackHeader } from "../components/BackHeader";
import { Seo } from "../components/Seo";
import { ApiError, api, invalidate, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { Cover } from "../ui/Cover";
import { EmptyAction, Spinner } from "../ui/feedback";
import { Button } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { Segmented } from "../ui/tabs";
import { TextArea, TextInput } from "../ui/text-input";

const MAX_SIDE = 1600;
const MAX_UPLOAD = 2 * 1024 * 1024;

async function prepareImage(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
      if (blob && blob.size <= MAX_UPLOAD) return blob;
    }
    throw new Error("Image too large after resizing.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadCover(id: number, blob: Blob) {
  const res = await fetch(`/api/posts/${id}/cover`, { method: "PUT", body: blob, headers: { "content-type": blob.type }, credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Couldn't upload the image.");
}

/** "2026-12-03T09:00" in the visitor's time zone <-> ms. */
const toLocalInput = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};

const HINT = "Markdown: ## heading, **bold**, *italic*, [link](https://…), > quote, - list, ``` code ```";

type Action = "draft" | "publish" | "update";

function PostForm({ initial }: { initial?: PostDetail }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [file, setFile] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(initial?.cover ?? null);
  const [removeCover, setRemoveCover] = useState(false);
  const [schedule, setSchedule] = useState(initial?.status === "scheduled");
  const [at, setAt] = useState(() => toLocalInput(initial?.status === "scheduled" && initial.publishedAt ? initial.publishedAt : Date.now() + 86_400_000));
  const [pane, setPane] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const published = initial?.status === "published";
  const html = useMemo(() => renderMarkdown(body), [body]);
  // The object URL is an external resource: release it when it changes or the form unmounts.
  useEffect(() => () => void (preview?.startsWith("blob:") && URL.revokeObjectURL(preview)), [preview]);

  async function pick(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("Choose an image (JPG, PNG or WebP).");
    try {
      const blob = await prepareImage(f);
      setFile(blob);
      setPreview(URL.createObjectURL(blob));
      setRemoveCover(false);
      setError(null);
    } catch {
      setError("Couldn't read that image. Try another.");
    }
  }

  async function save(action: Action) {
    if (!title.trim() || busy) return;
    let when: number | undefined;
    if (action === "publish" && schedule) {
      when = new Date(at).getTime();
      if (!Number.isFinite(when) || when <= Date.now() + 60_000) return setError("Pick a time in the future to schedule it.");
    }
    setBusy(action);
    setError(null);
    try {
      const json = { title, subtitle, body };
      const id = initial
        ? (await api(`/posts/${initial.id}`, { method: "PATCH", json }), initial.id)
        : (await api<{ id: number }>("/posts", { method: "POST", json })).id;
      if (file) await uploadCover(id, file);
      else if (removeCover && initial?.cover) await api(`/posts/${id}/cover`, { method: "DELETE" });
      if (action === "publish") await api(`/posts/${id}/publish`, { method: "POST", json: when ? { at: when } : {} });
      invalidate("/");
      navigate(action === "draft" ? "/me" : `/p/${id}`, { replace: !!initial });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save. Try again.");
      setBusy(null);
    }
  }

  const hasCover = !!preview && !removeCover;

  return (
    <form
      className="mt-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save(published ? "update" : "publish");
      }}
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="title" className="mb-1.5 block text-14 font-medium">
            Title
          </label>
          <TextInput
            id="title"
            value={title}
            maxLength={TITLE_MAX}
            required
            onChange={(e) => setTitle(e.currentTarget.value)}
            placeholder="A title worth clicking"
          />
        </div>
        <div>
          <label htmlFor="subtitle" className="mb-1.5 block text-14 font-medium">
            Subtitle <span className="font-normal text-muted">(optional)</span>
          </label>
          <TextInput
            id="subtitle"
            value={subtitle}
            maxLength={SUBTITLE_MAX}
            onChange={(e) => setSubtitle(e.currentTarget.value)}
            placeholder="One sentence on what it's about"
          />
        </div>
        <div>
          <span className="mb-1.5 block text-14 font-medium">Cover image</span>
          <div className="flex items-center gap-4">
            <Cover src={hasCover ? preview : null} seed={title || "new"} sizes="160px" className="aspect-2/1 w-40 rounded-md" />
            <div className="flex flex-col items-start gap-1">
              <Button size="sm" onClick={() => input.current?.click()}>
                {hasCover ? "Change image" : "Add image"}
              </Button>
              {hasCover && (
                <Button
                  variant="quiet-danger"
                  size="inline"
                  onClick={() => {
                    setFile(null);
                    setRemoveCover(true);
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
            {/* oxlint-disable-next-line app/no-raw-controls -- hidden file picker; the visible trigger is the Button above */}
            <input ref={input} type="file" accept="image/*" hidden aria-label="Choose a cover image" onChange={(e) => void pick(e.currentTarget.files?.[0])} />
          </div>
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor="body" className="text-14 font-medium">
            Body
          </label>
          <Segmented<"write" | "preview">
            label="Editor view"
            className="md:hidden"
            value={pane}
            onChange={(v) => v && setPane(v)}
            options={[
              { value: "write", label: "Write" },
              { value: "preview", label: "Preview" },
            ]}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className={pane === "preview" ? "max-md:hidden" : undefined}>
            <TextArea
              id="body"
              value={body}
              maxLength={BODY_MAX}
              rows={22}
              variant="editor"
              onChange={(e) => setBody(e.currentTarget.value)}
              placeholder="Start writing. Markdown works: ## for headings, **bold**, *italic*, - lists, > quotes."
            />
            <p className="mt-1.5 text-12_5 text-muted">{HINT}</p>
          </div>
          <div className={pane === "write" ? "max-md:hidden" : undefined}>
            <div aria-label="Preview" className="editor-preview rounded-md border border-line p-5">
              {body.trim() ? (
                // oxlint-disable-next-line react/no-danger -- renderMarkdown escapes all text and emits only known tags (src/shared/markdown.ts)
                <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
              ) : (
                <p className="text-14 text-muted">The preview shows here as you write.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {!published && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="flex min-h-tap cursor-pointer items-center gap-2 text-14 md:min-h-8">
            {/* oxlint-disable-next-line app/no-raw-controls -- a plain checkbox with its label; the UI kit has no checkbox */}
            <input type="checkbox" className="size-4 accent-fg" checked={schedule} onChange={(e) => setSchedule(e.currentTarget.checked)} />
            Schedule for later
          </label>
          {schedule && <TextInput type="datetime-local" aria-label="Publish at" value={at} onChange={(e) => setAt(e.currentTarget.value)} className="w-auto" />}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 text-13 text-danger">
          {error}
        </p>
      )}
      <div className="mt-6 flex gap-2.5 max-md:grid max-md:grid-cols-2">
        {published ? (
          <Button type="submit" variant="primary" size="md" disabled={!title.trim() || !!busy} aria-busy={busy === "update"}>
            {busy === "update" && <Spinner />}
            Save changes
          </Button>
        ) : (
          <>
            <Button size="md" disabled={!title.trim() || !!busy} aria-busy={busy === "draft"} onClick={() => void save("draft")}>
              {busy === "draft" && <Spinner />}
              Save draft
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={!title.trim() || !!busy} aria-busy={busy === "publish"}>
              {busy === "publish" && <Spinner />}
              {schedule ? "Schedule" : "Publish"}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

function SignedOut() {
  const { requireSignIn } = useUi();
  return (
    <EmptyAction
      title="Sign in to write"
      body="Drafts, publishing and your own page come with a free account."
      action={
        <Button variant="primary" onClick={() => requireSignIn("Sign up to write")}>
          Sign in
        </Button>
      }
    />
  );
}

export function Compose() {
  const { user, loading } = useSession();
  return (
    <div className="shell max-w-shell-1100 pt-safe-16 pb-12 md:pt-10">
      <Seo title="New post" index={false} />
      <BackHeader title="New post" fallback="/" />
      {loading ? null : user ? <PostForm /> : <SignedOut />}
    </div>
  );
}

export function EditPost() {
  const { id } = useParams();
  const { data, loading, error } = useQuery<PostDetail>(`/posts/${id}`);
  if (data && !data.isOwner) return <Navigate to={`/p/${data.id}`} replace />;
  return (
    <div className="shell max-w-shell-1100 pt-safe-16 pb-12 md:pt-10">
      <Seo title="Edit post" index={false} />
      <BackHeader title="Edit post" fallback={`/p/${id}`} />
      {error ? (
        <EmptyAction title="Post not found" />
      ) : loading || !data ? (
        <MeasuredSkeleton label="Loading post">
          <PostForm />
        </MeasuredSkeleton>
      ) : (
        <PostForm key={data.id} initial={data} />
      )}
    </div>
  );
}
