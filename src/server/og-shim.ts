/*
 * satori's Emscripten loader treats Workers as a web worker and reads self.location.href
 * at import time; Workers has no `location`. Provide an inert one before satori loads.
 * (Import this module first: ES imports evaluate in order.)
 */
const g = globalThis as unknown as { location?: { href: string } };
g.location ??= { href: "https://starter.invalid/" };

export {};
