/*
 * OG card layouts (1200x630, light, Geist). Pure: data in, satori element tree out.
 * Rendering (satori + resvg wasm) lives in og-render.ts so this file has no wasm imports
 * and can be unit-tested anywhere.
 */

export const W = 1200;
export const H = 630;

export type El = { type: string; props: Record<string, unknown> & { style?: Record<string, unknown>; children?: unknown } };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): El => ({
  type,
  props: { style: { display: "flex", ...style }, children, ...extra },
});

const C = { bg: "#ffffff", fg: "#171717", muted: "#6b6b6b", line: "#e7e5e4", surface: "#f5f5f4", star: "#171717" };

function Mark(size = 26) {
  const bar = (w: string) => h("div", { width: w, height: Math.round(size / 4.5), background: C.fg, borderRadius: 3 });
  return h("div", { flexDirection: "column", justifyContent: "space-between", width: size, height: size }, [bar("100%"), bar("75%"), bar("50%")]);
}
function Brand() {
  return h("div", { alignItems: "center", gap: 12, fontSize: 28, fontWeight: 600, letterSpacing: -0.8, color: C.fg }, [Mark(), "Stxcks"]);
}
function Img(src: string | null, style: Record<string, unknown>, fallbackSeed = "") {
  if (src) return { type: "img", props: { src, style: { objectFit: "cover", ...style } } };
  // Generated stand-in: a solid tone from the seed (no gradients, per design rules).
  const tones = ["#e7e5e4", "#dbeafe", "#dcfce7", "#fef3c7", "#fae8ff", "#ffe4e6"];
  let n = 0;
  for (const ch of fallbackSeed) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return h("div", { background: tones[n % tones.length], ...style });
}
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** Five drawn stars (Geist has no ★ glyph). */
function Stars(value: number, size = 26) {
  const path = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z";
  return h(
    "div",
    { gap: 4 },
    [1, 2, 3, 4, 5].map((i) => ({
      type: "svg",
      props: {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        children: {
          type: "path",
          props: { d: path, fill: i <= Math.round(value) ? C.star : "none", stroke: C.star, strokeWidth: 1.6, strokeLinejoin: "round" },
        },
      },
    })),
  );
}

export interface ArticleCardData {
  title: string;
  publication: string;
  pubLogo: string | null;
  cover: string | null;
  avg: number | null;
  count: number;
}
export function articleCard(d: ArticleCardData): El {
  const rating =
    d.count > 0
      ? h("div", { alignItems: "center", gap: 16 }, [
          h("div", { fontSize: 44, fontWeight: 600, letterSpacing: -1.5 }, (d.avg ?? 0).toFixed(1)),
          Stars(d.avg ?? 0),
          h("div", { fontSize: 24, color: C.muted }, `${d.count} ${d.count === 1 ? "rating" : "ratings"}`),
        ])
      : h("div", { fontSize: 24, color: C.muted }, "Rate it on Stxcks");
  return h("div", { width: W, height: H, background: C.bg, color: C.fg, fontFamily: "Geist" }, [
    h("div", { flexDirection: "column", justifyContent: "space-between", width: 700, padding: "56px 56px 52px 64px" }, [
      Brand(),
      h("div", { flexDirection: "column", gap: 20 }, [
        h("div", { alignItems: "center", gap: 12, fontSize: 24, color: C.muted }, [
          Img(d.pubLogo, { width: 36, height: 36, borderRadius: 8 }, d.publication),
          h("div", { display: "block", maxWidth: 560, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, d.publication),
        ]),
        h("div", { display: "block", fontSize: d.title.length > 70 ? 48 : 58, fontWeight: 600, letterSpacing: -2, lineHeight: 1.08, lineClamp: 4 }, d.title),
      ]),
      rating,
    ]),
    Img(d.cover, { width: 500, height: H }, d.publication),
  ]);
}

export interface PubCardData {
  name: string;
  category: string;
  logo: string | null;
  posts: number;
  covers: (string | null)[];
}
export function pubCard(d: PubCardData): El {
  return h("div", { width: W, height: H, background: C.bg, color: C.fg, fontFamily: "Geist", flexDirection: "column", padding: "56px 64px" }, [
    Brand(),
    h("div", { alignItems: "center", gap: 28, marginTop: 52 }, [
      Img(d.logo, { width: 112, height: 112, borderRadius: 22 }, d.name),
      h("div", { flexDirection: "column", gap: 8 }, [
        h("div", { display: "block", fontSize: 60, fontWeight: 600, letterSpacing: -2, lineHeight: 1.05, maxWidth: 900, lineClamp: 2 }, d.name),
        h("div", { fontSize: 26, color: C.muted }, `${d.category} · ${d.posts.toLocaleString("en-US")} posts on Stxcks`),
      ]),
    ]),
    h(
      "div",
      { gap: 20, marginTop: "auto" },
      [0, 1, 2].map((i) => Img(d.covers[i] ?? null, { width: 344, height: 172, borderRadius: 14 }, `${d.name}${i}`)),
    ),
  ]);
}

export interface UserCardData {
  name: string;
  handle: string;
  avatar: string | null;
  ratings: number;
  notes: number;
  following: number;
}
export function userCard(d: UserCardData): El {
  const stat = (n: number, label: string) =>
    h("div", { flexDirection: "column" }, [
      h("div", { fontSize: 48, fontWeight: 600, letterSpacing: -1.5 }, n.toLocaleString("en-US")),
      h("div", { fontSize: 22, color: C.muted }, label),
    ]);
  return h("div", { width: W, height: H, background: C.bg, color: C.fg, fontFamily: "Geist", flexDirection: "column", padding: "56px 64px" }, [
    Brand(),
    h("div", { alignItems: "center", gap: 36, marginTop: 64 }, [
      d.avatar
        ? Img(d.avatar, { width: 168, height: 168, borderRadius: 84 })
        : h(
            "div",
            {
              width: 168,
              height: 168,
              borderRadius: 84,
              background: C.surface,
              alignItems: "center",
              justifyContent: "center",
              fontSize: 60,
              fontWeight: 600,
              color: C.muted,
            },
            initials(d.name),
          ),
      h("div", { flexDirection: "column", gap: 6 }, [
        h("div", { display: "block", fontSize: 64, fontWeight: 600, letterSpacing: -2, maxWidth: 820, lineClamp: 1 }, d.name),
        h("div", { fontSize: 30, color: C.muted }, `@${d.handle}`),
      ]),
    ]),
    h("div", { gap: 72, marginTop: "auto", paddingTop: 28, borderTop: `2px solid ${C.line}` }, [
      stat(d.ratings, "ratings"),
      stat(d.notes, "notes"),
      stat(d.following, "following"),
    ]),
  ]);
}
