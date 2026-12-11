import type { Connection, Edge } from "./edges";
import type { Position, Viewport, XYPosition } from "./geometry";
import type { Handle, HandleType, Node } from "./nodes";
import type { InternalNode } from "./store";

/** Which handles a connection may end on: `Strict` only on a handle of the other type, `Loose` on any handle. */
export const ConnectionMode = {
  Strict: "strict",
  Loose: "loose",
} as const;

/** One of the `ConnectionMode` values. */
export type ConnectionMode = (typeof ConnectionMode)[keyof typeof ConnectionMode];

/** What scrolling does when `panOnScroll` is on: pan both ways, or only one way. */
export const PanOnScrollMode = {
  Free: "free",
  Vertical: "vertical",
  Horizontal: "horizontal",
} as const;

/** One of the `PanOnScrollMode` values. */
export type PanOnScrollMode = (typeof PanOnScrollMode)[keyof typeof PanOnScrollMode];

/** Which nodes a selection rectangle selects: those `Full`y inside it, or those it touches (`Partial`). */
export const SelectionMode = {
  Full: "full",
  Partial: "partial",
} as const;

/** One of the `SelectionMode` values. */
export type SelectionMode = (typeof SelectionMode)[keyof typeof SelectionMode];

/**
 * A key, a combination with `+` (`"Meta+s"`), or several alternatives. Names
 * are `KeyboardEvent.key` or `KeyboardEvent.code` values, compared without case.
 */
export type KeyCode = string | readonly string[];

/** No connection is being drawn. */
export type NoConnection = { inProgress: false };

/**
 * A connection being drawn from a handle: where it starts, where the pointer
 * is, and the handle it would end on, if any, with whether that is allowed.
 */
export type ConnectionInProgress<N extends Node = Node> = {
  inProgress: true;
  isValid: boolean | null;
  from: XYPosition;
  fromHandle: Handle;
  fromPosition: Position;
  fromNode: InternalNode<N>;
  to: XYPosition;
  toHandle: Handle | null;
  toPosition: Position;
  toNode: InternalNode<N> | null;
  pointer: XYPosition;
};

/** The state of drawing a connection (`useConnection`). */
export type ConnectionState<N extends Node = Node> = NoConnection | ConnectionInProgress<N>;

/** A connection of a handle or node, with the edge that makes it. */
export type HandleConnection = Connection & { edgeId: string };

/** A connection of a node, with the edge that makes it. */
export type NodeConnection = Connection & { edgeId: string };

/** Decides whether a connection may be made. */
export type IsValidConnection<E extends Edge = Edge> = (connection: Connection | E) => boolean;

/** Called with the connection when the pointer is released over a valid handle. */
export type OnConnect = (connection: Connection) => void;

/** Where a connection started. */
export type OnConnectStartParams = { nodeId: string; handleId: string | null; handleType: HandleType };

/** Called when the pointer goes down on a connectable handle. */
export type OnConnectStart = (event: PointerEvent, params: OnConnectStartParams) => void;

/** Called when the pointer is released, connected or not, with the last connection state. */
export type OnConnectEnd<N extends Node = Node> = (event: PointerEvent, connectionState: ConnectionInProgress<N>) => void;

/** Called with the edge and its new ends when one of its ends is dropped on a valid handle. */
export type OnReconnect<E extends Edge = Edge> = (oldEdge: E, newConnection: Connection) => void;

/**
 * Runs before deleting: resolve `false` to cancel, `true` to delete as asked,
 * or the nodes and edges to delete instead.
 */
export type OnBeforeDelete<N extends Node = Node, E extends Edge = Edge> = (params: {
  nodes: N[];
  edges: E[];
}) => Promise<boolean | { nodes: N[]; edges: E[] }>;

/** Called after nodes and edges were deleted. */
export type OnDelete<N extends Node = Node, E extends Edge = Edge> = (params: { nodes: N[]; edges: E[] }) => void;

/** Called after nodes were deleted. */
export type OnNodesDelete<N extends Node = Node> = (nodes: N[]) => void;

/** Called after edges were deleted. */
export type OnEdgesDelete<E extends Edge = Edge> = (edges: E[]) => void;

/** Called while the viewport moves (pan or zoom by the user), and at its start and end. */
export type OnMove = (event: Event | null, viewport: Viewport) => void;

/** Called while nodes are dragged: the node under the pointer and every node that moves. */
export type OnNodeDrag<N extends Node = Node> = (event: PointerEvent, node: N, nodes: N[]) => void;

/** A pointer event on a node. */
export type NodeMouseHandler<N extends Node = Node> = (event: MouseEvent, node: N) => void;

/** A pointer event on an edge. */
export type EdgeMouseHandler<E extends Edge = Edge> = (event: MouseEvent, edge: E) => void;

/** Called while several selected nodes are dragged together. */
export type SelectionDragHandler<N extends Node = Node> = (event: PointerEvent, nodes: N[]) => void;

/** Called with the selected nodes and edges whenever the selection changes. */
export type OnSelectionChangeFunc<N extends Node = Node, E extends Edge = Edge> = (params: { nodes: N[]; edges: E[] }) => void;
