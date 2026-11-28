import { describe, expect, it } from "bun:test";

import { articleCard, H, pubCard, userCard, W } from "../src/server/og-cards";

const text = (node: unknown): string => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join(" ");
  return text((node as { props?: { children?: unknown } }).props?.children);
};

describe("OG card layouts", () => {
  it("article: 1200x630 with title, publication, rating", () => {
    const el = articleCard({ title: "The case for boring infrastructure", publication: "Field Notes", pubLogo: null, cover: null, avg: 4.25, count: 8 });
    expect(el.props.style).toMatchObject({ width: W, height: H });
    const t = text(el);
    for (const s of ["Stxcks", "The case for boring infrastructure", "Field Notes", "4.3", "8 ratings"]) expect(t).toContain(s);
  });
  it("article without ratings invites a rating instead of showing 0", () => {
    const t = text(articleCard({ title: "x", publication: "p", pubLogo: null, cover: null, avg: null, count: 0 }));
    expect(t).toContain("Rate it on Stxcks");
    expect(t).not.toContain("0 ratings");
  });
  it("publication and user cards carry their stats", () => {
    expect(text(pubCard({ name: "The Ledger", category: "Finance", logo: null, posts: 1234, covers: [] }))).toContain("Finance | 1,234 posts on Stxcks");
    const u = text(userCard({ name: "Maya Chen", handle: "maya", avatar: null, ratings: 12, notes: 3, following: 5 }));
    for (const s of ["Maya Chen", "@maya", "MC", "12", "ratings", "notes", "following"]) expect(u).toContain(s);
  });
});
