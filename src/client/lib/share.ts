import { notify } from "../ui/Toaster";

/**
 * Share a link the way Cosign does (packages/ui/src/web/ProfileArtifactActions.tsx):
 * the native share sheet on touch devices, otherwise copy the link. A cancelled share
 * is not an error.
 */
export async function shareLink(title: string, path: string) {
  const url = `${location.origin}${path}`;
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    notify("Link copied");
  } catch {
    notify("Couldn't copy the link", "Copy it from your address bar.");
  }
}
