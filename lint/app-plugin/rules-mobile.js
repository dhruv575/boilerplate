import { ancestors, attr, attrString, classVisitor, elName, isClient, isFn, isPage, isUiFile, jsxText, msg, norm, splitVariant, strings } from "./util.js";

const SUCCESS = /^(saved|rated|added|signed (in|up|out)|followed|unfollowed|updated|done|success|created|removed|deleted|welcome|publication added|thanks)\b/i;
/** web-responsiveness toasts / ui U25 / mobile-web M21: no toast for a result already visible. */
export const noVisibleSuccessToast = {
  meta: { type: "problem", docs: { description: "No success toasts for visible results" } },
  create(context) {
    return {
      CallExpression(node) {
        const c = node.callee;
        if (!(c.type === "Identifier" && /^(notify|toast)$/.test(c.name))) return;
        const a = node.arguments[0];
        const text = a && a.type === "Literal" ? String(a.value) : a && a.type === "TemplateLiteral" ? a.quasis.map((q) => q.value.cooked).join("") : "";
        if (SUCCESS.test(text.trim()))
          context.report({
            node,
            message: msg(
              `Toast "${text}" confirms a result the user can already see.`,
              "Optimistic UI is its own confirmation (the star fills, the button says Saved, the page navigates); toasts are for errors, undo and invisible effects.",
              'drop the toast. If the effect really is invisible (e.g. "Link copied"), phrase it as the effect, or disable with a reason.',
              "web-responsiveness",
              "toasts / ui U25 / mobile-web M21",
            ),
          });
      },
    };
  },
};

const DIM = /^(size|w|h|aspect|min-h|min-w)-|^(absolute|inset-0|h-full)$/;
/** web-responsiveness R11 / ui U22: images reserve their box and declare loading. */
export const imgReserveSize = {
  meta: { type: "problem", docs: { description: "<img> reserves size and sets loading" } },
  create(context) {
    if (!isClient(context.filename)) return {};
    return {
      JSXOpeningElement(node) {
        if (elName(node) !== "img") return;
        if (node.attributes.some((a) => a.type === "JSXSpreadAttribute")) return;
        const missing = [];
        if (!attr(node, "loading")) missing.push("loading");
        const cls = attr(node, "className");
        const tokens = cls ? strings(cls.value).flatMap((s) => s.value.split(/\s+/)) : [];
        const sized = (attr(node, "width") && attr(node, "height")) || tokens.some((t) => DIM.test(splitVariant(t)[1]));
        if (!sized) missing.push("width/height or a size/aspect class");
        if (missing.length)
          context.report({
            node,
            message: msg(
              `<img> without ${missing.join(" and ")}.`,
              "Unsized images shift the layout when they load (CLS), and every non-LCP image should be lazy.",
              'prefer <Cover>/<Avatar> from src/client/ui; otherwise set width+height (or aspect-*/size-* in a reserved box) and loading="lazy" (eager + fetchPriority="high" only for the LCP image).',
              "web-responsiveness",
              "R11 / ui U22",
            ),
          });
      },
    };
  },
};

/** web-responsiveness R8: detail links prefetch on intent. */
export const prefetchLinks = {
  meta: { type: "problem", docs: { description: "Article/publication links use prefetching links" } },
  create(context) {
    const f = norm(context.filename);
    if (!isClient(f) || /components\/articles\.tsx$/.test(f)) return {};
    return {
      JSXOpeningElement(node) {
        if (elName(node) !== "Link") return;
        const to = attr(node, "to");
        if (!to || !to.value) return;
        const head =
          to.value.type === "Literal"
            ? String(to.value.value)
            : to.value.expression && to.value.expression.type === "TemplateLiteral"
              ? to.value.expression.quasis[0].value.cooked
              : "";
        if (/^\/(a|p)\//.test(head))
          context.report({
            node,
            message: msg(
              `<Link to="${head}..."> to a detail page does not prefetch.`,
              "Article and publication links warm their data and route chunk on hover/focus/touch so the next screen is instant.",
              "use ArticleLink / PubLink / PrefetchLink from components/articles.",
              "web-responsiveness",
              "R8",
            ),
          });
      },
    };
  },
};

/** web-responsiveness "Real links for navigation". */
export const noOnclickNavigate = {
  meta: { type: "problem", docs: { description: "Navigation uses <Link>, not onClick navigate()" } },
  create(context) {
    return {
      JSXAttribute(node) {
        if (!node.name || node.name.name !== "onClick" || !node.value || node.value.type !== "JSXExpressionContainer") return;
        const e = node.value.expression;
        if (!isFn(e)) return;
        const body = e.body;
        const call =
          body.type === "CallExpression"
            ? body
            : body.type === "BlockStatement" && body.body.length === 1 && body.body[0].type === "ExpressionStatement"
              ? body.body[0].expression
              : null;
        if (call && call.type === "CallExpression" && call.callee.type === "Identifier" && call.callee.name === "navigate")
          context.report({
            node,
            message: msg(
              "onClick only calls navigate().",
              "A click handler breaks modified clicks, middle-click/new tab, prefetch and link semantics.",
              "render a <Link to=...> (or buttonClass() on a Link) instead.",
              "web-responsiveness",
              "R8 / react-design D16",
            ),
          });
      },
    };
  },
};

/** mobile-web M11/M20: no vh; dvh never on content height; no bottom safe-area page padding. */
export const viewportUnits = {
  meta: { type: "problem", docs: { description: "Viewport-unit and safe-area discipline" } },
  create(context) {
    const f = context.filename;
    if (!isClient(f)) return {};
    const chrome = isUiFile(f) || /components\/(Layout|sheets|rate-flow)\.tsx$/.test(norm(f));
    const rep = (node, what, why, fix) => context.report({ node, message: msg(what, why, fix, "mobile-web", "M11 / M20") });
    const visitor = classVisitor((t, node) => {
      const b = splitVariant(t)[1];
      if (/^(h|min-h|max-h)-screen$/.test(b) || /\d+vh\b/.test(b))
        rep(
          node,
          `"${t}" uses vh.`,
          "100vh is taller than the visible area on phones (it ignores the toolbar).",
          "use svh for content and heroes (min-h-svh), dvh only for app-height chrome such as sheets.",
        );
      else if (!chrome && /^(h|min-h)-dvh$/.test(b))
        rep(
          node,
          `"${t}" puts dvh on content height.`,
          "dvh changes as mobile toolbars show and hide, so the document height jumps at the end of the page.",
          "use min-h-svh (static) for content; dvh only for sheets/fixed chrome.",
        );
      else if (isPage(f) && /^(pb|mb)-safe/.test(b))
        rep(
          node,
          `"${t}" adds env(safe-area-inset-bottom) to page padding.`,
          "iOS Chrome flips the bottom inset between 0 and 34px at the end of the page, a ~200px jump.",
          "keep bottom clearance a constant (the Layout's); only fixed chrome (tab bar, sheet footers, toasts) uses the bottom inset.",
        );
    });
    return {
      ...visitor,
      Literal(node) {
        if (typeof node.value === "string" && /\b100vh\b/.test(node.value))
          rep(node, '"100vh" in a string.', "100vh ignores mobile toolbars.", "use 100svh (content) or 100dvh (sheets).");
      },
    };
  },
};

const TEXT_INPUTS = /^(input|textarea|TextInput|TextArea|PrefixInput|SearchBox)$/;
/** mobile-web M3: inputs are >= 16px on phones (iOS zooms otherwise). */
export const inputFontSize = {
  meta: { type: "problem", docs: { description: "Inputs >= 16px on phones" } },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (!TEXT_INPUTS.test(elName(node))) return;
        const type = attrString(attr(node, "type"));
        if (type && /^(file|checkbox|radio|range|hidden|submit|button|color)$/.test(type)) return;
        const cls = attr(node, "className");
        if (!cls) return;
        const all = strings(cls.value).flatMap((s) => s.value.split(/\s+/));
        // A phone override (max-md:text-16) wins over the base size.
        if (all.some((t) => /^max-md:text-(1[6-9]|[2-9]\d)$/.test(t))) return;
        for (const t of all) {
          const [v, b] = splitVariant(t);
          if (/(^|:)(md|lg|xl|min-md):$/.test(v)) continue;
          const m = b.match(/^text-(\d+(?:_\d)?|xs|sm|base)$/);
          if (!m) continue;
          const px = m[1] === "xs" ? 12 : m[1] === "sm" ? 14 : m[1] === "base" ? 15 : Number(m[1].replace("_", "."));
          if (px < 16)
            context.report({
              node,
              message: msg(
                `"${t}" makes this field ${px}px on phones.`,
                "iOS Safari zooms the page when a focused input is under 16px.",
                'keep 16px on phones and shrink from md up: "text-16 md:text-14". Never fix zoom with maximum-scale.',
                "mobile-web",
                "M3",
              ),
            });
        }
      },
    };
  },
};

/** mobile-web M5 / web-responsiveness R17: 44px targets; h-11 is 41px at the 15px root. */
export const tapTargetSize = {
  meta: { type: "problem", docs: { description: "Touch targets use the 44px token" } },
  create(context) {
    if (!isClient(context.filename)) return {};
    return classVisitor((t, node) => {
      const [v, b] = splitVariant(t);
      if (/md:$/.test(v) && !/max-md:$/.test(v)) return;
      if (/^(h|min-h|size|min-w)-11$/.test(b))
        context.report({
          node,
          message: msg(
            `"${t}" is 41px, not 44px (the root font is 15px).`,
            "Touch targets must be at least 44x44 CSS px on phones.",
            `use the tap token: "${v}${b.replace("11", "tap")}".`,
            "mobile-web",
            "M5 / web-responsiveness R17",
          ),
        });
    });
  },
};

/** mobile-web M1: an input being typed in never remounts. */
export const noInputKey = {
  meta: { type: "problem", docs: { description: "No key on inputs" } },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (!TEXT_INPUTS.test(elName(node))) return;
        const k = attr(node, "key");
        if (k && k.value && k.value.type === "JSXExpressionContainer")
          context.report({
            node: k,
            message: msg(
              "A dynamic key on a text field.",
              "When the key changes (value, URL, query) React remounts the input: focus is lost and the iOS keyboard closes mid-typing.",
              "remove the key; keep one input node across updates and sync state instead.",
              "mobile-web",
              "M1",
            ),
          });
      },
    };
  },
};

/** mobile-web M2: focus() inside the user gesture, never deferred. */
export const noDeferredFocus = {
  meta: { type: "problem", docs: { description: "No focus() in timers" } },
  create(context) {
    return {
      CallExpression(node) {
        const c = node.callee;
        if (!(c.type === "MemberExpression" && !c.computed && c.property.name === "focus")) return;
        const timer = ancestors(node).find(
          (p) => p.type === "CallExpression" && p.callee.type === "Identifier" && /^(setTimeout|setInterval)$/.test(p.callee.name),
        );
        const timer2 = ancestors(node).find(
          (p) => p.type === "CallExpression" && p.callee.type === "MemberExpression" && /^(setTimeout|setInterval)$/.test(p.callee.property.name),
        );
        if (timer || timer2)
          context.report({
            node,
            message: msg(
              "focus() inside a timer.",
              "iOS only opens the keyboard for focus() called synchronously in the tap.",
              "focus in the event handler (or an always-mounted proxy, see openSearch() in Layout.tsx).",
              "mobile-web",
              "M2",
            ),
          });
      },
    };
  },
};

/** mobile-web section 7: never type="number" (IDs, handles, counts typed by people). */
export const noNumberInput = {
  meta: { type: "problem", docs: { description: 'No type="number"' } },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (TEXT_INPUTS.test(elName(node)) && attrString(attr(node, "type")) === "number")
          context.report({
            node,
            message: msg(
              'type="number" on a field.',
              "Number inputs scroll-change values, drop leading zeros and show spinners.",
              'use type="text" inputMode="numeric" (plus pattern).',
              "mobile-web",
              "M3 / section 7",
            ),
          });
      },
    };
  },
};

/** web-responsiveness R1/R2: loading states are measured skeletons, not pulses or text. */
export const noHandRolledLoading = {
  meta: { type: "problem", docs: { description: "Loading via MeasuredSkeleton only" } },
  create(context) {
    const f = norm(context.filename);
    if (!isClient(f)) return {};
    const own = /ui\/skeleton\.tsx$/.test(f);
    const visitor = classVisitor((t, node) => {
      if (splitVariant(t)[1] === "animate-pulse")
        context.report({
          node,
          message: msg(
            `"${t}" is a hand-rolled shimmer.`,
            "Skeletons are static (no pulse) and shaped like the loaded layout.",
            "wrap the real component in <MeasuredSkeleton> with samples from components/samples.ts.",
            "web-responsiveness",
            "R1 / R2",
          ),
        });
    });
    return {
      ...visitor,
      ImportDeclaration(node) {
        if (!own && String(node.source.value).startsWith("skullet"))
          context.report({
            node,
            message: msg(
              '"skullet" imported outside ui/skeleton.tsx.',
              "One owner sets the static theme and zero reveal.",
              "use MeasuredSkeleton / SkeletonBlock from src/client/ui/skeleton.",
              "web-responsiveness",
              "R1 / R2",
            ),
          });
      },
      JSXElement(node) {
        if (/^(p|div|span)$/.test(elName(node.openingElement)) && /^Loading(\.\.\.|…)?$/i.test(jsxText(node)))
          context.report({
            node,
            message: msg(
              "Text-only loading state.",
              "A destination-shaped skeleton keeps layout stable and reads as progress.",
              "render <MeasuredSkeleton label=...> around the real component with samples.",
              "web-responsiveness",
              "R1",
            ),
          });
      },
    };
  },
};

/** seo / security: external target=_blank links carry rel="noopener noreferrer". */
export const externalLinkRel = {
  meta: { type: "problem", docs: { description: "target=_blank needs rel=noopener" } },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (attrString(attr(node, "target")) !== "_blank") return;
        const rel = attr(node, "rel");
        const v = attrString(rel);
        if (!rel || (v !== undefined && !/\bnoopener\b/.test(v)))
          context.report({
            node,
            message: msg(
              'target="_blank" without rel="noopener".',
              "The opened page gets window.opener and can redirect this tab (reverse tabnabbing).",
              'add rel="noopener noreferrer" (we link to Substack originals this way).',
              "seo",
              "S18 / security",
            ),
          });
      },
    };
  },
};
