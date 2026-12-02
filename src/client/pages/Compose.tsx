/*
 * /new and /p/:id/edit: one form. Title, body, optional image. The image is resized in the
 * browser (longest side 1600px) and encoded as JPEG, so share cards can use it, then sent to
 * PUT /api/posts/:id/image after the post is saved.
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";

import { BODY_MAX, type PostDetail, TITLE_MAX } from "../../shared/types";
import { useUi } from "../components/actions";
import { BackHeader } from "../components/BackHeader";
import { Seo } from "../components/Seo";
import { ApiError, api, invalidate, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { Cover } from "../ui/Cover";
import { EmptyAction, Spinner } from "../ui/feedback";
import { Button, buttonClass } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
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

async function uploadImage(id: number, blob: Blob) {
  const res = await fetch(`/api/posts/${id}/image`, { method: "PUT", body: blob, headers: { "content-type": blob.type }, credentials: "same-origin" });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Couldn't upload the image.");
}

function PostForm({ initial }: { initial?: PostDetail }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [file, setFile] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(initial?.image ?? null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // The object URL is an external resource: release it when it changes or the form unmounts.
  useEffect(() => () => void (preview?.startsWith("blob:") && URL.revokeObjectURL(preview)), [preview]);

  async function pick(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("Choose an image (JPG, PNG or WebP).");
    try {
      const blob = await prepareImage(f);
      setFile(blob);
      setPreview(URL.createObjectURL(blob));
      setRemoveImage(false);
      setError(null);
    } catch {
      setError("Couldn't read that image. Try another.");
    }
  }

  async function save() {
    if (!title.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const id = initial
        ? (await api(`/posts/${initial.id}`, { method: "PATCH", json: { title, body } }), initial.id)
        : (await api<{ id: number }>("/posts", { method: "POST", json: { title, body } })).id;
      if (file) await uploadImage(id, file);
      else if (removeImage && initial?.image) await api(`/posts/${id}/image`, { method: "DELETE" });
      invalidate("/");
      navigate(`/p/${id}`, { replace: !!initial });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  }

  return (
    <form
      className="mt-6 flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div>
        <label htmlFor="title" className="mb-1.5 block text-14 font-medium">
          Title
        </label>
        <TextInput id="title" value={title} maxLength={TITLE_MAX} required onChange={(e) => setTitle(e.currentTarget.value)} placeholder="Give it a title" />
      </div>
      <div>
        <label htmlFor="body" className="mb-1.5 block text-14 font-medium">
          Body
        </label>
        <TextArea
          id="body"
          value={body}
          maxLength={BODY_MAX}
          rows={8}
          onChange={(e) => setBody(e.currentTarget.value)}
          placeholder="What is it, and why does it matter?"
        />
      </div>
      <div>
        <span className="mb-1.5 block text-14 font-medium">Image</span>
        <div className="flex items-center gap-4">
          {preview && !removeImage ? (
            <Cover src={preview} seed={title || "new"} sizes="120px" className="aspect-3/2 w-30 rounded-md" />
          ) : (
            <Cover src={null} seed={title || "new"} sizes="120px" className="aspect-3/2 w-30 rounded-md" />
          )}
          <div className="flex flex-col items-start gap-1">
            <Button size="sm" onClick={() => input.current?.click()}>
              {preview && !removeImage ? "Change image" : "Add image"}
            </Button>
            {preview && !removeImage && (
              <Button
                variant="quiet-danger"
                size="inline"
                onClick={() => {
                  setFile(null);
                  setRemoveImage(true);
                }}
              >
                Remove
              </Button>
            )}
          </div>
          {/* oxlint-disable-next-line stxcks/no-raw-controls -- hidden file picker; the visible trigger is the Button above */}
          <input ref={input} type="file" accept="image/*" hidden aria-label="Choose an image" onChange={(e) => void pick(e.currentTarget.files?.[0])} />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-13 text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2.5 max-md:grid max-md:grid-cols-2">
        <Link to={initial ? `/p/${initial.id}` : "/"} className={buttonClass("secondary", "md")}>
          Cancel
        </Link>
        <Button type="submit" variant="primary" size="md" disabled={!title.trim() || saving} aria-busy={saving}>
          {saving && <Spinner />}
          {initial ? "Save" : "Post"}
        </Button>
      </div>
    </form>
  );
}

function SignedOut() {
  const { requireSignIn } = useUi();
  return (
    <EmptyAction
      title="Sign in to post"
      action={
        <Button variant="primary" onClick={() => requireSignIn("Sign up to post")}>
          Sign in
        </Button>
      }
    />
  );
}

export function Compose() {
  const { user, loading } = useSession();
  return (
    <div className="shell max-w-shell-640 pt-safe-16 pb-12 md:pt-10">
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
    <div className="shell max-w-shell-640 pt-safe-16 pb-12 md:pt-10">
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
