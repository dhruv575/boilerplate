import { attr, attrString, classVisitor, elName, isClient, isUiFile, jsxText, msg, norm, splitVariant } from "./util.js";

const RAW = new Set(["button", "input", "textarea", "select"]);
const OWNER = {
  button: "Button (or buttonClass() on a <button>/<Link>)",
  input: "TextInput / PrefixInput",
  textarea: "TextArea",
  select: "Segmented (short choices) or PillTabs",
};

/** ui U5/U6: raw form controls only inside src/client/ui (a raw <button> is fine with buttonClass()). */
export const noRawControls = {
  meta: { type: "problem", docs: { description: "No raw <button>/<input>/<textarea>/<select> outside src/client/ui" } },
  create(context) {
    if (!isClient(context.filename) || isUiFile(context.filename)) return {};
    return {
      JSXOpeningElement(node) {
        const n = elName(node);
        if (!RAW.has(n)) return;
        if (n === "button") {
          const c = attr(node, "className");
          const e = c && c.value && c.value.type === "JSXExpressionContainer" ? c.value.expression : null;
          if (e && (containsCall(e, "buttonClass") || (e.type === "Identifier" && containsCall(moduleInit(context, e.name), "buttonClass")))) return;
        }
        if (n === "input" && attrString(attr(node, "type")) === "file") return; // hidden file pickers have no UI SDK equivalent
        context.report({
          node,
          message: msg(
            `Raw <${n}> outside src/client/ui.`,
            "Hand-styled controls drift from the design system and skip its focus, size and touch rules.",
            `use ${OWNER[n]} from src/client/ui. A deliberately custom control (tab bar item, row toggle) needs an \`oxlint-disable-next-line stxcks/no-raw-controls -- <why>\` comment.`,
            "ui",
            "U5",
          ),
        });
      },
    };
  },
};
/** One hop: the initializer of a module- or function-level `const name = …` in this file. */
function moduleInit(context, name) {
  let init = null;
  const walk = (n) => {
    if (!n || typeof n !== "object" || init) return;
    if (n.type === "VariableDeclarator" && n.id.type === "Identifier" && n.id.name === name) init = n.init;
    for (const k of Object.keys(n)) {
      if (k === "parent" || !n[k] || typeof n[k] !== "object") continue;
      if (Array.isArray(n[k])) n[k].forEach(walk);
      else walk(n[k]);
    }
  };
  walk(context.sourceCode.ast);
  return init;
}
function containsCall(e, name) {
  let found = false;
  const walk = (n) => {
    if (!n || typeof n !== "object" || found) return;
    if (n.type === "CallExpression" && n.callee.type === "Identifier" && n.callee.name === name) found = true;
    for (const k of Object.keys(n)) {
      if (k === "parent" || !n[k] || typeof n[k] !== "object") continue;
      if (Array.isArray(n[k])) n[k].forEach(walk);
      else walk(n[k]);
    }
  };
  walk(e);
  return found;
}

const ICONISH = /^(Icon|StarIcon|Spinner|svg)$/;
/** ui U11 / react-design D14: icon-only buttons and links have an accessible name. */
export const iconButtonLabel = {
  meta: { type: "problem", docs: { description: "Icon-only buttons need aria-label" } },
  create(context) {
    return {
      JSXElement(node) {
        const n = elName(node.openingElement);
        if (!/^(button|Button|a|Link|PrefetchLink)$/.test(n)) return;
        const kids = node.children.filter((c) => !(c.type === "JSXText" && !c.value.trim()));
        if (!kids.length || !kids.every((c) => c.type === "JSXElement" && ICONISH.test(elName(c.openingElement)))) return;
        const o = node.openingElement;
        if (attr(o, "aria-label") || attr(o, "aria-labelledby") || attr(o, "title") || o.attributes.some((a) => a.type === "JSXSpreadAttribute")) return;
        context.report({
          node: o,
          message: msg(
            `Icon-only <${n}> has no accessible name.`,
            'Screen readers announce it as just "button"; the icon carries no text.',
            'add aria-label naming the result ("Share", "Close", "Back").',
            "ui",
            "U11 / react-design D14",
          ),
        });
      },
    };
  },
};

const DOTS = /[·•∙⋅]/;
/** react-design separators / ui U19: no middle dot or bullet separators. */
export const noDotSeparator = {
  meta: { type: "problem", docs: { description: "No middle-dot/bullet separators" } },
  create(context) {
    if (!/(^|\/)src\//.test(norm(context.filename))) return {};
    const report = (node, where) =>
      context.report({
        node,
        message: msg(
          `Dot separator in ${where}.`,
          "Inline metadata is separated by a vertical bar everywhere so rows read the same.",
          'in JSX use <Sep /> from src/client/ui/primitives; in plain strings (titles, SEO, OG) use " | ".',
          "react-design",
          "separators / ui U19",
        ),
      });
    return {
      Literal(node) {
        if (typeof node.value === "string" && DOTS.test(node.value)) report(node, "a string");
      },
      TemplateElement(node) {
        if (DOTS.test(node.value.cooked ?? node.value.raw)) report(node, "a template string");
      },
      JSXText(node) {
        if (DOTS.test(node.value)) report(node, "JSX text");
      },
    };
  },
};

/** ui U21: no dashed "nothing here" boxes. */
export const noDashedEmpty = {
  meta: { type: "problem", docs: { description: "No dashed empty-state boxes" } },
  create(context) {
    if (!isClient(context.filename)) return {};
    return classVisitor((t, node) => {
      if (splitVariant(t)[1] === "border-dashed")
        context.report({
          node,
          message: msg(
            '"border-dashed" draws a dashed placeholder box.',
            'Empty states give a next step instead of a dashed "This is empty" box.',
            "render <EmptyAction title body action /> from src/client/ui/feedback.",
            "ui",
            "U21",
          ),
        });
    });
  },
};

// Proper nouns and product names keep their capital.
const PROPER = /^(Stxcks|Substack|Discover|Shelves|Friends|GitHub|Google|Apple|RSS|URL|OK|I)$/;
const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "up", "with", "on", "your", "my"]);
/** ui U13 / react-design D10: button labels are sentence case. */
export const sentenceCaseLabels = {
  meta: { type: "suggestion", docs: { description: "Button labels in sentence case" } },
  create(context) {
    return {
      JSXElement(node) {
        if (!/^(button|Button|Link|a)$/.test(elName(node.openingElement))) return;
        if (!/^(button|Button)$/.test(elName(node.openingElement)) && !attr(node.openingElement, "className")) return;
        const text = jsxText(node);
        const words = text.split(" ").filter((w) => /^[A-Za-z]/.test(w));
        if (words.length < 2) return;
        const later = words.slice(1).filter((w) => !SMALL.has(w.toLowerCase()) && !PROPER.test(w.replace(/[^A-Za-z]/g, "")));
        if (later.length && later.every((w) => /^[A-Z][a-z]/.test(w)))
          context.report({
            node: node.openingElement,
            message: msg(
              `Button label "${text}" is Title Case.`,
              "Labels name their result in sentence case, and the same concept has the same name everywhere.",
              `write "${words[0]} ${words.slice(1).join(" ").toLowerCase()}" (keep proper nouns capitalised, then disable with a reason).`,
              "ui",
              "U13 / react-design D10",
            ),
          });
      },
    };
  },
};

/** react-design D10: no eyebrows, overlines or tracked uppercase. */
export const noEyebrow = {
  meta: { type: "problem", docs: { description: "No uppercase / wide tracking" } },
  create(context) {
    if (!isClient(context.filename)) return {};
    return classVisitor((t, node) => {
      const b = splitVariant(t)[1];
      if (b === "uppercase" || /^tracking-(wide|wider|widest)$/.test(b))
        context.report({
          node,
          message: msg(
            `"${t}" makes an eyebrow/overline label.`,
            "Stxcks uses sentence case; tracked uppercase labels read as marketing chrome.",
            "drop it; use the type scale (text-13 text-muted) and sentence case.",
            "react-design",
            "D10",
          ),
        });
    });
  },
};
