import type { Edge } from "./edges";
import type { Dimensions, XYPosition } from "./geometry";
import type { Node } from "./nodes";

/** A node was added; inserted at `index`, or appended. */
export type NodeAddChange<N extends Node = Node> = { type: "add"; item: N; index?: number };

/** A node was removed. */
export type NodeRemoveChange = { type: "remove"; id: string };

/** A node was swapped for a new object with the same id. */
export type NodeReplaceChange<N extends Node = Node> = { type: "replace"; id: string; item: N };

/** A node was selected or deselected. */
export type NodeSelectionChange = { type: "select"; id: string; selected: boolean };

/** A node moved, or started or stopped being dragged. */
export type NodePositionChange = {
  type: "position";
  id: string;
  position?: XYPosition;
  dragging?: boolean;
};

/**
 * A node was measured or resized. `setAttributes` also writes the size to the
 * node's `width` and `height` (both, or only the one named).
 */
export type NodeDimensionChange = {
  type: "dimensions";
  id: string;
  dimensions?: Dimensions;
  resizing?: boolean;
  setAttributes?: boolean | "width" | "height";
};

/** Every change a flow reports for nodes, told apart by `type`. */
export type NodeChange<N extends Node = Node> =
  | NodeAddChange<N>
  | NodeRemoveChange
  | NodeReplaceChange<N>
  | NodeSelectionChange
  | NodePositionChange
  | NodeDimensionChange;

/** An edge was added; inserted at `index`, or appended. */
export type EdgeAddChange<E extends Edge = Edge> = { type: "add"; item: E; index?: number };

/** An edge was removed. */
export type EdgeRemoveChange = { type: "remove"; id: string };

/** An edge was swapped for a new object with the same id. */
export type EdgeReplaceChange<E extends Edge = Edge> = { type: "replace"; id: string; item: E };

/** An edge was selected or deselected. */
export type EdgeSelectionChange = { type: "select"; id: string; selected: boolean };

/** Every change a flow reports for edges, told apart by `type`. */
export type EdgeChange<E extends Edge = Edge> =
  | EdgeAddChange<E>
  | EdgeRemoveChange
  | EdgeReplaceChange<E>
  | EdgeSelectionChange;
