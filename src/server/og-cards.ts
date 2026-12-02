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
  return h("div", { width: size, height: size, borderRadius: size / 2, background: C.fg });
}
function Brand(site: string) {
  return h("div", { alignItems: "center", gap: 12, fontSize: 28, fontWeight: 600, letterSpacing: -0.8, color: C.fg }, [Mark(), site]);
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

export interface PostCardData {
  site: string;
  title: string;
  author: string;
  avatar: string | null;
  image: string | null;
  subtitle: string;
  readingMinutes: number;
  publishedAt: number | null;
}
export function postCard(d: PostCardData): El {
  const date = d.publishedAt ? new Date(d.publishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Draft";
  const meta = h("div", { fontSize: 24, color: C.muted }, `${date} | ${d.readingMinutes} min read`);
  return h("div", { width: W, height: H, background: C.bg, color: C.fg, fontFamily: "Geist" }, [
    h("div", { flexDirection: "column", justifyContent: "space-between", width: 700, padding: "56px 56px 52px 64px" }, [
      Brand(d.site),
      h("div", { flexDirection: "column", gap: 20 }, [
        h("div", { alignItems: "center", gap: 12, fontSize: 24, color: C.muted }, [
          Img(d.avatar, { width: 36, height: 36, borderRadius: 18 }, d.author),
          h("div", { display: "block", maxWidth: 560, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }, d.author),
        ]),
        h("div", { display: "block", fontSize: d.title.length > 70 ? 48 : 58, fontWeight: 600, letterSpacing: -2, lineHeight: 1.08, lineClamp: 3 }, d.title),
        ...(d.subtitle ? [h("div", { display: "block", fontSize: 26, color: C.muted, lineHeight: 1.35, lineClamp: 2 }, d.subtitle)] : []),
      ]),
      meta,
    ]),
    Img(d.image, { width: 500, height: H }, d.title),
  ]);
}

export interface UserCardData {
  site: string;
  name: string;
  handle: string;
  avatar: string | null;
  posts: number;
  followers: number;
  following: number;
}
export function userCard(d: UserCardData): El {
  const stat = (n: number, label: string) =>
    h("div", { flexDirection: "column" }, [
      h("div", { fontSize: 48, fontWeight: 600, letterSpacing: -1.5 }, n.toLocaleString("en-US")),
      h("div", { fontSize: 22, color: C.muted }, label),
    ]);
  return h("div", { width: W, height: H, background: C.bg, color: C.fg, fontFamily: "Geist", flexDirection: "column", padding: "56px 64px" }, [
    Brand(d.site),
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
      stat(d.posts, "posts"),
      stat(d.followers, "followers"),
      stat(d.following, "following"),
    ]),
  ]);
}
