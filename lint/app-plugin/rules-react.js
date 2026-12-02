import { ancestors, classVisitor, isClient, isFn, isUiFile, msg, norm, splitVariant } from "./util.js";

/** react-design D1 / ui U6: the UI SDK is imported only by src/client/ui wrappers. */
export const sdkOnlyInUi = {
  meta: { type: "problem", docs: { description: "@ui-sdk/* only in src/client/ui" } },
  create(context) {
    if (isUiFile(context.filename)) return {};
    return {
      ImportDeclaration(node) {
        if (String(node.source.value).startsWith("@ui-sdk/"))
          context.report({
            node,
            message: msg(
              `"${node.source.value}" imported outside src/client/ui.`,
              "Pages and components use our wrappers so tokens, focus and motion stay consistent.",
              "import the wrapper from src/client/ui (Sheet, PillTabs, Segmented, StarPicker, ...); wrap a new SDK piece there first.",
              "react-design",
              "D1 / ui U6",
            ),
          });
      },
    };
  },
};

/** react-design D3: list keys are record identity, never the array index. */
export const noIndexKey = {
  meta: { type: "problem", docs: { description: "No array index as key" } },
  create(context) {
    return {
      JSXAttribute(node) {
        if (!node.name || node.name.name !== "key" || !node.value || node.value.type !== "JSXExpressionContainer") return;
        const ids = new Set();
        const collect = (e) => {
          if (!e) return;
          if (e.type === "Identifier") ids.add(e.name);
          else if (e.type === "TemplateLiteral") e.expressions.forEach(collect);
          else if (e.type === "BinaryExpression") {
            collect(e.left);
            collect(e.right);
          } else if (e.type === "CallExpression" && e.callee.type === "Identifier" && e.callee.name === "String") e.arguments.forEach(collect);
        };
        collect(node.value.expression);
        for (const p of ancestors(node)) {
          if (!isFn(p)) continue;
          const call = p.parent;
          const idx = p.params[1];
          if (
            call &&
            call.type === "CallExpression" &&
            call.callee.type === "MemberExpression" &&
            /^(map|flatMap)$/.test(call.callee.property.name) &&
            idx &&
            idx.type === "Identifier" &&
            ids.has(idx.name)
          ) {
            context.report({
              node,
              message: msg(
                `key uses the .map() index "${idx.name}".`,
                "Index keys remount or mismatch rows when the list reorders, filters or grows, losing focus and state.",
                "key by record identity (a.id, p.slug, u.handle). Fixed positional lists (placeholder dots) may disable with a reason.",
                "react-design",
                "D3",
              ),
            });
            return;
          }
        }
      },
    };
  },
};

/** react-design D2 / web-responsiveness R14: React.lazy at module scope. */
export const lazyAtModuleScope = {
  meta: { type: "problem", docs: { description: "lazy() at module scope" } },
  create(context) {
    return {
      CallExpression(node) {
        const c = node.callee;
        const isLazy =
          (c.type === "Identifier" && c.name === "lazy") ||
          (c.type === "MemberExpression" && c.object.type === "Identifier" && c.object.name === "React" && c.property.name === "lazy");
        if (isLazy && ancestors(node).some(isFn))
          context.report({
            node,
            message: msg(
              "lazy() called inside a function.",
              "Each render creates a new component type, so the subtree remounts and the chunk promise is lost.",
              "hoist `const X = lazy(() => import(...).catch(recoverChunk))` to module scope.",
              "react-design",
              "D2 / web-responsiveness R14",
            ),
          });
      },
    };
  },
};

const NUMERIC = /^(count|counts|n|total|length|size|num\w*|\w+Count|\w+Total)$/;
/** react-design D7: `{count && ...}` renders "0". */
export const noNumericAnd = {
  meta: { type: "problem", docs: { description: "No numeric && in JSX" } },
  create(context) {
    return {
      JSXExpressionContainer(node) {
        const e = node.expression;
        if (!e || e.type !== "LogicalExpression" || e.operator !== "&&") return;
        const l = e.left;
        const name = l.type === "Identifier" ? l.name : l.type === "MemberExpression" && !l.computed ? l.property.name : "";
        if (NUMERIC.test(name))
          context.report({
            node: l,
            message: msg(
              `\`${name} && ...\` renders "0" when ${name} is 0.`,
              "React prints numbers, so a zero count shows a stray 0 in the UI.",
              `compare explicitly: \`${name} > 0 && ...\` (or use a ternary).`,
              "react-design",
              "D7",
            ),
          });
      },
    };
  },
};

const ARTICLE_ONLY = /src\/client\/(ui\/motion\.tsx|pages\/(Article|Post)\.tsx)$/;
/** react-design D8: specific entry imports; heavy libraries out of shared chrome. */
export const specificImports = {
  meta: { type: "problem", docs: { description: "Specific entries, no heavy libs in chrome" } },
  create(context) {
    return {
      ImportDeclaration(node) {
        const s = String(node.source.value);
        if (node.importKind === "type") return;
        if (s === "@ui-sdk/react" || s === "@ui-sdk/core")
          context.report({
            node,
            message: msg(
              `Barrel import "${s}".`,
              "The barrel pulls every component into the chunk.",
              `import the specific entry ("${s}/rating", "${s}/drawer").`,
              "react-design",
              "D8",
            ),
          });
        if ((s === "motion" || s.startsWith("motion/")) && !ARTICLE_ONLY.test(norm(context.filename)))
          context.report({
            node,
            message: msg(
              `"${s}" imported outside the Article chunk.`,
              "motion is heavy and must stay out of shared chrome and other routes.",
              "use CSS transitions, or import Ticker from src/client/ui/motion inside the Article page only.",
              "react-design",
              "D8 / web-responsiveness R15",
            ),
          });
      },
    };
  },
};

const HEX = /#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d|\bhsla?\(\s*\d/;
/** react-design D9: no raw colors in components (tokens only). */
export const noHexColors = {
  meta: { type: "problem", docs: { description: "No raw colors in client code" } },
  create(context) {
    const f = norm(context.filename);
    if (!isClient(f) || /ui\/Cover\.tsx$/.test(f)) return {};
    const check = (node, v) => {
      const m = v.match(HEX);
      if (m && !/^https?:/.test(v.trim()))
        context.report({
          node,
          message: msg(
            `Raw color "${m[0]}" in client code.`,
            "Colors come from tokens so light and dark themes stay in sync.",
            "use a token utility (text-muted, bg-surface, border-line) or add a role to src/client/styles/tokens.css. Generated covers (ui/Cover.tsx) are the one exception.",
            "react-design",
            "D9",
          ),
        });
    };
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? "");
      },
    };
  },
};

/** react-design D11: no decorative shadows, gradients, glass or glows. */
export const noDecorativeEffects = {
  meta: { type: "problem", docs: { description: "No decorative shadows/gradients" } },
  create(context) {
    if (!isClient(context.filename)) return {};
    return classVisitor((t, node) => {
      const b = splitVariant(t)[1];
      if (/^(shadow-(2xs|xs|sm|md|lg|xl|2xl|inner)|shadow|drop-shadow(-\w+)?|bg-(linear|radial|conic|gradient)-.+|backdrop-blur(-\w+)?|blur(-\w+)?)$/.test(b))
        context.report({
          node,
          message: msg(
            `"${t}" is a decorative effect.`,
            "The only shadow is the dialog/toast token; no gradients, glass or glows.",
            "remove it, or use shadow-dialog on a dialog/toast surface; separate rows with border-line.",
            "react-design",
            "D11",
          ),
        });
    });
  },
};

/** react-design D12 / mobile-web M13: one easing, short transitions, no scale(0). */
export const motionRules = {
  meta: { type: "problem", docs: { description: "Motion discipline" } },
  create(context) {
    if (!isClient(context.filename)) return {};
    return classVisitor((t, node) => {
      const b = splitVariant(t)[1];
      let what = "";
      if (b === "transition-all") what = '"transition-all" animates every property (layout included).';
      else if (b === "ease-in") what = '"ease-in" starts slow, so UI feels laggy.';
      else if (b === "scale-0") what = '"scale-0" makes things spawn from nowhere.';
      else if (/^duration-(\d+)$/.test(b) && Number(b.slice(9)) > 250) what = `"${t}" is longer than 250ms.`;
      if (what)
        context.report({
          node,
          message: msg(
            what,
            "One easing (var(--ease) / ease-snap), 150-250ms, transform/opacity only; start scale at >=0.95 with opacity.",
            "use transition-transform/opacity (or a named transition-* utility in app.css), ease-out, duration-150...250.",
            "react-design",
            "D12 / mobile-web M13",
          ),
        });
    });
  },
};

/** react-design D4 / web-responsiveness R5: no data fetching inside useEffect. */
export const noEffectFetch = {
  meta: { type: "problem", docs: { description: "No fetching in useEffect" } },
  create(context) {
    const isEffect = (n) =>
      n &&
      n.type === "CallExpression" &&
      ((n.callee.type === "Identifier" && /^use(Layout)?Effect$/.test(n.callee.name)) ||
        (n.callee.type === "MemberExpression" && /^use(Layout)?Effect$/.test(n.callee.property.name)));
    return {
      CallExpression(node) {
        const c = node.callee;
        const name = c.type === "Identifier" ? c.name : c.type === "MemberExpression" && !c.computed ? c.property.name : "";
        if (!/^(fetch|api|axios|getJSON)$/.test(name)) return;
        if (c.type === "MemberExpression" && !(c.object.type === "Identifier" && /^(window|globalThis|axios)$/.test(c.object.name))) return;
        if (ancestors(node).some(isEffect))
          context.report({
            node,
            message: msg(
              `${name}() inside useEffect.`,
              "Effect fetching skips the query cache: no instant Back, duplicate requests, spinners on revisit.",
              'read with useQuery("/path") from src/client/lib/api.ts (or prefetch() in a route loader); writes belong in event handlers.',
              "web-responsiveness",
              "R5 / react-design D4",
            ),
          });
      },
    };
  },
};

/** seo S4: titles are owned by <Seo>, never set imperatively. */
export const noDocumentTitle = {
  meta: { type: "problem", docs: { description: "No document.title writes" } },
  create(context) {
    const f = norm(context.filename);
    if (!isClient(f) || /components\/Seo\.tsx$/.test(f)) return {};
    return {
      AssignmentExpression(node) {
        const l = node.left;
        if (l.type === "MemberExpression" && l.object.type === "Identifier" && l.object.name === "document" && l.property.name === "title")
          context.report({
            node,
            message: msg(
              "document.title assigned directly.",
              "The server injects the title and <Seo> mirrors it on navigation; a second owner drifts.",
              "render <Seo title description path index /> from components/Seo.",
              "seo",
              "S4",
            ),
          });
      },
    };
  },
};
