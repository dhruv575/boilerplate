import { useState } from "react";
import { api, invalidate } from "../lib/api";
import { notify } from "../ui/Toaster";
import { Button } from "../ui/primitives";
import { useUi } from "./shelf";

export function FollowButton({ slug, following, size = "sm" }: { slug: string; following: boolean; size?: "sm" | "md" }) {
  const { requireSignIn } = useUi();
  const [on, setOn] = useState(following);
  return (
    <Button
      size={size}
      variant={on ? "secondary" : size === "md" ? "primary" : "secondary"}
      aria-pressed={on}
      onClick={async () => {
        if (!requireSignIn("Sign up to follow publications")) return;
        const next = !on;
        setOn(next);
        try {
          await api(`/publications/${slug}/follow`, { method: next ? "PUT" : "DELETE" });
          invalidate("/");
        } catch {
          setOn(!next);
          notify("Couldn't update follow");
        }
      }}
    >
      {on ? "Following" : "Follow"}
    </Button>
  );
}
