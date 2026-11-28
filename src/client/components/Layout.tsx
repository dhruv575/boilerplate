import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, useSearchParams } from "react-router";

import { signOut, useSession } from "../lib/auth";
import { useIsMobile } from "../lib/media";
import { useTheme } from "../lib/theme";
import { recoverChunk } from "../lib/version-skew";
import { Avatar, cx, Icon } from "../ui/primitives";
import { SkeletonTheme } from "../ui/skeleton";
import { Toaster } from "../ui/Toaster";
import { Badge, useFriendBadge } from "./friends";

// Sheets (UI SDK Dialog/Drawer + Better Auth) load on first use, warmed on intent.
const loadSheets = () => import("./sheets").catch(recoverChunk<typeof import("./sheets")>);
const SignInSheet = lazy(() => loadSheets().then((m) => ({ default: m.SignInSheet })));
const AddPublicationSheet = lazy(() => loadSheets().then((m) => ({ default: m.AddPublicationSheet })));

import { UiContext } from "./shelf";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 text-17 font-semibold tracking-n030" aria-label="Stxcks home">
      <span aria-hidden="true" className="grid size-18px grid-rows-3 gap-2px">
        <b className="rounded-r1_5 bg-fg" />
        <b className="w-3/4 rounded-r1_5 bg-fg" />
        <b className="w-1/2 rounded-r1_5 bg-fg" />
      </span>
      Stxcks
    </Link>
  );
}

const pill = ({ isActive }: { isActive: boolean }) =>
  cx(
    "press inline-flex h-8 items-center rounded-full px-3.5 text-13_5 font-medium whitespace-nowrap",
    isActive ? "bg-fg text-bg" : "text-muted-strong hover:text-fg",
  );

/**
 * Live search box. Typing updates /search?q= after a short debounce (replace, so
 * Back leaves search in one step). The header copy on desktop and the page copy on
 * phones are the same component.
 */
function SearchBox({ className, autoFocus = false }: { className?: string; autoFocus?: boolean }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const onSearch = pathname === "/search";
  const urlQ = onSearch ? (params.get("q") ?? "") : "";
  const [value, setValue] = useState(urlQ);
  const [lastUrlQ, setLastUrlQ] = useState(urlQ);
  // Queries this box wrote to the URL. A late echo of one ("clim" arriving while the
  // field already says "climate") must never overwrite newer typing.
  const [sent, setSent] = useState<string[]>([]);
  // Follow external URL changes (Back/Forward, suggestion taps) without an effect.
  if (urlQ !== lastUrlQ) {
    setLastUrlQ(urlQ);
    if (!sent.includes(urlQ) && urlQ !== value.trim()) setValue(urlQ);
  }
  const timer = useRef<number | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Take over focus from the tap-time proxy so the iOS keyboard stays open.
  // Anything typed into the proxy before this mounted is moved over, caret at the end.
  const go = (q: string, replace: boolean) => {
    setSent((s) => [q, ...s].slice(0, 8));
    navigate(`/search${q ? `?q=${encodeURIComponent(q)}` : ""}`, { replace });
  };
  /* oxlint-disable react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies, react/set-state-in-effect -- mount-only handoff from an external DOM node (the focus proxy); re-running on `go` identity would steal focus mid-typing (mobile-web M1). */
  useEffect(() => {
    if (!autoFocus || !input.current) return;
    const proxy = document.getElementById("search-focus-proxy") as HTMLInputElement | null;
    const el = input.current;
    if (proxy?.value) {
      const carried = proxy.value;
      proxy.value = "";
      setValue(carried); // sync from an external DOM node
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => go(carried.trim(), true), 180);
    }
    if (document.activeElement === proxy || document.activeElement === document.body) {
      el.focus({ preventScroll: true });
      requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
    }
  }, [autoFocus]);
  /* oxlint-enable react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies, react/set-state-in-effect */

  return (
    // Semantic-element rule is off (jsx-a11y/prefer-tag-over-role): the <search> element needs Safari 17+; role="search" on the form is the widely supported landmark.
    <form
      role="search"
      className={cx(
        "flex h-9 items-center gap-2 rounded-full bg-surface px-3.5 text-muted focus-within:text-fg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent",
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault();
        window.clearTimeout(timer.current);
        go(value.trim(), onSearch);
        input.current?.blur();
      }}
    >
      <Icon name="search" className="size-4 shrink-0" />
      {/* oxlint-disable-next-line stxcks/no-raw-controls -- SearchBox owns the header search field; it must stay one DOM node across ?q= updates (mobile-web M1) */}
      <input
        ref={input}
        name="q"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        // Desktop header box: focusing it from any page opens /search; this same input
        // stays mounted in the layout, so focus (and the caret) carries over.
        onFocus={() => {
          if (!onSearch) navigate("/search");
        }}
        onChange={(e) => {
          const v = e.currentTarget.value;
          setValue(v);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => go(v.trim(), onSearch), 180);
        }}
        placeholder="Search articles, writers, publications"
        aria-label="Search"
        className="h-full min-w-0 flex-1 bg-transparent text-14 text-fg outline-none placeholder:text-muted max-md:text-16 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        // oxlint-disable-next-line stxcks/no-raw-controls -- header chrome control owned by Layout (tab bar / account menu / search clear)
        <button
          type="button"
          aria-label="Clear search"
          className="-mr-2 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:text-fg max-md:size-tap"
          onClick={() => {
            setValue("");
            window.clearTimeout(timer.current);
            if (onSearch) go("", true);
            input.current?.focus();
          }}
        >
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M7 7l10 10M17 7L7 17" />
          </svg>
        </button>
      )}
    </form>
  );
}

/**
 * iOS Safari only opens the keyboard if focus() runs synchronously inside the tap.
 * Focus this always-mounted proxy input in the tap handler, then navigate; the Search
 * page input takes focus on mount and the keyboard stays up.
 */
export function openSearch(navigate: (to: string) => void) {
  document.getElementById("search-focus-proxy")?.focus({ preventScroll: true });
  navigate("/search");
}

function SearchFocusProxy() {
  return (
    // oxlint-disable-next-line stxcks/no-raw-controls -- SearchBox owns the header search field; it must stay one DOM node across ?q= updates (mobile-web M1)
    <input
      id="search-focus-proxy"
      type="search"
      aria-hidden="true"
      tabIndex={-1}
      className="pointer-events-none fixed top-0 left-0 h-px w-px text-16 opacity-0"
    />
  );
}

function AccountMenu({ onSignIn }: { onSignIn: () => void }) {
  const { user } = useSession();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const friendBadge = useFriendBadge();
  return (
    <div className="relative flex items-center gap-1">
      {/* oxlint-disable-next-line stxcks/no-raw-controls -- header chrome control owned by Layout (tab bar / account menu / search clear) */}
      <button
        type="button"
        onClick={theme.toggle}
        aria-label={theme.resolved === "dark" ? "Use light theme" : "Use dark theme"}
        className="press grid size-9 place-items-center rounded-full text-muted-strong hover:bg-surface hover:text-fg"
      >
        <Icon name={theme.resolved === "dark" ? "sun" : "moon"} className="size-18px" />
      </button>
      {user ? (
        <>
          {/* oxlint-disable-next-line stxcks/no-raw-controls -- header chrome control owned by Layout (tab bar / account menu / search clear) */}
          <button type="button" className="press relative rounded-full" aria-label="Account" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Avatar name={user.name} src={user.image} />
            <Badge n={friendBadge} className="absolute -top-1.5 -right-2" />
          </button>
          {open && (
            // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- delegation only, to close the menu after an item (a real link/button with its own keyboard handling) is chosen.
            <div className="absolute top-11 right-0 z-30 w-48 rounded-lg border border-line bg-bg p-1 text-14 shadow-dialog" onClick={() => setOpen(false)}>
              <Link to="/account" className="block rounded-sm px-3 py-2 hover:bg-surface">
                Your account
              </Link>
              {user.handle && (
                <Link to={`/u/${user.handle}`} className="block rounded-sm px-3 py-2 hover:bg-surface">
                  Public profile
                </Link>
              )}
              <Link to="/friends" className="flex items-center justify-between rounded-sm px-3 py-2 hover:bg-surface">
                Friends <Badge n={friendBadge} />
              </Link>
              <Link to="/account/edit" className="block rounded-sm px-3 py-2 hover:bg-surface">
                Edit profile
              </Link>
              <Link to="/me" className="block rounded-sm px-3 py-2 hover:bg-surface">
                Shelves
              </Link>
              {/* oxlint-disable-next-line stxcks/no-raw-controls -- header chrome control owned by Layout (tab bar / account menu / search clear) */}
              <button type="button" onClick={() => void signOut()} className="block w-full rounded-sm px-3 py-2 text-left hover:bg-surface">
                Sign out
              </button>
            </div>
          )}
        </>
      ) : (
        // oxlint-disable-next-line stxcks/no-raw-controls -- header chrome control owned by Layout (tab bar / account menu / search clear)
        <button
          type="button"
          onClick={onSignIn}
          onMouseEnter={() => void loadSheets()}
          onFocus={() => void loadSheets()}
          className="press h-8 rounded-full bg-fg px-3.5 text-13_5 font-medium text-bg"
        >
          Sign in
        </button>
      )}
    </div>
  );
}

function TabBar() {
  const friendBadge = useFriendBadge();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Native tab bars: tapping the tab you're on scrolls it back to the top.
  const retap = (to: string) => (e: React.MouseEvent) => {
    if (pathname !== to) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const item = ({ isActive }: { isActive: boolean }) => cx("flex min-h-tap flex-col items-center gap-1 text-11", isActive ? "text-fg" : "text-muted");
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-bg pt-2.5 pb-safe-10 md:hidden">
      <NavLink to="/" end className={item} onClick={retap("/")}>
        <Icon name="home" />
        Discover
      </NavLink>
      <NavLink
        to="/search"
        className={item}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          openSearch(navigate);
        }}
      >
        <Icon name="search" />
        Search
      </NavLink>
      <NavLink to="/me" className={item} onClick={retap("/me")}>
        <Icon name="shelf" />
        Shelves
      </NavLink>
      <NavLink to="/account" className={item} onClick={retap("/account")}>
        <span className="relative">
          <Icon name="me" />
          <Badge n={friendBadge} className="absolute -top-1 -right-2.5" />
        </span>
        Me
      </NavLink>
    </nav>
  );
}

export function Layout() {
  const { user } = useSession();
  const { pathname: layoutPath } = useLocation();
  const onSearchPage = layoutPath === "/search";
  const mobile = useIsMobile();
  const [signIn, setSignInState] = useState(false);
  const [addPub, setAddPubState] = useState(false);
  // Keep a sheet mounted after first open so its exit animation can run.
  const [signInMounted, setSignInMounted] = useState(false);
  const [addPubMounted, setAddPubMounted] = useState(false);
  const setSignIn = useCallback((o: boolean) => {
    if (o) setSignInMounted(true);
    setSignInState(o);
  }, []);
  const setAddPub = useCallback((o: boolean) => {
    if (o) setAddPubMounted(true);
    setAddPubState(o);
  }, []);

  const focused = useLocation().pathname.startsWith("/welcome");
  const [signInReason, setSignInReason] = useState<string | undefined>();
  const requireSignIn = useCallback(
    (reason?: string) => {
      if (user) return true;
      setSignInReason(reason);
      setSignIn(true);
      return false;
    },
    [user, setSignIn],
  );
  const ui = useMemo(
    () => ({ requireSignIn, openAddPublication: () => (requireSignIn("Sign up to add a publication") ? setAddPub(true) : undefined) }),
    [requireSignIn, setAddPub],
  );

  return (
    <UiContext.Provider value={ui}>
      <SkeletonTheme>
        <header className="sticky top-0 z-20 border-b border-line bg-bg max-md:hidden">
          <div className="shell flex h-header items-center gap-5">
            <Logo />
            <nav aria-label="Primary" className="flex gap-1">
              <NavLink to="/" end className={pill}>
                Discover
              </NavLink>
              <NavLink to="/me" className={pill}>
                Shelves
              </NavLink>
              <NavLink to="/following" className={pill}>
                Following
              </NavLink>
            </nav>
            {/* Desktop: landing on /search (typed URL, Back) puts the caret in the header box. */}
            <SearchBox autoFocus={onSearchPage && !mobile} className="ml-auto w-full max-w-420px" />
            <AccountMenu
              onSignIn={() => {
                setSignInReason(undefined);
                setSignIn(true);
              }}
            />
          </div>
        </header>
        {/* Bottom clearance for the fixed tab bar is a constant (tab bar + the largest home-indicator inset),
            never env(safe-area-inset-bottom): Chrome on iOS flips that inset between 0 and 34px as its bottom
            toolbar shows and hides at the end of the page, which changed the document height there and made
            the page jump (mobile-web skill, "Static document height"). */}
        <main className={focused ? "" : "pb-tabbar-clear md:pb-10"}>
          <Outlet />
        </main>
        {/* Onboarding is a focused, full-screen flow on phones. */}
        {!focused && <TabBar />}
        <SearchFocusProxy />
        <Toaster />
        <Suspense fallback={null}>
          {(signIn || signInMounted) && <SignInSheet open={signIn} onOpenChange={setSignIn} reason={signInReason} />}
          {(addPub || addPubMounted) && <AddPublicationSheet open={addPub} onOpenChange={setAddPub} />}
        </Suspense>
        <ScrollRestoration />
      </SkeletonTheme>
    </UiContext.Provider>
  );
}

export { SearchBox };
