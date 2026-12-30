// Touch laptops keep their keyboard and mouse bindings. Tests and server-side
// world tooling have no browser globals.
export const touchDevice = typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0)

export const tileRadius = touchDevice ? 3 : 4
export const tileLimit = (2 * tileRadius + 1) ** 2
