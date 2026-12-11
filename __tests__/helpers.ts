import { Window } from "happy-dom";

let current: Window | null = null;

/** Installs a fresh happy-dom window and the DOM globals sinflow uses (pointer, wheel, resize). */
export function setupDom(): Window {
  const win = new Window({ url: "https://sinflow.test/" });
  current = win;
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    SVGElement: win.SVGElement,
    Element: win.Element,
    Node: win.Node,
    Text: win.Text,
    Comment: win.Comment,
    DocumentFragment: win.DocumentFragment,
    DOMRect: win.DOMRect,
    Event: win.Event,
    KeyboardEvent: win.KeyboardEvent,
    MouseEvent: win.MouseEvent,
    PointerEvent: win.PointerEvent,
    WheelEvent: win.WheelEvent,
    FocusEvent: win.FocusEvent,
    CustomEvent: win.CustomEvent,
    ResizeObserver: win.ResizeObserver,
    MutationObserver: win.MutationObserver,
    getComputedStyle: win.getComputedStyle.bind(win),
    requestAnimationFrame: win.requestAnimationFrame.bind(win),
    cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  });
  return win;
}

/** Empties the document and closes the window opened by `setupDom`. */
export async function teardownDom(): Promise<void> {
  if (!current) return;
  current.document.body.innerHTML = "";
  await current.happyDOM.close();
  current = null;
}

/** Lets queued microtasks run, so effects scheduled by a signal write have flushed. */
export async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
