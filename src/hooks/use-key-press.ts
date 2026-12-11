import { onDispose } from "sinwan/component";
import { signal, type Signal } from "sinwan/reactivity";
import { isEditableTarget, matchesKeyCode } from "../interaction/keys";
import type { KeyCode } from "../types/interaction";

/** Options of `useKeyPress`: where to listen (default `document`), and whether keys count while typing in a field when a modifier is held. */
export type UseKeyPressOptions = {
  target?: Window | Document | HTMLElement | null;
  actInsideInputWithModifier?: boolean;
};

/**
 * True while one of the keys (or combinations) of `keyCode` is held; `null`
 * never matches. Keys typed in a text field do not count, unless a modifier
 * is held and `actInsideInputWithModifier` is on (the default). The listeners
 * are removed with the component. Call it in a component setup.
 */
export function useKeyPress(keyCode: KeyCode | null, options: UseKeyPressOptions = {}): Readonly<Signal<boolean>> {
  const pressed = signal(false);
  const target = options.target === undefined ? document : options.target;
  if (keyCode === null || target === null) return pressed;
  const allowInInput = options.actInsideInputWithModifier !== false;
  const onDown = (event: Event) => {
    if (!(event instanceof KeyboardEvent) || !matchesKeyCode(event, keyCode)) return;
    const modifier = event.ctrlKey || event.metaKey || event.altKey;
    if (isEditableTarget(event.target) && !(allowInInput && modifier)) return;
    pressed.value = true;
  };
  const onUp = (event: Event) => {
    if (event instanceof KeyboardEvent && matchesKeyCode(event, keyCode)) pressed.value = false;
  };
  const reset = () => {
    pressed.value = false;
  };
  target.addEventListener("keydown", onDown);
  target.addEventListener("keyup", onUp);
  window.addEventListener("blur", reset);
  onDispose(() => {
    target.removeEventListener("keydown", onDown);
    target.removeEventListener("keyup", onUp);
    window.removeEventListener("blur", reset);
  });
  return pressed;
}
