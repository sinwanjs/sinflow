import { rectsMeet } from "../interaction/math";
import type { Dimensions, Rect, Viewport } from "../types/geometry";
import type { Node } from "../types/nodes";

/** `next` when its items differ from `previous` (by identity, in order), else `previous`, so a list that did not change keeps its identity. Internal: the renderers' visible lists. */
export function sameItemsOr<T>(previous: readonly T[] | undefined, next: readonly T[]): readonly T[] {
  if (previous && previous.length === next.length && previous.every((item, index) => item === next[index])) return previous;
  return next;
}

/** The part of the flow the pane shows, in flow coordinates; `null` while the pane is not measured. Internal: `onlyRenderVisibleElements`. */
export function visibleFlowRect(viewport: Viewport, pane: Dimensions): Rect | null {
  if (pane.width <= 0 || pane.height <= 0) return null;
  return { x: -viewport.x / viewport.zoom, y: -viewport.y / viewport.zoom, width: pane.width / viewport.zoom, height: pane.height / viewport.zoom };
}

/**
 * Whether a node is drawn under `onlyRenderVisibleElements`: it overlaps
 * `view`, or it is not measured yet (it must render to be measured), or it is
 * being dragged. Everything is drawn while `view` is `null`. Internal: the
 * node renderer.
 */
export function isNodeVisible(node: Node, rect: Rect, view: Rect | null): boolean {
  if (view === null || node.dragging === true) return true;
  if (node.measured?.width === undefined || node.measured.height === undefined) return true;
  return rectsMeet(view, rect, false);
}

/**
 * Whether an edge is drawn under `onlyRenderVisibleElements`: the box around
 * both end nodes overlaps `view` (so a long edge across the view stays).
 * Everything is drawn while `view` is `null`. Internal: the edge renderer.
 */
export function isEdgeVisible(source: Rect, target: Rect, view: Rect | null): boolean {
  if (view === null) return true;
  const x = Math.min(source.x, target.x);
  const y = Math.min(source.y, target.y);
  const right = Math.max(source.x + source.width, target.x + target.width);
  const bottom = Math.max(source.y + source.height, target.y + target.height);
  return rectsMeet(view, { x, y, width: right - x, height: bottom - y }, false);
}
