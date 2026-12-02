import { Button } from "../ui/primitives";
import { notify } from "../ui/Toaster";
import { setFollow, useUi } from "./actions";

/** Follow / Following toggle. State comes from the cache, so every copy on screen flips together. */
export function FollowButton({ handle, following, size = "sm" }: { handle: string; following: boolean; size?: "sm" | "md" }) {
  const { requireSignIn } = useUi();
  return (
    <Button
      size={size}
      variant={following ? "secondary" : size === "md" ? "primary" : "secondary"}
      aria-pressed={following}
      onClick={async () => {
        if (!requireSignIn("Sign up to follow people")) return;
        try {
          await setFollow(handle, !following);
        } catch {
          notify("Couldn't update follow", "Your change was undone.");
        }
      }}
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
}
