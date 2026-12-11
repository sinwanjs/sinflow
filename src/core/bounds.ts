import type { Dimensions, NodeOrigin, Rect, Viewport, XYPosition } from "../types/geometry";
import type { Node } from "../types/nodes";

/**
 * Options of `getNodesBounds`. `nodeOrigin` (default `[0, 0]`) applies to
 * nodes without their own `origin`. `nodeLookup` resolves `parentId`; it
 * defaults to the nodes passed in, so pass every node when measuring a subset
 * of children.
 */
export type GetNodesBoundsOptions = {
  nodeOrigin?: NodeOrigin;
  nodeLookup?: NodeLookup;
};

/** Finds a node by id; a `Map` of nodes is one. */
export type NodeLookup = { get(id: string): Node | undefined };

/** A node's size: measured, else `width`/`height`, else `initialWidth`/`initialHeight`, else 0. */
export function getNodeDimensions(node: Node): Dimensions {
  return {
    width: node.measured?.width ?? node.width ?? node.initialWidth ?? 0,
    height: node.measured?.height ?? node.height ?? node.initialHeight ?? 0,
  };
}

function topLeft(
  node: Node,
  lookup: NodeLookup,
  nodeOrigin: NodeOrigin,
  visiting: ReadonlySet<string>,
  strict: boolean,
): XYPosition {
  let base: XYPosition = { x: 0, y: 0 };
  if (node.parentId !== undefined) {
    const parent = lookup.get(node.parentId);
    const cycle = visiting.has(node.parentId) || node.parentId === node.id;
    if (strict && cycle) throw new Error(`sinflow: node "${node.id}" is its own ancestor (parentId cycle)`);
    if (strict && !parent) throw new Error(`sinflow: parent "${node.parentId}" of node "${node.id}" was not found`);
    if (parent && !cycle) base = topLeft(parent, lookup, nodeOrigin, new Set([...visiting, node.id]), strict);
  }
  const [originX, originY] = node.origin ?? nodeOrigin;
  const { width, height } = getNodeDimensions(node);
  return { x: base.x + node.position.x - originX * width, y: base.y + node.position.y - originY * height };
}

/**
 * A node's top-left corner in flow coordinates: its parent's top-left corner
 * (if any) plus `position`, minus `origin * size`. Throws on a missing parent
 * or a parent cycle; with `strict: false` such a node is placed as if it had
 * no parent. Internal: used by `getNodesBounds` (strict) and the store
 * (lenient, so the canvas draws around bad data).
 */
export function getNodeTopLeft(node: Node, lookup: NodeLookup, nodeOrigin: NodeOrigin, strict = true): XYPosition {
  return topLeft(node, lookup, nodeOrigin, new Set(), strict);
}

/** Why a node's `parentId` cannot be used: a missing parent, a cycle, or `null` when it is fine. Internal: the node renderer's error report. */
export function parentProblem(node: Node, lookup: NodeLookup): "missing" | "cycle" | null {
  const seen = new Set([node.id]);
  let current: Node | undefined = node;
  while (current?.parentId !== undefined) {
    if (seen.has(current.parentId)) return "cycle";
    seen.add(current.parentId);
    const parent: Node | undefined = lookup.get(current.parentId);
    if (!parent) return "missing";
    current = parent;
  }
  return null;
}

/**
 * The smallest rectangle around `nodes`, in flow coordinates. A child's
 * `position` is relative to its parent's top-left corner. Empty input gives a
 * zero rectangle at the origin. Throws on a missing parent or a parent cycle.
 */
export function getNodesBounds(nodes: readonly Node[], options: GetNodesBoundsOptions = {}): Rect {
  if (nodes.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const { nodeOrigin = [0, 0], nodeLookup = new Map(nodes.map((node) => [node.id, node])) } = options;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const { x, y } = getNodeTopLeft(node, nodeLookup, nodeOrigin);
    const { width, height } = getNodeDimensions(node);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * The viewport that centers `bounds` in a `width` by `height` pane, zoomed to
 * fit with `padding` (a fraction of the bounds, default 0.1) and clamped to
 * `[minZoom, maxZoom]`.
 */
export function getViewportForBounds(
  bounds: Rect,
  width: number,
  height: number,
  minZoom: number,
  maxZoom: number,
  padding = 0.1,
): Viewport {
  const fit = Math.min(width / (bounds.width * (1 + padding)), height / (bounds.height * (1 + padding)));
  const zoom = Math.min(Math.max(fit, minZoom), maxZoom);
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  return { x: width / 2 - centerX * zoom, y: height / 2 - centerY * zoom, zoom };
}
