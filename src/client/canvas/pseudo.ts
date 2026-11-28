/*
 * Forced interaction states for the component sheet (dev only). Copies every rule that uses
 * :hover / :focus-visible / :focus-within / :active with the pseudo-class replaced by
 * `[data-pseudo~="<state>"]` (on the element or an ancestor), keeping its @layer / @media
 * wrappers and order. `<div data-pseudo="hover"><Button/></div>` then renders the hover look
 * without a pointer, and real hover elsewhere is unaffected. Same idea as Storybook's
 * pseudo-states addon.
 */
const STATES: [string, string][] = [
  ["hover", "hover"],
  ["focus-visible", "focus"],
  ["focus-within", "focus"],
  ["active", "active"],
];
const has = (t: string) => STATES.some(([s]) => new RegExp(`:${s}(?![\\w-])`).test(t));
const swap = (t: string) =>
  STATES.reduce((acc, [s, a]) => acc.replace(new RegExp(`:${s}(?![\\w-])`, "g"), `:is([data-pseudo~="${a}"], [data-pseudo~="${a}"] *)`), t);

function copy(rules: CSSRuleList): string {
  let out = "";
  for (const rule of rules) {
    if (!has(rule.cssText)) continue;
    if (rule instanceof CSSStyleRule) {
      if (has(rule.selectorText)) out += swap(rule.cssText);
      else if (rule.cssRules?.length) out += `${rule.selectorText} { ${copy(rule.cssRules)} }`;
    } else if (rule instanceof CSSMediaRule) out += `@media ${rule.conditionText} { ${copy(rule.cssRules)} }`;
    else if (rule instanceof CSSSupportsRule) out += `@supports ${rule.conditionText} { ${copy(rule.cssRules)} }`;
    else if (rule instanceof CSSLayerBlockRule) out += `@layer ${rule.name} { ${copy(rule.cssRules)} }`;
    out += "\n";
  }
  return out;
}

export function forcePseudoStates(doc: Document = document) {
  const id = "canvas-pseudo-states";
  doc.getElementById(id)?.remove();
  let css = "";
  for (const sheet of doc.styleSheets) {
    try {
      css += copy(sheet.cssRules);
    } catch {
      /* cross-origin stylesheet (fonts) */
    }
  }
  const style = Object.assign(doc.createElement("style"), { id, textContent: css });
  // Before the canvas theme override, so edited tokens still win.
  const tokens = doc.getElementById("canvas-tokens");
  if (tokens) tokens.before(style);
  else doc.head.append(style);
}
