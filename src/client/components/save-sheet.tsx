/*
 * "Save to a collection": the viewer's collections with a check on each that holds the post.
 * Toggles are optimistic (actions.setInCollection); a new collection is created with the post in it.
 */
import { useState } from "react";

import type { MyCollections } from "../../shared/types";
import { COLLECTION_NAME_MAX } from "../../shared/types";
import { ApiError, useQuery } from "../lib/api";
import { Spinner } from "../ui/feedback";
import { Button, cx, Icon } from "../ui/primitives";
import { Sheet } from "../ui/Sheet";
import { TextInput } from "../ui/text-input";
import { notify } from "../ui/Toaster";
import { createCollection, setInCollection } from "./actions";

export function SaveSheet({ open, onOpenChange, postId, title }: { open: boolean; onOpenChange: (o: boolean) => void; postId: number; title: string }) {
  const { data, loading } = useQuery<MyCollections>(open ? `/me/collections?post=${postId}` : null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!name.trim() || pending) return;
    setPending(true);
    setError(null);
    try {
      await createCollection(name.trim(), postId);
      setName("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't create the collection.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Save to a collection" label={`Save ${title} to a collection`}>
      <div className="mt-3 flex flex-col">
        {loading ? (
          <p className="flex items-center gap-2 py-3 text-14 text-muted">
            <Spinner /> Loading your collections
          </p>
        ) : data?.collections.length ? (
          <ul aria-label="Your collections" className="flex flex-col">
            {data.collections.map((c) => (
              <li key={c.id}>
                <Button
                  variant="row"
                  size="row"
                  aria-pressed={c.hasPost}
                  className="w-full"
                  onClick={async () => {
                    try {
                      await setInCollection(c.id, postId, !c.hasPost);
                    } catch {
                      notify("Couldn't update the collection", "Your change was undone.");
                    }
                  }}
                >
                  <span className="min-w-0 flex-1 truncate text-left">{c.name}</span>
                  <span className="num text-13 text-muted">{c.itemCount}</span>
                  <span
                    aria-hidden="true"
                    className={cx(
                      "grid size-6 shrink-0 place-items-center rounded-full border",
                      c.hasPost ? "border-transparent bg-fg text-bg" : "border-line-strong",
                    )}
                  >
                    {c.hasPost && <Icon name="check" className="size-3.5" />}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 text-14 text-muted">No collections yet. Name your first one below.</p>
        )}
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <TextInput
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={COLLECTION_NAME_MAX}
            placeholder="New collection"
            aria-label="New collection name"
            enterKeyHint="done"
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="primary" size="form" disabled={!name.trim() || pending}>
            Create
          </Button>
        </form>
        {error && (
          <p role="alert" className="mt-2 text-13 text-danger">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
