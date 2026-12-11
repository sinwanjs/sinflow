import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { flushSync, signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { resolveColorMode, watchPrefersDark } from "../../src/components/color-mode";
import { SinFlow } from "../../src/components/sin-flow";
import type { ColorMode } from "../../src/types/display";
import { flush, setupDom, teardownDom } from "../helpers";
import { standardLayout } from "../layout";

type SchemeListener = (event: { matches: boolean }) => void;

/** A `matchMedia` stand-in for `(prefers-color-scheme: dark)` whose answer the test changes. */
function fakeScheme(initial: boolean) {
  const listeners = new Set<SchemeListener>();
  const queries: string[] = [];
  const state = { dark: initial };
  const matchMedia = (query: string) => {
    queries.push(query);
    return {
      get matches() {
        return state.dark;
      },
      addEventListener: (_type: string, listener: SchemeListener) => listeners.add(listener),
      removeEventListener: (_type: string, listener: SchemeListener) => listeners.delete(listener),
    };
  };
  const set = (dark: boolean) => {
    state.dark = dark;
    for (const listener of listeners) listener({ matches: dark });
  };
  return { matchMedia, set, listeners, queries };
}

async function settle(): Promise<void> {
  flushSync();
  await flush();
  flushSync();
}

let saved: unknown;

beforeEach(() => {
  setupDom();
  standardLayout();
  saved = Reflect.get(globalThis, "matchMedia");
});

afterEach(async () => {
  Reflect.set(globalThis, "matchMedia", saved);
  await teardownDom();
});

describe("resolveColorMode", () => {
  test("is light by default, keeps a fixed mode and follows the scheme for system", () => {
    expect(resolveColorMode(undefined, true)).toBe("light");
    expect(resolveColorMode("dark", false)).toBe("dark");
    expect(resolveColorMode("light", true)).toBe("light");
    expect(resolveColorMode("system", true)).toBe("dark");
    expect(resolveColorMode("system", false)).toBe("light");
  });
});

describe("watchPrefersDark", () => {
  test("reports false once without matchMedia", () => {
    Reflect.deleteProperty(globalThis, "matchMedia");
    const seen: boolean[] = [];
    const stop = watchPrefersDark((dark) => seen.push(dark));
    stop();
    expect(seen).toEqual([false]);
  });

  test("reports the scheme now and on each change until stopped", () => {
    const scheme = fakeScheme(true);
    Reflect.set(globalThis, "matchMedia", scheme.matchMedia);
    const seen: boolean[] = [];
    const stop = watchPrefersDark((dark) => seen.push(dark));
    scheme.set(false);
    stop();
    scheme.set(true);
    expect(seen).toEqual([true, false]);
    expect(scheme.queries).toEqual(["(prefers-color-scheme: dark)"]);
    expect(scheme.listeners.size).toBe(0);
  });
});

describe("SinFlow colorMode", () => {
  test("puts the palette class on the root and follows a live prop and the system scheme", async () => {
    const scheme = fakeScheme(false);
    Reflect.set(globalThis, "matchMedia", scheme.matchMedia);
    const mode = signal<ColorMode | undefined>(undefined);
    const root = document.createElement("div");
    document.body.append(root);
    const app = mount(cc(() => <SinFlow class="mine" colorMode={mode.value} defaultNodes={[]} />), root);
    await settle();
    const pane = root.querySelector(".sinflow");
    expect(pane?.getAttribute("class")).toBe("sinflow light mine");
    mode.value = "dark";
    await settle();
    expect(pane?.getAttribute("class")).toBe("sinflow dark mine");
    mode.value = "system";
    await settle();
    expect(pane?.getAttribute("class")).toBe("sinflow light mine");
    scheme.set(true);
    await settle();
    expect(pane?.getAttribute("class")).toBe("sinflow dark mine");
    app.unmount();
    expect(scheme.listeners.size).toBe(0);
  });
});
