import type { CoordinateExtent, Dimensions, Rect, SnapGrid, Viewport, XYPosition } from "../types/geometry";

/** `position` moved to the nearest grid point of `grid`. Internal: node dragging. */
export function snapPosition(position: XYPosition, grid: SnapGrid): XYPosition {
  const [x, y] = grid;
  return { x: x * Math.round(position.x / x), y: y * Math.round(position.y / y) };
}

/**
 * `position` kept inside `extent` for a box of `size`: its top-left corner no
 * further than the extent's minimum, its far side no further than the
 * maximum. Internal: node dragging (`nodeExtent`, `extent`).
 */
export function clampPosition(position: XYPosition, extent: CoordinateExtent, size: Dimensions): XYPosition {
  const [[minX, minY], [maxX, maxY]] = extent;
  return {
    x: Math.min(Math.max(position.x, minX), Math.max(minX, maxX - size.width)),
    y: Math.min(Math.max(position.y, minY), Math.max(minY, maxY - size.height)),
  };
}

/** The rectangle with corners `a` and `b`, whichever way they lie. Internal: the selection box. */
export function rectFromPoints(a: XYPosition, b: XYPosition): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

/** True when `inner` lies entirely inside `outer` (`full`), or when they overlap at all. Internal: box selection. */
export function rectsMeet(outer: Rect, inner: Rect, full: boolean): boolean {
  if (full) {
    return (
      inner.x >= outer.x &&
      inner.y >= outer.y &&
      inner.x + inner.width <= outer.x + outer.width &&
      inner.y + inner.height <= outer.y + outer.height
    );
  }
  return (
    inner.x < outer.x + outer.width &&
    inner.x + inner.width > outer.x &&
    inner.y < outer.y + outer.height &&
    inner.y + inner.height > outer.y
  );
}

/** A rectangle in screen pixels of the pane, converted to flow coordinates. Internal: box selection. */
export function screenRectToFlow(rect: Rect, viewport: Viewport): Rect {
  return {
    x: (rect.x - viewport.x) / viewport.zoom,
    y: (rect.y - viewport.y) / viewport.zoom,
    width: rect.width / viewport.zoom,
    height: rect.height / viewport.zoom,
  };
}

function clampAxis(translate: number, paneSize: number, min: number, max: number, zoom: number): number {
  const lowest = paneSize - max * zoom;
  const highest = 0 - min * zoom;
  if (lowest > highest) return (lowest + highest) / 2;
  return Math.min(Math.max(translate, lowest), highest);
}

/**
 * `viewport` moved so the pane shows nothing outside `extent`; when the extent
 * is smaller than the pane on an axis, it is centered on that axis. Internal:
 * the store's `translateExtent`.
 */
export function clampViewport(viewport: Viewport, pane: Dimensions, extent: CoordinateExtent): Viewport {
  const [[minX, minY], [maxX, maxY]] = extent;
  return {
    x: clampAxis(viewport.x, pane.width, minX, maxX, viewport.zoom),
    y: clampAxis(viewport.y, pane.height, minY, maxY, viewport.zoom),
    zoom: viewport.zoom,
  };
}
