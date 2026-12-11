import type { ColorMode, ColorModeClass } from "../types/display";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** The palette class for `mode` (default `"light"`); `"system"` takes `prefersDark`. Internal: `SinFlow`'s root class. */
export function resolveColorMode(mode: ColorMode | undefined, prefersDark: boolean): ColorModeClass {
  if (mode === "system") return prefersDark ? "dark" : "light";
  return mode ?? "light";
}

/**
 * Calls `onChange` with whether the browser prefers a dark scheme, now and on
 * every change, until the returned function is called. Without `matchMedia`
 * (no browser) it reports `false` once. Internal: `SinFlow` while mounted.
 */
export function watchPrefersDark(onChange: (dark: boolean) => void): () => void {
  if (typeof globalThis.matchMedia !== "function") {
    onChange(false);
    return () => {};
  }
  const query = globalThis.matchMedia(DARK_QUERY);
  const listener = (event: { matches: boolean }) => onChange(event.matches);
  onChange(query.matches);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
