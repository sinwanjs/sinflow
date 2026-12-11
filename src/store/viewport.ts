import type { Viewport, XYPosition } from "../types/geometry";

/** `zoom` limited to `[minZoom, maxZoom]`. */
export function clampZoom(zoom: number, minZoom: number, maxZoom: number): number {
  return Math.min(Math.max(zoom, minZoom), maxZoom);
}

/** True when both viewports have the same `x`, `y` and `zoom`. */
export function sameViewport(a: Viewport, b: Viewport): boolean {
  return a.x === b.x && a.y === b.y && a.zoom === b.zoom;
}

/** The viewport at `zoom` that keeps the flow point under the screen point `anchor` in place. */
export function zoomAround(viewport: Viewport, zoom: number, anchor: XYPosition): Viewport {
  const flowX = (anchor.x - viewport.x) / viewport.zoom;
  const flowY = (anchor.y - viewport.y) / viewport.zoom;
  return { x: anchor.x - flowX * zoom, y: anchor.y - flowY * zoom, zoom };
}
