/*
 * Component registry for the design canvas sheet (dev only): every component exported from
 * src/client/ui and src/client/components, each in its variants, sizes and states. Forced
 * interaction states use `pseudo` (see pseudo.ts). A component that can't be shown in
 * isolation has `skip` with where to see it instead (usually a board frame).
 *
 * `bun run check` (scripts/check-canvas.ts) fails when an exported component, or a component
 * in the ui skill's inventory table, has no entry here. Add the entry with the component.
 */
import { type ReactNode, useState } from "react";

import type { ArticleDetail, FriendState, RatedCard } from "../../shared/types";
import {
  ArticleLink,
  ArticleRow,
  ArticleRowSkeleton,
  ArticleTile,
  ArticleTileSkeleton,
  Highlight,
  PrefetchLink,
  PubLink,
  PubMark,
  PubRow,
  PubRowSkeleton,
  RatedRow,
  RatedRowSkeleton,
} from "../components/articles";
import { AvatarEditor } from "../components/avatar-editor";
import { BackHeader } from "../components/BackHeader";
import { FollowButton } from "../components/FollowButton";
import { Badge, FriendButton, PersonRow } from "../components/friends";
import { Logo } from "../components/Layout";
import { CompletenessCard, ProfileHeader, profileStats, SignUpCard } from "../components/profile";
import { RateFlow, SheetEntityTitle } from "../components/rate-flow";
import { AddPublicationSheet, SignInSheet } from "../components/sheets";
import { Cover, GeneratedCover } from "../ui/Cover";
import { DrawnCheck, EmptyAction, Spinner } from "../ui/feedback";
import { Ticker } from "../ui/motion";
import { Avatar, AvgStars, Button, Icon, Sep, StarIcon, StarRow } from "../ui/primitives";
import { Sheet } from "../ui/Sheet";
import { MeasuredSkeleton, SkeletonBlock } from "../ui/skeleton";
import { StarPicker } from "../ui/stars";
import { PillTabs, Segmented } from "../ui/tabs";
import { PrefixInput, TextArea, TextInput } from "../ui/text-input";
import { notify } from "../ui/Toaster";
import { ARTICLES, PUBS } from "./fixtures";

export type Pseudo = "hover" | "focus" | "active";
export interface Variant {
  label: string;
  pseudo?: Pseudo;
  render: () => ReactNode;
}
export type Entry =
  | { name: string; file: string; group: "ui" | "components"; variants: Variant[] }
  | { name: string; file: string; group: "ui" | "components"; skip: string };

const A = ARTICLES[0]!;
const NO_COVER = ARTICLES[1]!;
const FRESH = { ...ARTICLES[2]!, publishedAt: Date.now() - 3_600_000 };
const UNRATED = { ...ARTICLES[4]!, avg: null, ratingCount: 0 };
const RATED: RatedCard = { ...A, theirStars: 4, theirNote: "Clear and specific. The second half earns the headline.", ratedAt: Date.now() };
const DETAIL: ArticleDetail = { ...A, distribution: [1, 2, 5, 11, 7], notes: [], myNote: null, friendRatings: [] };
const PERSON = { name: "Maya Ortiz", handle: "maya", image: null };
const ME = {
  user: { name: "Alex Reader", handle: "alex", image: null, bio: "Reads about cities, money and food." },
  counts: { read: 41, want: 6, ratings: 37, notes: 12, following: 9, friends: 14 },
};
const HUE = 200; // sample photo: flat person shape (data URI, no network)
const PHOTO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><rect width='120' height='120' fill='hsl(${HUE} 50% 45%)'/><circle cx='60' cy='48' r='22' fill='hsl(${HUE} 40% 85%)'/><rect x='24' y='78' width='72' height='40' rx='20' fill='hsl(${HUE} 40% 85%)'/></svg>`)}`;

const VARIANTS = ["primary", "secondary", "ghost", "accent", "danger", "quiet", "quiet-danger"] as const;
const SIZES = ["sm", "md", "lg", "sheet", "form", "hero", "action", "inline"] as const;
const ICONS = ["search", "home", "shelf", "me", "plus", "sun", "moon", "arrow", "check", "chevron", "back", "settings", "share", "close"] as const;
const FRIEND_STATES: FriendState[] = ["none", "outgoing", "incoming", "friends", "self"];

const row = (children: ReactNode) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

/* Stateful demos (module scope: stable components). */
function StarPickerDemo({ initial }: { initial: number | null }) {
  const [v, setV] = useState(initial);
  return <StarPicker value={v} onChange={setV} />;
}
function SegmentedDemo({ initial }: { initial: "want" | "read" | "shelved" | null }) {
  const [v, setV] = useState(initial);
  return (
    <Segmented
      label="Shelf"
      value={v}
      onChange={setV}
      options={[
        { value: "want", label: "Want" },
        { value: "read", label: "Read" },
        { value: "shelved", label: "Shelved" },
      ]}
    />
  );
}
function PillTabsDemo() {
  const [v, setV] = useState<"all" | "read" | "want">("all");
  return (
    <PillTabs
      label="Filter"
      value={v}
      onChange={setV}
      options={[
        { value: "all", label: "All" },
        { value: "read", label: "Read" },
        { value: "want", label: "Want" },
      ]}
    />
  );
}
function SheetDemo({ card }: { card: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{card ? "Open card sheet" : "Open drawer sheet"}</Button>
      <Sheet open={open} onOpenChange={setOpen} card={card} title={card ? "Note" : "Add publication"}>
        <p className="text-15 text-muted">Sheet content sits straight on the surface.</p>
      </Sheet>
    </>
  );
}
function OpenDemo({ label, sheet }: { label: string; sheet: (open: boolean, set: (o: boolean) => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      {open && sheet(open, setOpen)}
    </>
  );
}
function TickerDemo() {
  const [n, setN] = useState(4.2);
  return row(
    <>
      <span className="text-22 font-semibold">
        <Ticker value={n} decimals={1} />
      </span>
      <Button size="sm" onClick={() => setN((x) => Math.round((x + 0.3) * 10) / 10)}>
        Tick
      </Button>
    </>,
  );
}

export const REGISTRY: Entry[] = [
  /* ---------- ui/ ---------- */
  {
    name: "Button",
    file: "ui/primitives.tsx",
    group: "ui",
    variants: [
      ...VARIANTS.map((v) => ({ label: `variant ${v}`, render: () => <Button variant={v}>Save for later</Button> })),
      ...SIZES.map((s) => ({ label: `size ${s}`, render: () => <Button size={s}>Rate</Button> })),
      {
        label: "size icon",
        render: () => (
          <Button size="icon" aria-label="Share">
            <Icon name="share" className="size-5" />
          </Button>
        ),
      },
      {
        label: "hover",
        pseudo: "hover",
        render: () =>
          row(
            VARIANTS.map((v) => (
              <Button key={v} variant={v}>
                {v}
              </Button>
            )),
          ),
      },
      {
        label: "focus",
        pseudo: "focus",
        render: () =>
          row(
            VARIANTS.map((v) => (
              <Button key={v} variant={v}>
                {v}
              </Button>
            )),
          ),
      },
      { label: "pressed", pseudo: "active", render: () => <Button variant="primary">Rate</Button> },
      {
        label: "disabled",
        render: () =>
          row(
            VARIANTS.map((v) => (
              <Button key={v} variant={v} disabled>
                {v}
              </Button>
            )),
          ),
      },
      {
        label: "loading",
        render: () => (
          <Button variant="primary" disabled>
            <Spinner /> Saving
          </Button>
        ),
      },
    ],
  },
  { name: "Icon", file: "ui/primitives.tsx", group: "ui", variants: [{ label: "all names", render: () => row(ICONS.map((n) => <Icon key={n} name={n} />)) }] },
  {
    name: "Sep",
    file: "ui/primitives.tsx",
    group: "ui",
    variants: [
      {
        label: "metadata line",
        render: () => (
          <span className="text-13 text-muted">
            The Long Read
            <Sep />
            2d
            <Sep />
            4.2
          </span>
        ),
      },
    ],
  },
  {
    name: "StarIcon",
    file: "ui/primitives.tsx",
    group: "ui",
    variants: [
      { label: "filled", render: () => <StarIcon /> },
      { label: "outline", render: () => <StarIcon filled={false} /> },
    ],
  },
  {
    name: "AvgStars",
    file: "ui/primitives.tsx",
    group: "ui",
    variants: [
      { label: "average", render: () => <AvgStars avg={4.2} count={18} /> },
      { label: "no ratings (renders nothing)", render: () => <AvgStars avg={null} /> },
    ],
  },
  {
    name: "StarRow",
    file: "ui/primitives.tsx",
    group: "ui",
    variants: [0, 1, 3, 5].map((v) => ({ label: `${v} stars`, render: () => <StarRow value={v} /> })),
  },
  {
    name: "Avatar",
    file: "ui/primitives.tsx",
    group: "ui",
    variants: [
      { label: "generated, sizes", render: () => row([24, 30, 44, 76].map((s) => <Avatar key={s} name="Maya Ortiz" size={s} />)) },
      { label: "photo", render: () => <Avatar name="Maya Ortiz" src={PHOTO} size={44} /> },
    ],
  },
  {
    name: "Cover",
    file: "ui/Cover.tsx",
    group: "ui",
    variants: [
      { label: "image", render: () => <Cover src={A.cover} seed={A.publication.name} className="h-24 w-36 rounded-md" /> },
      { label: "no image (generated)", render: () => <Cover src={null} seed="Margin Notes" className="h-24 w-36 rounded-md" /> },
      { label: "broken image (falls back)", render: () => <Cover src="data:image/png;base64,AAAA" seed="Field Guide" className="h-24 w-36 rounded-md" /> },
    ],
  },
  {
    name: "GeneratedCover",
    file: "ui/Cover.tsx",
    group: "ui",
    variants: [
      {
        label: "seeds",
        render: () =>
          row(
            ["The Long Read", "Margin Notes", "Field Guide", "Small Kitchen", "Civic Desk", "Build Log"].map((s) => (
              <span key={s} className="block h-16 w-24 overflow-hidden rounded-sm">
                <GeneratedCover seed={s} />
              </span>
            )),
          ),
      },
    ],
  },
  {
    name: "Spinner",
    file: "ui/feedback.tsx",
    group: "ui",
    variants: [
      {
        label: "sizes",
        render: () =>
          row(
            <>
              <Spinner />
              <Spinner className="size-5" />
              <Spinner className="size-8" />
            </>,
          ),
      },
    ],
  },
  { name: "DrawnCheck", file: "ui/feedback.tsx", group: "ui", variants: [{ label: "drawn", render: () => <DrawnCheck className="size-8 text-success" /> }] },
  {
    name: "EmptyAction",
    file: "ui/feedback.tsx",
    group: "ui",
    variants: [
      { label: "title only", render: () => <EmptyAction title="Nothing saved yet" /> },
      {
        label: "with body and action",
        render: () => (
          <EmptyAction
            title="Nothing saved yet"
            body="Save articles to read later and they show up here."
            action={<Button variant="primary">Find something to read</Button>}
          />
        ),
      },
    ],
  },
  {
    name: "Ticker",
    file: "ui/motion.tsx",
    group: "ui",
    variants: [
      { label: "ticking number", render: () => <TickerDemo /> },
      { label: "no value", render: () => <Ticker value={null} /> },
    ],
  },
  {
    name: "StarPicker",
    file: "ui/stars.tsx",
    group: "ui",
    variants: [
      { label: "empty", render: () => <StarPickerDemo initial={null} /> },
      { label: "value 3", render: () => <StarPickerDemo initial={3} /> },
      { label: "focus", pseudo: "focus", render: () => <StarPickerDemo initial={4} /> },
    ],
  },
  { name: "PillTabs", file: "ui/tabs.tsx", group: "ui", variants: [{ label: "three tabs", render: () => <PillTabsDemo /> }] },
  {
    name: "Segmented",
    file: "ui/tabs.tsx",
    group: "ui",
    variants: [
      { label: "no value (no indicator)", render: () => <SegmentedDemo initial={null} /> },
      { label: "value", render: () => <SegmentedDemo initial="read" /> },
    ],
  },
  {
    name: "TextInput",
    file: "ui/text-input.tsx",
    group: "ui",
    variants: [
      { label: "placeholder", render: () => <TextInput aria-label="Name" placeholder="Your name" /> },
      { label: "filled", render: () => <TextInput aria-label="Name" defaultValue="Alex Reader" /> },
      { label: "focus", pseudo: "focus", render: () => <TextInput aria-label="Name" defaultValue="Alex Reader" /> },
      { label: "disabled", render: () => <TextInput aria-label="Name" defaultValue="Alex Reader" disabled /> },
    ],
  },
  {
    name: "TextArea",
    file: "ui/text-input.tsx",
    group: "ui",
    variants: [
      { label: "boxed", render: () => <TextArea aria-label="Bio" placeholder="A line about what you read" /> },
      { label: "bare (card sheet composer)", render: () => <TextArea aria-label="Note" variant="bare" placeholder="What did you think?" /> },
    ],
  },
  {
    name: "PrefixInput",
    file: "ui/text-input.tsx",
    group: "ui",
    variants: [
      { label: "handle", render: () => <PrefixInput prefix="@" aria-label="Handle" defaultValue="alex" /> },
      { label: "focus", pseudo: "focus", render: () => <PrefixInput prefix="@" aria-label="Handle" defaultValue="alex" /> },
    ],
  },
  {
    name: "MeasuredSkeleton",
    file: "ui/skeleton.tsx",
    group: "ui",
    variants: [
      {
        label: "loading",
        render: () => (
          <MeasuredSkeleton label="Loading">
            <ArticleRow a={A} />
          </MeasuredSkeleton>
        ),
      },
      {
        label: "loaded",
        render: () => (
          <MeasuredSkeleton label="Loading" loading={false}>
            <ArticleRow a={A} />
          </MeasuredSkeleton>
        ),
      },
    ],
  },
  {
    name: "SkeletonBlock",
    file: "ui/skeleton.tsx",
    group: "ui",
    variants: [{ label: "cover lane", render: () => <SkeletonBlock className="h-24 w-36 rounded-md" /> }],
  },
  { name: "SkeletonTheme", file: "ui/skeleton.tsx", group: "ui", skip: "Provider only; wraps the component sheet and every app screen." },
  {
    name: "Sheet",
    file: "ui/Sheet.tsx",
    group: "ui",
    variants: [
      { label: "card (short tasks)", render: () => <SheetDemo card /> },
      { label: "drawer (forms)", render: () => <SheetDemo card={false} /> },
    ],
  },
  {
    name: "Toaster",
    file: "ui/Toaster.tsx",
    group: "ui",
    variants: [{ label: "toast", render: () => <Button onClick={() => notify("Link copied")}>Show toast</Button> }],
  },

  /* ---------- components/ ---------- */
  { name: "Logo", file: "components/Layout.tsx", group: "components", variants: [{ label: "header mark", render: () => <Logo /> }] },
  { name: "Layout", file: "components/Layout.tsx", group: "components", skip: "The app chrome (header, tab bar, sheets) around every board frame." },
  {
    name: "BackHeader",
    file: "components/BackHeader.tsx",
    group: "components",
    variants: [
      { label: "title", render: () => <BackHeader title="Settings" /> },
      {
        label: "with trailing action",
        render: () => (
          <BackHeader title="Friends">
            <Button size="sm">Find people</Button>
          </BackHeader>
        ),
      },
    ],
  },
  {
    name: "FollowButton",
    file: "components/FollowButton.tsx",
    group: "components",
    variants: [
      {
        label: "not following",
        render: () =>
          row([<FollowButton key="sm" slug="the-long-read" following={false} />, <FollowButton key="md" slug="the-long-read" following={false} size="md" />]),
      },
      {
        label: "following",
        render: () => row([<FollowButton key="sm" slug="margin-notes" following />, <FollowButton key="md" slug="margin-notes" following size="md" />]),
      },
    ],
  },
  {
    name: "ProfileScreen",
    file: "components/ProfileScreen.tsx",
    group: "components",
    skip: "A full screen: board frames profile-owner, profile-visitor and profile-new.",
  },
  {
    name: "RouteError",
    file: "components/RouteError.tsx",
    group: "components",
    skip: "A full screen: board frames route-error, not-found and version-updated.",
  },
  { name: "Seo", file: "components/Seo.tsx", group: "components", skip: "Head tags only; renders nothing visible." },
  {
    name: "PrefetchLink",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      {
        label: "link",
        render: () => (
          <PrefetchLink to="/" data="/discover" className="text-accent">
            Discover
          </PrefetchLink>
        ),
      },
    ],
  },
  {
    name: "ArticleLink",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      {
        label: "link",
        render: () => (
          <ArticleLink a={A} className="text-accent">
            {A.title}
          </ArticleLink>
        ),
      },
    ],
  },
  {
    name: "PubLink",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      {
        label: "link",
        render: () => (
          <PubLink slug="the-long-read" className="text-accent">
            The Long Read
          </PubLink>
        ),
      },
    ],
  },
  {
    name: "ArticleTile",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      {
        label: "cover, no cover, unrated",
        render: () => (
          <div className="grid w-full max-w-160 grid-cols-3 gap-4">
            <ArticleTile a={A} />
            <ArticleTile a={NO_COVER} />
            <ArticleTile a={UNRATED} />
          </div>
        ),
      },
      {
        label: "hover",
        pseudo: "hover",
        render: () => (
          <div className="w-52">
            <ArticleTile a={A} />
          </div>
        ),
      },
    ],
  },
  {
    name: "ArticleTileSkeleton",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      {
        label: "loading",
        render: () => (
          <div className="w-52">
            <ArticleTileSkeleton />
          </div>
        ),
      },
    ],
  },
  {
    name: "ArticleRow",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      { label: "default", render: () => <ArticleRow a={A} /> },
      { label: "no cover", render: () => <ArticleRow a={NO_COVER} /> },
      { label: "new", render: () => <ArticleRow a={FRESH} /> },
      { label: "saved", render: () => <ArticleRow a={{ ...A, saved: true, myStatus: "want" }} /> },
      { label: "compactRow, no action", render: () => <ArticleRow a={A} compactRow action={false} /> },
      { label: "search highlight", render: () => <ArticleRow a={A} highlight="city bus" /> },
      { label: "hover", pseudo: "hover", render: () => <ArticleRow a={A} /> },
    ],
  },
  {
    name: "ArticleRowSkeleton",
    file: "components/articles.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <ArticleRowSkeleton count={2} /> }],
  },
  {
    name: "Highlight",
    file: "components/articles.tsx",
    group: "components",
    variants: [{ label: "matches", render: () => <Highlight text="Why every city is rebuilding its bus network" q="city bus" /> }],
  },
  {
    name: "RatedRow",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      { label: "with note", render: () => <RatedRow a={RATED} /> },
      { label: "stars only", render: () => <RatedRow a={{ ...RATED, theirNote: null }} /> },
    ],
  },
  {
    name: "RatedRowSkeleton",
    file: "components/articles.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <RatedRowSkeleton count={2} /> }],
  },
  {
    name: "PubMark",
    file: "components/articles.tsx",
    group: "components",
    variants: [{ label: "sizes", render: () => row([<PubMark key="a" p={PUBS[0]!} />, <PubMark key="b" p={PUBS[1]!} className="size-12 rounded-lg" />]) }],
  },
  {
    name: "PubRow",
    file: "components/articles.tsx",
    group: "components",
    variants: [
      { label: "with follow", render: () => <PubRow p={{ ...PUBS[0]!, ratingCount: 420 }} action={<FollowButton slug="the-long-read" following={false} />} /> },
      { label: "no action", render: () => <PubRow p={PUBS[2]!} /> },
    ],
  },
  {
    name: "PubRowSkeleton",
    file: "components/articles.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <PubRowSkeleton count={2} /> }],
  },
  {
    name: "AvatarEditor",
    file: "components/avatar-editor.tsx",
    group: "components",
    variants: [
      { label: "no photo", render: () => <AvatarEditor name="Alex Reader" image={null} /> },
      { label: "photo", render: () => <AvatarEditor name="Alex Reader" image={PHOTO} /> },
    ],
  },
  {
    name: "FriendButton",
    file: "components/friends.tsx",
    group: "components",
    variants: [
      { label: "states", render: () => row(FRIEND_STATES.map((s) => <FriendButton key={s} handle="maya" name="Maya" state={s} />)) },
      { label: "compact", render: () => row(FRIEND_STATES.map((s) => <FriendButton key={s} handle="maya" name="Maya" state={s} compact />)) },
    ],
  },
  {
    name: "Badge",
    file: "components/friends.tsx",
    group: "components",
    variants: [{ label: "0, 1, 12", render: () => row([0, 1, 12].map((n) => <Badge key={n} n={n} />)) }],
  },
  {
    name: "PersonRow",
    file: "components/friends.tsx",
    group: "components",
    variants: [
      { label: "handle", render: () => <PersonRow p={PERSON} /> },
      {
        label: "sub + action",
        render: () => <PersonRow p={PERSON} sub="Friends since March" right={<FriendButton handle="maya" name="Maya" state="friends" compact />} />,
      },
    ],
  },
  {
    name: "ProfileHeader",
    file: "components/profile.tsx",
    group: "components",
    variants: [
      { label: "owner stats", render: () => <ProfileHeader user={ME.user} stats={profileStats(ME, true)} as="h2" /> },
      { label: "no bio, actions", render: () => <ProfileHeader user={{ ...ME.user, bio: null }} as="h2" actions={<Button size="sm">Edit</Button>} /> },
    ],
  },
  {
    name: "CompletenessCard",
    file: "components/profile.tsx",
    group: "components",
    variants: [
      {
        label: "1 of 4",
        render: () => <CompletenessCard c={{ photo: false, bio: false, rated: true, following: false, done: 1, total: 4 }} counts={ME.counts} />,
      },
      {
        label: "3 of 4",
        render: () => <CompletenessCard c={{ photo: false, bio: true, rated: true, following: true, done: 3, total: 4 }} counts={ME.counts} />,
      },
    ],
  },
  {
    name: "SignUpCard",
    file: "components/profile.tsx",
    group: "components",
    variants: [
      {
        label: "default",
        render: () => <SignUpCard title="Keep track of what you read" body="Rate articles, save them for later and follow publications." onSignUp={() => {}} />,
      },
      {
        label: "compactCard",
        render: () => <SignUpCard compactCard title="Keep track of what you read" body="Rate articles and follow publications." onSignUp={() => {}} />,
      },
    ],
  },
  {
    name: "SheetEntityTitle",
    file: "components/rate-flow.tsx",
    group: "components",
    variants: [
      {
        label: "rate / note",
        render: () => (
          <div className="grid max-w-100 gap-3">
            <SheetEntityTitle prefix="Rate" a={DETAIL} />
            <SheetEntityTitle prefix="Note for" a={DETAIL} />
          </div>
        ),
      },
    ],
  },
  {
    name: "RateFlow",
    file: "components/rate-flow.tsx",
    group: "components",
    variants: [
      {
        label: "stars stage (inline)",
        render: () => (
          <div className="max-w-100 rounded-lg border border-line p-4">
            <RateFlow a={DETAIL} onClose={() => {}} />
          </div>
        ),
      },
    ],
  },
  {
    name: "SignInSheet",
    file: "components/sheets.tsx",
    group: "components",
    variants: [
      {
        label: "open (also board frame signin-sheet)",
        render: () => <OpenDemo label="Open sign-in sheet" sheet={(o, set) => <SignInSheet open={o} onOpenChange={set} reason="Sign up to rate this" />} />,
      },
    ],
  },
  {
    name: "AddPublicationSheet",
    file: "components/sheets.tsx",
    group: "components",
    variants: [
      {
        label: "open (also board frame add-publication)",
        render: () => <OpenDemo label="Open add publication sheet" sheet={(o, set) => <AddPublicationSheet open={o} onOpenChange={set} />} />,
      },
    ],
  },
  { name: "UiContext", file: "components/shelf.ts", group: "components", skip: "React context, not a component; Layout provides it." },
];

export const COUNTS = {
  components: REGISTRY.length,
  shown: REGISTRY.filter((e) => "variants" in e).length,
  variants: REGISTRY.reduce((n, e) => n + ("variants" in e ? e.variants.length : 0), 0),
};
