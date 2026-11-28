import { useSyncExternalStore } from "react";

/**
 * Phone layout breakpoint (matches Tailwind's `md` boundary used for sheets vs dialogs).
 * Lives apart from ui/Sheet so importing it doesn't pull the UI SDK drawer/dialog into the
 * main bundle.
 */
export const MOBILE = "(max-width: 720px)";

export function useIsMobile() {
  return useSyncExternalStore(
    (l) => {
      const mq = matchMedia(MOBILE);
      mq.addEventListener("change", l);
      return () => mq.removeEventListener("change", l);
    },
    () => matchMedia(MOBILE).matches,
    () => false,
  );
}
