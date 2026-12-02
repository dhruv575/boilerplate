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

import type { PostDetail, RatedCard } from "../../shared/types";
import { AvatarEditor } from "../components/avatar-editor";
import { BackHeader } from "../components/BackHeader";
import { FollowButton } from "../components/FollowButton";
import { Logo } from "../components/Layout";
import {
  AuthorName,
  CollectionTile,
  CollectionTileSkeleton,
  Highlight,
  PersonLink,
  PersonRow,
  PersonRowSkeleton,
  PostLink,
  PostRow,
  PostRowSkeleton,
  PostTile,
  PrefetchLink,
  RatedRow,
  RatedRowSkeleton,
} from "../components/posts";
import { CompletenessCard, ProfileHeader, profileStats, SignUpCard } from "../components/profile";
import { RateFlow, SheetEntityTitle } from "../components/rate-flow";
import { SignInSheet } from "../components/sheets";
import { Cover, GeneratedCover } from "../ui/Cover";
import { DrawnCheck, EmptyAction, Spinner } from "../ui/feedback";
import { Ticker } from "../ui/motion";
import { Avatar, AvgStars, Button, Icon, Sep, StarIcon, StarRow } from "../ui/primitives";
import { Sheet } from "../ui/Sheet";
import { MeasuredSkeleton, SkeletonBlock } from "../ui/skeleton";
import { StarPicker } from "../ui/stars";
import { Segmented } from "../ui/tabs";
import { PrefixInput, TextArea, TextInput } from "../ui/text-input";
import { notify } from "../ui/Toaster";
import { POSTS } from "./fixtures";

export type Pseudo = "hover" | "focus" | "active";
export interface Variant {
  label: string;
  pseudo?: Pseudo;
  render: () => ReactNode;
}
export type Entry =
  | { name: string; file: string; group: "ui" | "components"; variants: Variant[] }
  | { name: string; file: string; group: "ui" | "components"; skip: string };

const A = POSTS[0]!;
const NO_IMAGE = POSTS[1]!;
const FRESH = { ...POSTS[2]!, createdAt: Date.now() - 3_600_000 };
const UNRATED = { ...POSTS[4]!, avg: null, ratingCount: 0 };
const RATED: RatedCard = { ...A, theirStars: 4, theirNote: "Clear and specific. The second half earns the title.", ratedAt: Date.now() };
const DETAIL: PostDetail = { ...A, body: "", distribution: [1, 2, 5, 11, 7], notes: [], myNote: null, isOwner: false };
const PERSON = { name: "Maya Ortiz", handle: "maya", image: null, bio: null, posts: 12, following: false };
const COLLECTION = { id: 1, name: "Read later", itemCount: 4, updatedAt: Date.now(), owner: A.author, covers: POSTS.slice(0, 3).map((p) => p.image) };
const ME = {
  user: { name: "Alex Rivera", handle: "alex", image: null, bio: "Draws maps, bakes bread, writes it all down." },
  counts: { posts: 14, ratings: 37, followers: 120, following: 9, collections: 3 },
};
const HUE = 200; // sample photo: flat person shape (data URI, no network)
const PHOTO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><rect width='120' height='120' fill='hsl(${HUE} 50% 45%)'/><circle cx='60' cy='48' r='22' fill='hsl(${HUE} 40% 85%)'/><rect x='24' y='78' width='72' height='40' rx='20' fill='hsl(${HUE} 40% 85%)'/></svg>`)}`;

const VARIANTS = ["primary", "secondary", "ghost", "accent", "danger", "quiet", "quiet-danger", "row"] as const;
const SIZES = ["sm", "md", "lg", "sheet", "form", "hero", "action", "inline", "row"] as const;
const ICONS = ["search", "home", "shelf", "me", "plus", "sun", "moon", "arrow", "check", "chevron", "back", "settings", "share", "close"] as const;

const row = (children: ReactNode) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

/* Stateful demos (module scope: stable components). */
function StarPickerDemo({ initial }: { initial: number | null }) {
  const [v, setV] = useState(initial);
  return <StarPicker value={v} onChange={setV} />;
}
function SegmentedDemo({ initial }: { initial: "system" | "light" | "dark" | null }) {
  const [v, setV] = useState(initial);
  return (
    <Segmented
      label="Theme"
      value={v}
      onChange={setV}
      options={[
        { value: "system", label: "System" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
      ]}
    />
  );
}
function SheetDemo({ card }: { card: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{card ? "Open card sheet" : "Open drawer sheet"}</Button>
      <Sheet open={open} onOpenChange={setOpen} card={card} title={card ? "Note" : "New collection"}>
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
      ...VARIANTS.map((v) => ({ label: `variant ${v}`, render: () => <Button variant={v}>Save</Button> })),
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
            Maya Ortiz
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
      { label: "image", render: () => <Cover src={A.image} seed={A.title} className="h-24 w-36 rounded-md" /> },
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
          <EmptyAction title="Nothing saved yet" body="Tap Save on any post and it shows up here." action={<Button variant="primary">Find something</Button>} />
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
  {
    name: "Segmented",
    file: "ui/tabs.tsx",
    group: "ui",
    variants: [
      { label: "no value (no indicator)", render: () => <SegmentedDemo initial={null} /> },
      { label: "value", render: () => <SegmentedDemo initial="light" /> },
    ],
  },
  {
    name: "TextInput",
    file: "ui/text-input.tsx",
    group: "ui",
    variants: [
      { label: "placeholder", render: () => <TextInput aria-label="Name" placeholder="Your name" /> },
      { label: "filled", render: () => <TextInput aria-label="Name" defaultValue="Alex Rivera" /> },
      { label: "focus", pseudo: "focus", render: () => <TextInput aria-label="Name" defaultValue="Alex Rivera" /> },
      { label: "disabled", render: () => <TextInput aria-label="Name" defaultValue="Alex Rivera" disabled /> },
    ],
  },
  {
    name: "TextArea",
    file: "ui/text-input.tsx",
    group: "ui",
    variants: [
      { label: "boxed", render: () => <TextArea aria-label="Bio" placeholder="A line about what you make" /> },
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
            <PostRow p={A} />
          </MeasuredSkeleton>
        ),
      },
      {
        label: "loaded",
        render: () => (
          <MeasuredSkeleton label="Loading" loading={false}>
            <PostRow p={A} />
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
          <BackHeader title="Followers">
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
        render: () => row([<FollowButton key="sm" handle="maya" following={false} />, <FollowButton key="md" handle="maya" following={false} size="md" />]),
      },
      {
        label: "following",
        render: () => row([<FollowButton key="sm" handle="sam" following />, <FollowButton key="md" handle="sam" following size="md" />]),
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
    file: "components/posts.tsx",
    group: "components",
    variants: [
      {
        label: "link",
        render: () => (
          <PrefetchLink to="/" data="/feed" className="text-accent">
            Discover
          </PrefetchLink>
        ),
      },
    ],
  },
  {
    name: "PostLink",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      {
        label: "link",
        render: () => (
          <PostLink p={A} className="text-accent">
            {A.title}
          </PostLink>
        ),
      },
    ],
  },
  {
    name: "PersonLink",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      {
        label: "link",
        render: () => (
          <PersonLink handle="maya" className="text-accent">
            Maya Ortiz
          </PersonLink>
        ),
      },
    ],
  },
  {
    name: "AuthorName",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      { label: "with handle (link)", render: () => <AuthorName a={A.author} /> },
      { label: "no handle", render: () => <AuthorName a={{ ...A.author, handle: null }} /> },
    ],
  },
  {
    name: "PostTile",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      {
        label: "image, no image, unrated",
        render: () => (
          <div className="grid w-full max-w-160 grid-cols-3 gap-4">
            <PostTile p={A} />
            <PostTile p={NO_IMAGE} />
            <PostTile p={UNRATED} />
          </div>
        ),
      },
      {
        label: "hover",
        pseudo: "hover",
        render: () => (
          <div className="w-52">
            <PostTile p={A} />
          </div>
        ),
      },
    ],
  },
  {
    name: "PostRow",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      { label: "default", render: () => <PostRow p={A} /> },
      { label: "no image", render: () => <PostRow p={NO_IMAGE} /> },
      { label: "new", render: () => <PostRow p={FRESH} /> },
      { label: "compactRow", render: () => <PostRow p={A} compactRow /> },
      { label: "search highlight", render: () => <PostRow p={A} highlight="bus map" /> },
      { label: "with action", render: () => <PostRow p={A} action={<Button size="sm">Remove</Button>} /> },
      { label: "hover", pseudo: "hover", render: () => <PostRow p={A} /> },
    ],
  },
  {
    name: "PostRowSkeleton",
    file: "components/posts.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <PostRowSkeleton count={2} /> }],
  },
  {
    name: "Highlight",
    file: "components/posts.tsx",
    group: "components",
    variants: [{ label: "matches", render: () => <Highlight text="A bus map I redrew for my city" q="bus map" /> }],
  },
  {
    name: "RatedRow",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      { label: "with note", render: () => <RatedRow p={RATED} /> },
      { label: "stars only", render: () => <RatedRow p={{ ...RATED, theirNote: null }} /> },
    ],
  },
  {
    name: "RatedRowSkeleton",
    file: "components/posts.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <RatedRowSkeleton count={2} /> }],
  },
  {
    name: "PersonRow",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      { label: "not following", render: () => <PersonRow p={PERSON} /> },
      { label: "following", render: () => <PersonRow p={{ ...PERSON, following: true }} /> },
      { label: "self (no button)", render: () => <PersonRow p={PERSON} self /> },
    ],
  },
  {
    name: "PersonRowSkeleton",
    file: "components/posts.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <PersonRowSkeleton count={2} /> }],
  },
  {
    name: "CollectionTile",
    file: "components/posts.tsx",
    group: "components",
    variants: [
      {
        label: "covers, owner",
        render: () => (
          <div className="grid w-full max-w-160 grid-cols-3 gap-4">
            <CollectionTile c={COLLECTION} />
            <CollectionTile c={{ ...COLLECTION, id: 2, covers: [] }} showOwner />
          </div>
        ),
      },
    ],
  },
  {
    name: "CollectionTileSkeleton",
    file: "components/posts.tsx",
    group: "components",
    variants: [{ label: "loading", render: () => <CollectionTileSkeleton /> }],
  },
  {
    name: "AvatarEditor",
    file: "components/avatar-editor.tsx",
    group: "components",
    variants: [
      { label: "no photo", render: () => <AvatarEditor name="Alex Rivera" image={null} /> },
      { label: "photo", render: () => <AvatarEditor name="Alex Rivera" image={PHOTO} /> },
    ],
  },
  {
    name: "ProfileHeader",
    file: "components/profile.tsx",
    group: "components",
    variants: [
      { label: "stats", render: () => <ProfileHeader user={ME.user} stats={profileStats(ME)} as="h2" /> },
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
        render: () => <CompletenessCard c={{ photo: false, bio: false, posted: true, following: false, done: 1, total: 4 }} counts={ME.counts} />,
      },
      {
        label: "3 of 4",
        render: () => <CompletenessCard c={{ photo: false, bio: true, posted: true, following: true, done: 3, total: 4 }} counts={ME.counts} />,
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
        render: () => <SignUpCard title="Share what you make" body="Post, rate what others share and keep collections." onSignUp={() => {}} />,
      },
      {
        label: "compactCard",
        render: () => <SignUpCard compactCard title="Share what you make" body="Post, rate and follow people." onSignUp={() => {}} />,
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
    name: "SaveSheet",
    file: "components/save-sheet.tsx",
    group: "components",
    skip: "Needs the viewer's collections from the API: board frame save-sheet.",
  },
  { name: "UiContext", file: "components/actions.ts", group: "components", skip: "React context, not a component; Layout provides it." },
];

export const COUNTS = {
  components: REGISTRY.length,
  shown: REGISTRY.filter((e) => "variants" in e).length,
  variants: REGISTRY.reduce((n, e) => n + ("variants" in e ? e.variants.length : 0), 0),
};
