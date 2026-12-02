import { describe, expect, it } from "bun:test";

import { plainText, readingMinutes, renderMarkdown } from "../src/shared/markdown";

describe("markdown", () => {
  it("renders the blog subset", () => {
    const html = renderMarkdown(
      "# Big\n\n## Head\n\nSome **bold**, *it*, `code` and [a link](https://example.com).\n\n- one\n- two\n\n1. first\n2. second\n\n> quoted\n\n```js\nconst a = 1 < 2;\n```\n\n---",
    );
    for (const s of [
      "<h2>Big</h2>",
      "<h2>Head</h2>",
      "<strong>bold</strong>",
      "<em>it</em>",
      "<code>code</code>",
      '<a href="https://example.com" rel="nofollow ugc">a link</a>',
      "<ul><li>one</li><li>two</li></ul>",
      "<ol><li>first</li><li>second</li></ol>",
      "<blockquote><p>quoted</p></blockquote>",
      '<pre><code class="language-js">const a = 1 &lt; 2;</code></pre>',
      "<hr>",
    ])
      expect(html).toContain(s);
  });

  it("is safe: raw HTML is text and unsafe URLs are dropped", () => {
    const html = renderMarkdown(`<script>alert(1)</script>\n\n[x](javascript:alert(1)) ![i](data:image/png;base64,AA) [y](https://e.com/"onmouseover=")`);
    expect(html).not.toMatch(/<script|javascript:|data:|<img|"onmouseover/);
    expect(html).toContain("&lt;script&gt;");
  });

  it("plain text and reading time", () => {
    expect(plainText("## Hi\n\n**Bold** [link](https://x.y)")).toBe("Hi Bold link");
    expect(readingMinutes("word ".repeat(460))).toBe(2);
    expect(readingMinutes("")).toBe(1);
  });
});
