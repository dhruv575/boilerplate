import type { ReactNode } from "react";
import { useNavigate } from "react-router";

import { buttonClass, Icon } from "../ui/primitives";

/**
 * Secondary-screen header: a 44px Back button (history back, else `fallback`) and the
 * page's h1. Every pushed screen (settings, edit, friends, ratings) uses this one.
 */
export function BackHeader({ title, fallback = "/account", children }: { title: ReactNode; fallback?: string; children?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Back"
        onClick={() => (history.length > 1 ? navigate(-1) : navigate(fallback))}
        className={buttonClass("ghost", "md", "-ml-3 aspect-square px-0")}
      >
        <Icon name="back" className="size-6" />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-[24px] font-semibold tracking-[-0.03em]">{title}</h1>
      {children}
    </div>
  );
}
