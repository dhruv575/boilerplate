import { describe, expect, it } from "bun:test";

import { clip, normalizePublicationUrl, parseFeed, slugFromUrl, stripHtml } from "../src/server/feeds";

const longBody = `<p>${"Lorem ipsum dolor sit amet. ".repeat(60)}</p>`;
const inlineBody = `<p><img src="https://substackcdn.com/inline.png"/>${"Body text goes on. ".repeat(40)}</p>`;

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:content="http://purl.org/rss/1.0/modules/content/" version="2.0">
<channel>
  <title><![CDATA[Field Notes]]></title>
  <description><![CDATA[Dispatches on attention]]></description>
  <link>https://fieldnotes.substack.com</link>
  <image><url>https://substackcdn.com/image/fetch/logo.png</url><title>Field Notes</title></image>
  <generator>Substack</generator>
  <item>
    <title><![CDATA[The case for boring infrastructure]]></title>
    <description><![CDATA[Why the best engineering is invisible &amp; ignored.]]></description>
    <link>https://fieldnotes.substack.com/p/boring-infrastructure</link>
    <guid isPermaLink="false">https://fieldnotes.substack.com/p/boring-infrastructure</guid>
    <dc:creator><![CDATA[Maya Okafor]]></dc:creator>
    <pubDate>Fri, 21 Nov 2026 14:00:00 GMT</pubDate>
    <enclosure url="https://substackcdn.com/image/cover.jpg" length="0" type="image/jpeg"/>
    <content:encoded><![CDATA[${longBody}]]></content:encoded>
  </item>
  <item>
    <title>No subtitle here &amp; that&#8217;s fine</title>
    <link>https://fieldnotes.substack.com/p/second</link>
    <pubDate>Thu, 20 Nov 2026 09:30:00 GMT</pubDate>
    <content:encoded><![CDATA[${inlineBody}]]></content:encoded>
  </item>
  <item><title>Missing link is skipped</title></item>
</channel>
</rss>`;

describe("parseFeed", () => {
  const feed = parseFeed(XML);

  it("reads channel metadata", () => {
    expect(feed.title).toBe("Field Notes");
    expect(feed.description).toBe("Dispatches on attention");
    expect(feed.image).toBe("https://substackcdn.com/image/fetch/logo.png");
  });

  it("reads items and skips malformed ones", () => {
    expect(feed.items).toHaveLength(2);
    const [a, b] = feed.items;
    expect(a.title).toBe("The case for boring infrastructure");
    expect(a.url).toBe("https://fieldnotes.substack.com/p/boring-infrastructure");
    expect(a.author).toBe("Maya Okafor");
    expect(a.publishedAt).toBe(Date.parse("2026-11-21T14:00:00Z"));
    expect(a.coverUrl).toBe("https://substackcdn.com/image/cover.jpg");
    expect(a.subtitle).toBe("Why the best engineering is invisible & ignored.");
    expect(b.title).toBe("No subtitle here & that’s fine");
    expect(b.guid).toBe(b.url);
    expect(b.coverUrl).toBe("https://substackcdn.com/inline.png");
  });

  it("never keeps the body: excerpts are at most 300 characters", () => {
    for (const item of feed.items) {
      expect(item.excerpt!.length).toBeLessThanOrEqual(300);
      expect(JSON.stringify(item)).not.toContain("<p>");
    }
    expect(feed.items[1].excerpt!.endsWith("…")).toBe(true);
  });
});

it("ignores placeholder descriptions like '...'", () => {
  const f = parseFeed(
    `<rss><channel><title>x</title><item><title>T</title><link>https://x.substack.com/p/t</link><description><![CDATA[...]]></description><content:encoded><![CDATA[<p>Real opening paragraph here.</p>]]></content:encoded></item></channel></rss>`,
  );
  expect(f.items[0].subtitle).toBeNull();
  expect(f.items[0].excerpt).toBe("Real opening paragraph here.");
});

describe("helpers", () => {
  it("strips html and clips on a word boundary", () => {
    expect(stripHtml("<p>Hello&nbsp;<b>world</b></p>")).toBe("Hello world");
    expect(clip("one two three four", 10)).toBe("one two…");
  });

  it("normalizes pasted publication URLs", () => {
    expect(normalizePublicationUrl("noahpinion")).toBe("https://noahpinion.substack.com");
    expect(normalizePublicationUrl("https://www.Example.com/p/some-post?x=1")).toBe("https://www.example.com");
    expect(normalizePublicationUrl("substack.com/@someone")).toBeNull();
    expect(normalizePublicationUrl("   ")).toBeNull();
    expect(slugFromUrl("https://noahpinion.substack.com")).toBe("noahpinion");
    expect(slugFromUrl("https://www.astralcodexten.com")).toBe("astralcodexten");
  });
});
