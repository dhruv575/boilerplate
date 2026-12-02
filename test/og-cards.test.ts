import { describe, expect, it } from "bun:test";

import { H, postCard, userCard, W } from "../src/server/og-cards";

const text = (node: unknown): string => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join(" ");
  return text((node as { props?: { children?: unknown } }).props?.children);
};

describe("OG card layouts", () => {
  it("post: 1200x630 with title, author, rating", () => {
    const el = postCard({
      site: "Starter",
      title: "The case for boring infrastructure",
      author: "Maya Okafor",
      avatar: null,
      image: null,
      avg: 4.25,
      count: 8,
    });
    expect(el.props.style).toMatchObject({ width: W, height: H });
    const t = text(el);
    for (const s of ["Starter", "The case for boring infrastructure", "Maya Okafor", "4.3", "8 ratings"]) expect(t).toContain(s);
  });
  it("post without ratings invites a rating instead of showing 0", () => {
    const t = text(postCard({ site: "Starter", title: "x", author: "a", avatar: null, image: null, avg: null, count: 0 }));
    expect(t).toContain("Rate it on Starter");
    expect(t).not.toContain("0 ratings");
  });
  it("user card carries their stats", () => {
    const u = text(userCard({ site: "Starter", name: "Maya Chen", handle: "maya", avatar: null, posts: 4, ratings: 12, followers: 5 }));
    for (const s of ["Maya Chen", "@maya", "MC", "12", "posts", "ratings", "followers"]) expect(u).toContain(s);
  });
});
