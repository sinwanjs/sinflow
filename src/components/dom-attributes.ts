import type { DomAttributes } from "../types/a11y";

const RESERVED = new Set(["class", "style", "id", "data-id"]);

/**
 * Sets `attributes` on `element` (values as strings) and removes the ones a
 * previous call set that are now gone or `undefined`. The renderer's own
 * attributes (`class`, `style`, `id`, `data-id`) are never touched. Returns
 * the names now set, for the next call. Internal: the node and edge wrappers.
 */
export function applyDomAttributes(element: Element, attributes: DomAttributes | undefined, previous: ReadonlySet<string>): Set<string> {
  const applied = new Set<string>();
  for (const [name, value] of Object.entries(attributes ?? {})) {
    if (RESERVED.has(name.toLowerCase()) || value === undefined) continue;
    element.setAttribute(name, String(value));
    applied.add(name);
  }
  for (const name of previous) {
    if (!applied.has(name)) element.removeAttribute(name);
  }
  return applied;
}
