import { describe, expect, it } from "bun:test";

import { isChunkError } from "../src/client/lib/chunk-error";

describe("isChunkError", () => {
  it("recognises every browser's stale-chunk failure", () => {
    expect(isChunkError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/Discover-abc.js"))).toBe(true);
    expect(isChunkError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkError(new TypeError("error loading dynamically imported module"))).toBe(true);
    expect(isChunkError(new TypeError("'text/html' is not a valid JavaScript MIME type for module script 'https://x/assets/Discover-DnduLx4Y.js'"))).toBe(true);
  });
  it("leaves ordinary errors alone", () => {
    expect(isChunkError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkError(null)).toBe(false);
  });
});
