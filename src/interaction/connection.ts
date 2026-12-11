import type { Connection } from "../types/edges";
import type { Rect, XYPosition } from "../types/geometry";
import { ConnectionMode } from "../types/interaction";
import type { Handle } from "../types/nodes";
import type { InternalNode } from "../types/store";

/** A handle of a node: the end of a connection. */
export type HandleRef<N extends InternalNode = InternalNode> = { node: N; handle: Handle };

/** The center of a handle's box, in flow coordinates. Internal: connection targets. */
export function handleCenter(rect: Rect, handle: Handle): XYPosition {
  return { x: rect.x + handle.x + handle.width / 2, y: rect.y + handle.y + handle.height / 2 };
}

/**
 * Whether a connection from `from` may end on `to`: never the handle it
 * started on, and in `Strict` mode only a handle of the other type.
 * Internal: dragged and clicked connections.
 */
export function canPair(from: HandleRef, to: HandleRef, mode: ConnectionMode): boolean {
  if (mode === ConnectionMode.Strict && to.handle.type === from.handle.type) return false;
  return !(to.node.id === from.node.id && to.handle.id === from.handle.id && to.handle.type === from.handle.type);
}

/**
 * The handle closest to `pointer` (flow coordinates) within `radius` (flow
 * units) that a connection from `from` may end on: in `Strict` mode only
 * handles of the other type, never the handle it started on, never on a
 * hidden node. Internal: the connection gesture.
 */
export function findConnectionTarget<N extends InternalNode>(
  pointer: XYPosition,
  nodes: readonly N[],
  from: HandleRef<N>,
  radius: number,
  mode: ConnectionMode,
): HandleRef<N> | null {
  let best: HandleRef<N> | null = null;
  let bestDistance = radius;
  for (const node of nodes) {
    if (node.node().hidden) continue;
    const rect = node.rect();
    for (const handle of node.handles()) {
      if (!canPair(from, { node, handle }, mode)) continue;
      const center = handleCenter(rect, handle);
      const distance = Math.hypot(center.x - pointer.x, center.y - pointer.y);
      if (distance <= bestDistance) {
        best = { node, handle };
        bestDistance = distance;
      }
    }
  }
  return best;
}

/**
 * The connection between two handles, oriented from source to target: a
 * connection drawn backwards from a target handle is reversed. Internal: the
 * connection gesture.
 */
export function toConnection(from: HandleRef, to: HandleRef): Connection {
  const forward = from.handle.type === "source";
  const source = forward ? from : to;
  const target = forward ? to : from;
  return {
    source: source.node.id,
    sourceHandle: source.handle.id,
    target: target.node.id,
    targetHandle: target.handle.id,
  };
}
