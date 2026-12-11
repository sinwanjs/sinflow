import type { ArrowDirection } from "../types/a11y";
import type { KeyCode } from "../types/interaction";

type Modifiers = Pick<MouseEvent, "shiftKey" | "ctrlKey" | "altKey" | "metaKey">;

type KeyLike = Modifiers & Pick<KeyboardEvent, "key" | "code">;

const MODIFIERS: Readonly<Record<string, (event: Modifiers) => boolean>> = {
  shift: (event) => event.shiftKey,
  control: (event) => event.ctrlKey,
  ctrl: (event) => event.ctrlKey,
  alt: (event) => event.altKey,
  meta: (event) => event.metaKey,
};

function list(keyCode: KeyCode): readonly string[] {
  return typeof keyCode === "string" ? [keyCode] : keyCode;
}

function matchesCombo(event: KeyLike, combo: string): boolean {
  const parts = combo.split("+").map((part) => part.trim().toLowerCase());
  const main = parts.at(-1) ?? "";
  const required = parts.slice(0, -1);
  const key = event.key.toLowerCase();
  const code = event.code.toLowerCase();
  const mainMatches = main === key || main === code || (main === "space" && key === " ");
  return mainMatches && required.every((modifier) => MODIFIERS[modifier]?.(event) ?? false);
}

/** True when the keyboard event is one of the keys or combinations of `keyCode`. Internal: `useKeyPress` and the canvas keys. */
export function matchesKeyCode(event: KeyLike, keyCode: KeyCode): boolean {
  return list(keyCode).some((combo) => matchesCombo(event, combo));
}

/**
 * True when one of the plain modifier keys of `keyCode` (`Shift`, `Control`,
 * `Alt`, `Meta`) is held during a pointer event. Internal: selection and
 * multi-selection keys on pointer events.
 */
export function modifierHeld(event: Modifiers, keyCode: KeyCode): boolean {
  return list(keyCode).some((name) => MODIFIERS[name.trim().toLowerCase()]?.(event) ?? false);
}

/** True when the event target is a text field or editable content, where shortcuts must not fire. Internal: the canvas keys. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']") !== null;
}

/** `"Meta"` on Apple platforms, `"Control"` elsewhere: the key that adds to a selection. Internal: the default multi-selection key. */
export function defaultMultiSelectionKey(platform: string): KeyCode {
  return /mac|iphone|ipad|ipod/i.test(platform) ? "Meta" : "Control";
}

/** The unit step of an arrow key and its direction's name, or `null` for any other key. Internal: keyboard moves of the selection. */
export function arrowStep(key: string): { direction: ArrowDirection; x: number; y: number } | null {
  switch (key) {
    case "ArrowUp":
      return { direction: "up", x: 0, y: -1 };
    case "ArrowDown":
      return { direction: "down", x: 0, y: 1 };
    case "ArrowLeft":
      return { direction: "left", x: -1, y: 0 };
    case "ArrowRight":
      return { direction: "right", x: 1, y: 0 };
    default:
      return null;
  }
}
