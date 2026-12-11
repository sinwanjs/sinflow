import { Position, type Rect, type XYPosition } from "../types/geometry";
import type { Handle, HandleType } from "../types/nodes";

/** Where an edge starts and ends, in flow coordinates, and the sides it leaves and enters. */
export type EdgePosition = {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
};

/** What `getEdgePosition` needs of each end node: its box and its handles. */
export type EdgeEnd = { rect: Rect; handles: readonly Handle[] };

/** The point on a handle's box where edges attach: the middle of the side it sits on. Internal: used by `getEdgePosition`. */
export function getHandlePoint(rect: Rect, handle: Handle): XYPosition {
  const x = rect.x + handle.x;
  const y = rect.y + handle.y;
  switch (handle.position) {
    case Position.Left:
      return { x, y: y + handle.height / 2 };
    case Position.Right:
      return { x: x + handle.width, y: y + handle.height / 2 };
    case Position.Top:
      return { x: x + handle.width / 2, y };
    case Position.Bottom:
      return { x: x + handle.width / 2, y: y + handle.height };
  }
}

/** The handle of `type` with `id`, or the first of that type when `id` is null or missing. Internal: used by `getEdgePosition`. */
export function findHandle(handles: readonly Handle[], type: HandleType, id: string | null | undefined): Handle | undefined {
  const ofType = handles.filter((handle) => handle.type === type);
  return id === null || id === undefined ? ofType[0] : ofType.find((handle) => handle.id === id);
}

/**
 * The ends of an edge from the source node's source handle to the target
 * node's target handle, or `null` when a handle is missing (not measured yet,
 * or no handle with that id). Internal: used by the edge renderer.
 */
export function getEdgePosition(
  source: EdgeEnd,
  target: EdgeEnd,
  sourceHandle: string | null | undefined,
  targetHandle: string | null | undefined,
): EdgePosition | null {
  const from = findHandle(source.handles, "source", sourceHandle);
  const to = findHandle(target.handles, "target", targetHandle);
  if (!from || !to) return null;
  const start = getHandlePoint(source.rect, from);
  const end = getHandlePoint(target.rect, to);
  return {
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
    sourcePosition: from.position,
    targetPosition: to.position,
  };
}
