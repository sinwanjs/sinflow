import { Position, type Dimensions, type Rect, type Viewport, type XYPosition } from "../types/geometry";
import type { Align, ControlPosition, ResizeControlDirection, ResizeParams } from "../types/overlays";

const ALIGN: Record<Align, number> = { start: 0, center: 0.5, end: 1 };

/** A flow rectangle in pane pixels. Internal: toolbars. */
export function rectToScreen(rect: Rect, viewport: Viewport): Rect {
  return {
    x: rect.x * viewport.zoom + viewport.x,
    y: rect.y * viewport.zoom + viewport.y,
    width: rect.width * viewport.zoom,
    height: rect.height * viewport.zoom,
  };
}

/**
 * The CSS transform that puts a toolbar `offset` pixels outside `rect`
 * (pane pixels) on side `position`, aligned to the start, middle or end of
 * that side. Internal: `NodeToolbar`.
 */
export function toolbarTransform(rect: Rect, position: Position, offset: number, align: Align): string {
  const share = ALIGN[align];
  const percent = share * 100;
  switch (position) {
    case Position.Bottom:
      return `translate(${rect.x + rect.width * share}px,${rect.y + rect.height + offset}px) translate(-${percent}%,0)`;
    case Position.Left:
      return `translate(${rect.x - offset}px,${rect.y + rect.height * share}px) translate(-100%,-${percent}%)`;
    case Position.Right:
      return `translate(${rect.x + rect.width + offset}px,${rect.y + rect.height * share}px) translate(0,-${percent}%)`;
    default:
      return `translate(${rect.x + rect.width * share}px,${rect.y - offset}px) translate(-${percent}%,-100%)`;
  }
}

/** The CSS transform that puts a toolbar's alignment point on `point` (pane pixels). Internal: `EdgeToolbar`. */
export function pointTransform(point: XYPosition, alignX: Align, alignY: Align): string {
  return `translate(${point.x}px,${point.y}px) translate(-${ALIGN[alignX] * 100}%,-${ALIGN[alignY] * 100}%)`;
}

/** How a control moves each axis: `-1` for the left or top edge, `1` for the right or bottom edge, `0` for none. */
export type ResizeAxes = readonly [x: -1 | 0 | 1, y: -1 | 0 | 1];

/** The axes a control at `position` resizes, limited to one axis by `direction`. Internal: resize controls. */
export function resizeAxes(position: ControlPosition, direction: ResizeControlDirection | undefined): ResizeAxes {
  const x = position.includes("left") ? -1 : position.includes("right") ? 1 : 0;
  const y = position.includes("top") ? -1 : position.includes("bottom") ? 1 : 0;
  return [direction === "vertical" ? 0 : x, direction === "horizontal" ? 0 : y];
}

/** Size limits of a resize, in flow units. */
export type ResizeLimits = { minWidth: number; minHeight: number; maxWidth: number; maxHeight: number };

/**
 * `limits` narrowed so the box stays inside a parent of size `parent`
 * (positions relative to it): the moving edges may not cross the parent's
 * sides. Internal: resize controls of nodes with `extent: "parent"`.
 */
export function limitToParent(start: ResizeParams, axes: ResizeAxes, limits: ResizeLimits, parent: Dimensions): ResizeLimits {
  const [x, y] = axes;
  const roomX = x === -1 ? start.x + start.width : parent.width - start.x;
  const roomY = y === -1 ? start.y + start.height : parent.height - start.y;
  return { ...limits, maxWidth: Math.min(limits.maxWidth, roomX), maxHeight: Math.min(limits.maxHeight, roomY) };
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/**
 * The box after moving the edges of `axes` by `delta` (flow units) from
 * `start`: sizes clamped to `limits`, the opposite edge kept in place, and
 * with `keepAspectRatio` the start's ratio kept (the axis that changed more
 * leads). Internal: resize controls.
 */
export function resizeBox(start: ResizeParams, delta: XYPosition, axes: ResizeAxes, limits: ResizeLimits, keepAspectRatio: boolean): ResizeParams {
  const [x, y] = axes;
  let width = start.width + x * delta.x;
  let height = start.height + y * delta.y;
  if (keepAspectRatio) {
    const ratio = start.width > 0 && start.height > 0 ? start.width / start.height : 1;
    const widthLeads = y === 0 || (x !== 0 && Math.abs(width - start.width) >= Math.abs(height - start.height) * ratio);
    if (widthLeads) height = width / ratio;
    else width = height * ratio;
    const lowest = Math.max(limits.minWidth, limits.minHeight * ratio);
    const highest = Math.min(limits.maxWidth, limits.maxHeight * ratio);
    width = clamp(width, lowest, highest);
    height = width / ratio;
  } else {
    width = clamp(width, limits.minWidth, limits.maxWidth);
    height = clamp(height, limits.minHeight, limits.maxHeight);
  }
  return {
    x: x === -1 ? start.x + start.width - width : start.x,
    y: y === -1 ? start.y + start.height - height : start.y,
    width,
    height,
  };
}
