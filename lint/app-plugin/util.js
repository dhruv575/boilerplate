// Shared helpers for the Stxcks oxlint plugin. Rules follow the ESLint rule API.

const SKILL_PATH = {
  ui: ".agents/skills/ui/SKILL.md",
  "react-design": ".agents/skills/react-design/SKILL.md",
  "web-responsiveness": ".agents/skills/web-responsiveness/SKILL.md",
  "mobile-web": ".agents/skills/mobile-web/SKILL.md",
  seo: ".agents/skills/seo/SKILL.md",
  "optimizing-queries": ".agents/skills/optimizing-queries/SKILL.md",
  agents: "AGENTS.md",
};

/**
 * shadcn-lint style message: what is wrong, why, the fix, and the skill rule it enforces.
 * @param {string} what @param {string} why @param {string} fix @param {string} skill @param {string} ids
 */
export function msg(what, why, fix, skill, ids) {
  return `${what} ${why} Fix: ${fix} (${skill} ${ids}: ${SKILL_PATH[skill]})`;
}

/** @param {string} filename */
export const norm = (filename) => filename.replaceAll("\\", "/");
export const inDir = (filename, dir) => norm(filename).includes(`/${dir}/`) || norm(filename).startsWith(`${dir}/`);
export const isUiFile = (f) => inDir(f, "src/client/ui");
export const isClient = (f) => inDir(f, "src/client");
export const isServer = (f) => inDir(f, "src/server");
export const isPage = (f) => inDir(f, "src/client/pages");

/** JSX element name as written: "button", "Button", "Sheet.Title". */
export function elName(opening) {
  const n = opening.name;
  if (n.type === "JSXIdentifier") return n.name;
  if (n.type === "JSXMemberExpression") return `${elName({ name: n.object })}.${n.property.name}`;
  return "";
}

/** @returns the JSXAttribute named `name`, or undefined. */
export function attr(opening, name) {
  return opening.attributes.find((a) => a.type === "JSXAttribute" && a.name && a.name.name === name);
}

/** Static string value of an attribute (literal or `{"literal"}`), else undefined. */
export function attrString(a) {
  if (!a || !a.value) return undefined;
  if (a.value.type === "Literal" && typeof a.value.value === "string") return a.value.value;
  if (a.value.type === "JSXExpressionContainer") {
    const e = a.value.expression;
    if (e.type === "Literal" && typeof e.value === "string") return e.value;
    if (e.type === "TemplateLiteral" && e.expressions.length === 0) return e.quasis[0].value.cooked;
  }
  return undefined;
}

/** Every string fragment inside a node (literals and template quasis), with the node that holds it. */
export function strings(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (node.type === "Literal" && typeof node.value === "string") out.push({ node, value: node.value });
  else if (node.type === "TemplateLiteral") for (const q of node.quasis) out.push({ node: q, value: q.value.cooked ?? q.value.raw });
  for (const k of Object.keys(node)) {
    if (k === "parent" || k === "loc" || k === "range") continue;
    const v = node[k];
    if (Array.isArray(v)) for (const c of v) strings(c, out);
    else if (v && typeof v === "object" && typeof v.type === "string") strings(v, out);
  }
  return out;
}

const CLASS_TOKEN = /^!?(?:[a-z0-9@[\]&>*=_"'-]+:)*!?-?[a-z@[][a-z0-9.\-[\]/_%()#,:'"!]*$/;
/** True when a string reads as a Tailwind class list (every token class-shaped). */
export function looksLikeClasses(s) {
  const t = s.trim().split(/\s+/).filter(Boolean);
  return t.length > 0 && t.every((x) => CLASS_TOKEN.test(x) && !/^(https?|\/)/.test(x));
}
/** Split a class token into [variants, base]. */
export function splitVariant(token) {
  const i = token.lastIndexOf(":", token.includes("[") ? token.indexOf("[") : token.length);
  return i === -1 ? ["", token.replace(/^!|!$/g, "")] : [token.slice(0, i + 1), token.slice(i + 1).replace(/^!|!$/g, "")];
}

/**
 * Visit each class token in className attributes and class-helper calls (cx, buttonClass, clsx) and
 * class-map objects (UPPER_CASE consts). `cb(token, node)`.
 */
export function classVisitor(cb) {
  const seen = new WeakSet();
  const scan = (expr) => {
    for (const { node, value } of strings(expr)) {
      if (seen.has(node) || !looksLikeClasses(value)) continue;
      seen.add(node);
      for (const t of value.trim().split(/\s+/)) if (t) cb(t, node);
    }
  };
  return {
    JSXAttribute(node) {
      if (node.name && /^(className|class)$|ClassName$/.test(node.name.name) && node.value) scan(node.value);
    },
    CallExpression(node) {
      if (node.callee.type === "Identifier" && /^(cx|clsx|cn|buttonClass)$/.test(node.callee.name)) scan({ type: "X", a: node.arguments });
    },
    VariableDeclarator(node) {
      if (node.id.type === "Identifier" && /^[A-Z][A-Z0-9_]*$/.test(node.id.name) && node.init && node.init.type !== "TemplateLiteral") scan(node.init);
    },
  };
}

/** Enclosing function-ish ancestors. */
export function ancestors(node) {
  const out = [];
  for (let p = node.parent; p; p = p.parent) out.push(p);
  return out;
}
export const isFn = (n) => n && /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(n.type);

/** Text of all JSX children, trimmed, joined. */
export function jsxText(el) {
  return el.children
    .filter((c) => c.type === "JSXText")
    .map((c) => c.value)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
