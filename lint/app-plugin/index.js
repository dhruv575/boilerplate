/**
 * Stxcks oxlint JS plugin (ESLint-compatible rule API). Each rule enforces a skill checklist item;
 * messages say what is wrong, why, the fix and the rule id (see lint/coverage.json).
 */
import {
  noVisibleSuccessToast,
  imgReserveSize,
  prefetchLinks,
  noOnclickNavigate,
  viewportUnits,
  inputFontSize,
  tapTargetSize,
  noInputKey,
  noDeferredFocus,
  noNumberInput,
  noHandRolledLoading,
  externalLinkRel,
} from "./rules-mobile.js";
import {
  sdkOnlyInUi,
  noIndexKey,
  lazyAtModuleScope,
  noNumericAnd,
  specificImports,
  noHexColors,
  noDecorativeEffects,
  motionRules,
  noEffectFetch,
  noDocumentTitle,
} from "./rules-react.js";
import { noSelectStar, noSqlInterpolation, noQueryInLoop, noUnboundedCount, noOffsetPagination, d1ViaHelpers, noBunInSrc } from "./rules-server.js";
import { noRawControls, iconButtonLabel, noDotSeparator, noDashedEmpty, sentenceCaseLabels, noEyebrow } from "./rules-ui.js";

export const rules = {
  // ui
  "no-raw-controls": noRawControls,
  "icon-button-label": iconButtonLabel,
  "no-dot-separator": noDotSeparator,
  "no-dashed-empty": noDashedEmpty,
  "sentence-case-labels": sentenceCaseLabels,
  "no-eyebrow": noEyebrow,
  // react-design
  "sdk-only-in-ui": sdkOnlyInUi,
  "no-index-key": noIndexKey,
  "lazy-at-module-scope": lazyAtModuleScope,
  "no-numeric-and": noNumericAnd,
  "specific-imports": specificImports,
  "no-hex-colors": noHexColors,
  "no-decorative-effects": noDecorativeEffects,
  "motion-rules": motionRules,
  "no-effect-fetch": noEffectFetch,
  "no-document-title": noDocumentTitle,
  // web-responsiveness
  "no-visible-success-toast": noVisibleSuccessToast,
  "img-reserve-size": imgReserveSize,
  "prefetch-links": prefetchLinks,
  "no-onclick-navigate": noOnclickNavigate,
  "no-hand-rolled-loading": noHandRolledLoading,
  // mobile-web
  "viewport-units": viewportUnits,
  "input-font-size": inputFontSize,
  "tap-target-size": tapTargetSize,
  "no-input-key": noInputKey,
  "no-deferred-focus": noDeferredFocus,
  "no-number-input": noNumberInput,
  // seo / security
  "external-link-rel": externalLinkRel,
  // optimizing-queries / AGENTS
  "no-select-star": noSelectStar,
  "no-sql-interpolation": noSqlInterpolation,
  "no-query-in-loop": noQueryInLoop,
  "no-unbounded-count": noUnboundedCount,
  "no-offset-pagination": noOffsetPagination,
  "d1-via-helpers": d1ViaHelpers,
  "no-bun-in-src": noBunInSrc,
};

export default { meta: { name: "stxcks" }, rules };
