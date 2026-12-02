import { describe, expect, it } from "bun:test";

import { H, postCard, userCard, W } from "../src/server/og-cards";

const text = (node: unknown): string => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join(" ");
  return text((node as { props?: { children?: unknown } }).props?.children);
};

describe("OG card layouts", () => {
  it("post: 1200x630 with title, author, subtitle, date and reading time", () => {
    const el = postCard({
      site: "Starter",
      title: "The case for boring infrastructure",
      author: "Maya Okafor",
      avatar: null,
      image: null,
      subtitle: "Why the dull parts matter",
      readingMinutes: 6,
      publishedAt: Date.UTC(2026, 10, 3),
    });
    expect(el.props.style).toMatchObject({ width: W, height: H });
    const t = text(el);
    for (const s of ["Starter", "The case for boring infrastructure", "Maya Okafor", "Why the dull parts matter", "6 min read", "Nov 3, 2026"])
      expect(t).toContain(s);
  });
  it("a post without a subtitle still shows its reading time", () => {
    const t = text(postCard({ site: "Starter", title: "x", subtitle: "", author: "a", avatar: null, image: null, readingMinutes: 1, publishedAt: 1 }));
    expect(t).toContain("1 min read");
  });
  it("user card carries their stats", () => {
    const u = text(userCard({ site: "Starter", name: "Maya Chen", handle: "maya", avatar: null, posts: 4, followers: 12, following: 5 }));
    for (const s of ["Maya Chen", "@maya", "MC", "12", "posts", "followers", "following"]) expect(u).toContain(s);
  });
});
