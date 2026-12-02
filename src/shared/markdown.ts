/*
 * A small, safe Markdown renderer for post bodies. Pure (runs on the Worker for the reading
 * view and RSS, and in the browser for the editor's live preview).
 *
 * Safe by construction: every piece of text is HTML-escaped, raw HTML in the source is shown as
 * text, only the tags below are ever emitted, and link/image URLs must be http(s), mailto,
 * same-origin paths or #fragments. The server renders the HTML (PostDetail.html), so the page
 * never trusts client-rendered markup.
 *
 * Supported: paragraphs, # to #### headings (# renders as h2: the post title is the page's h1),
 * **bold**, *italic*, `code`, [links](url), ![images](url), <https://autolinks>, > quotes,
 * - and 1. lists (nested by indenting), ``` fenced code ```, --- rules, hard breaks (two spaces).
 */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]!);

/** A URL we are willing to put in href/src, or null. */
export function safeUrl(raw: string): string | null {
  const u = raw.trim();
  if (/^(https?:\/\/|mailto:)/i.test(u) || /^\/(?!\/)/.test(u) || u.startsWith("#")) return u;
  return null;
}

const INLINE =
  /(`+)([\s\S]*?[^`])\1(?!`)|!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|<(https?:\/\/[^>\s]+)>|\*\*(?=\S)([\s\S]*?\S)\*\*|__(?=\S)([\s\S]*?\S)__|\*(?=\S)([^*]*?\S)\*|(?<![\p{L}\p{N}])_(?=\S)([^_]*?\S)_(?![\p{L}\p{N}])| {2,}\n|\\\n/u;

/** Inline Markdown -> HTML. */
export function inline(src: string): string {
  let out = "";
  let rest = src;
  for (;;) {
    const m = INLINE.exec(rest);
    if (!m) break;
    out += escapeHtml(rest.slice(0, m.index));
    rest = rest.slice(m.index + m[0].length);
    if (m[1]) out += `<code>${escapeHtml(m[2]!.trim() || m[2]!)}</code>`;
    else if (m[4] !== undefined) {
      const url = safeUrl(m[4]);
      out += url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(m[3] ?? "")}" loading="lazy">` : escapeHtml(m[3] ?? "");
    } else if (m[6] !== undefined) {
      const url = safeUrl(m[6]);
      out += url ? `<a href="${escapeHtml(url)}" rel="nofollow ugc">${inline(m[5]!)}</a>` : inline(m[5]!);
    } else if (m[7]) out += `<a href="${escapeHtml(m[7])}" rel="nofollow ugc">${escapeHtml(m[7])}</a>`;
    else if (m[8] !== undefined || m[9] !== undefined) out += `<strong>${inline(m[8] ?? m[9]!)}</strong>`;
    else if (m[10] !== undefined || m[11] !== undefined) out += `<em>${inline(m[10] ?? m[11]!)}</em>`;
    else out += "<br>";
  }
  return out + escapeHtml(rest);
}

const FENCE = /^ {0,3}(```|~~~)\s*([\w+-]*)\s*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])\s+(.*)$/;
const blank = (l: string) => !l.trim();
const startsBlock = (l: string) => FENCE.test(l) || HEADING.test(l) || RULE.test(l) || QUOTE.test(l) || ITEM.test(l);

function blocks(lines: string[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (blank(line)) {
      i++;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = FENCE.exec(line))) {
      const close = m[1]!;
      const lang = m[2];
      const code: string[] = [];
      i++;
      while (i < lines.length && lines[i]!.trim() !== close) code.push(lines[i++]!);
      i++; // closing fence (or end of input)
      out.push(`<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ""}>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    if ((m = HEADING.exec(line))) {
      const level = Math.min(Math.max(m[1]!.length, 2), 4);
      out.push(`<h${level}>${inline(m[2]!)}</h${level}>`);
      i++;
      continue;
    }
    if (RULE.test(line)) {
      out.push("<hr>");
      i++;
      continue;
    }
    if (QUOTE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && !blank(lines[i]!) && (QUOTE.test(lines[i]!) || !startsBlock(lines[i]!))) inner.push(lines[i++]!.replace(QUOTE, ""));
      out.push(`<blockquote>${blocks(inner)}</blockquote>`);
      continue;
    }
    if ((m = ITEM.exec(line))) {
      const ordered = /\d/.test(m[2]!);
      const start = ordered ? Number.parseInt(m[2]!, 10) : 1;
      const items: string[][] = [];
      let loose = false;
      while (i < lines.length) {
        const l = lines[i]!;
        const im = ITEM.exec(l);
        if (im && /\d/.test(im[2]!) === ordered) {
          items.push([im[3]!]);
          i++;
          continue;
        }
        if (!items.length) break;
        if (blank(l)) {
          // A blank line continues the list only if an indented line or another item follows.
          const next = lines[i + 1];
          if (next !== undefined && (/^\s{2,}\S/.test(next) || (ITEM.test(next) && /\d/.test(ITEM.exec(next)![2]!) === ordered))) {
            loose = true;
            items[items.length - 1]!.push("");
            i++;
            continue;
          }
          break;
        }
        if (/^\s{2,}/.test(l)) items[items.length - 1]!.push(l.replace(/^\s{2,4}/, ""));
        else if (!startsBlock(l)) items[items.length - 1]!.push(l);
        else break;
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      const body = items
        .map((it) => {
          const nested = it.some((l, j) => j > 0 && startsBlock(l));
          return `<li>${loose || nested ? blocks(it) : inline(it.join("\n"))}</li>`;
        })
        .join("");
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ""}>${body}</${tag}>`);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && !blank(lines[i]!) && !(para.length && startsBlock(lines[i]!))) para.push(lines[i++]!);
    out.push(`<p>${inline(para.join("\n").trim())}</p>`);
  }
  return out.join("\n");
}

/** Markdown -> sanitized HTML. */
export function renderMarkdown(md: string): string {
  return blocks(md.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n"));
}

/** Markdown -> plain text (excerpts, descriptions, reading time, RSS summaries). */
export function plainText(md: string): string {
  return md
    .replace(/\r\n?/g, "\n")
    .replace(/^ {0,3}(```|~~~).*$/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^ {0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/^ {0,3}([-*_])(\s*\1){2,}\s*$/gm, "")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Minutes to read at ~230 words a minute, at least 1. */
export function readingMinutes(md: string): number {
  const words = plainText(md).split(" ").filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}
