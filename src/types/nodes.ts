import type { DomAttributes } from "./a11y";
import type { CoordinateExtent, Dimensions, NodeOrigin, Position, XYPosition } from "./geometry";

/** The shape every node's `data` must have: a plain record. */
export type NodeData = Record<string, unknown>;

/** A handle either starts connections (`"source"`) or receives them (`"target"`). */
export type HandleType = "source" | "target";

/** A handle declared on a node before it is measured, relative to the node's top-left corner. */
export type NodeHandle = {
  id?: string | null;
  type: HandleType;
  position: Position;
  x: number;
  y: number;
  width?: number;
  height?: number;
};

/** A measured handle: which node it belongs to and its box relative to that node's top-left corner. */
export type Handle = {
  id: string | null;
  nodeId: string;
  type: HandleType;
  position: Position;
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * A node of the graph. `D` is the shape of its `data`, `T` the key of its
 * node type, so each node type can carry its own data.
 */
export type Node<D extends NodeData = NodeData, T extends string = string> = {
  id: string;
  position: XYPosition;
  data: D;
  type?: T;
  sourcePosition?: Position;
  targetPosition?: Position;
  hidden?: boolean;
  selected?: boolean;
  dragging?: boolean;
  resizing?: boolean;
  draggable?: boolean;
  selectable?: boolean;
  connectable?: boolean;
  deletable?: boolean;
  focusable?: boolean;
  dragHandle?: string;
  width?: number;
  height?: number;
  initialWidth?: number;
  initialHeight?: number;
  measured?: Partial<Dimensions>;
  parentId?: string;   
  zIndex?: number;
  extent?: "parent" | CoordinateExtent;
  expandParent?: boolean;
  origin?: NodeOrigin;
  handles?: readonly NodeHandle[];
  ariaLabel?: string;
  ariaRole?: string;
  domAttributes?: DomAttributes;
  class?: string;
  style?: string;
};
