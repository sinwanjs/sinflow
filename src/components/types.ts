import type { SinwanComponent } from "sinwan/component";
import type { ConnectionLineType, Edge } from "../types/edges";
import type { Position, XYPosition } from "../types/geometry";
import type { Handle, Node } from "../types/nodes";
import type { InternalNode, SinFlowInstance } from "../types/store";

/**
 * What a node component receives. Props are live: read `props.data.title`
 * where it is used and it follows the node.
 */
export type NodeProps<N extends Node = Node> = {
  id: string;
  type: N["type"] | undefined;
  data: N["data"];
  selected: boolean;
  dragging: boolean;
  draggable: boolean;
  selectable: boolean;
  deletable: boolean;
  isConnectable: boolean;
  positionAbsoluteX: number;
  positionAbsoluteY: number;
  width: number;
  height: number;
  zIndex: number;
  parentId: string | undefined;
  dragHandle: string | undefined;
  sourcePosition: Position | undefined;
  targetPosition: Position | undefined;
};

/** A component that draws one kind of node. */
export type NodeComponent<N extends Node = Node> = SinwanComponent<NodeProps<N>>;

/**
 * Node components by type key. Each key's component receives the props of
 * the node kind with that `type`, so a typo in a key or a component written
 * for another kind is a type error.
 */
export type NodeTypes<N extends Node = Node> = {
  [K in NonNullable<N["type"]>]?: NodeComponent<Extract<N, { type?: K }>>;
};

/**
 * What an edge component receives: its ends in flow coordinates and the sides
 * they sit on (ready for the path helpers), and the edge's fields. Props are
 * live. `markerStart`/`markerEnd` are ready-to-use `url(#…)` values.
 */
export type EdgeProps<E extends Edge = Edge> = {
  id: string;
  type: E["type"] | undefined;
  source: string;
  target: string;
  sourceHandleId: string | null;
  targetHandleId: string | null;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
  data: E["data"] | undefined;
  selected: boolean;
  animated: boolean;
  selectable: boolean;
  deletable: boolean;
  label: string | undefined;
  labelStyle: string | undefined;
  labelShowBg: boolean | undefined;
  labelBgStyle: string | undefined;
  labelBgPadding: readonly [x: number, y: number] | undefined;
  labelBgBorderRadius: number | undefined;
  markerStart: string | undefined;
  markerEnd: string | undefined;
  interactionWidth: number | undefined;
  class: string | undefined;
  style: string | undefined;
};

/** A component that draws one kind of edge. */
export type EdgeComponent<E extends Edge = Edge> = SinwanComponent<EdgeProps<E>>;

/** Edge components by type key, each receiving the props of the edge kind with that `type`. */
export type EdgeTypes<E extends Edge = Edge> = {
  [K in NonNullable<E["type"]>]?: EdgeComponent<Extract<E, { type?: K }>>;
};

/** Called once, when the canvas has measured its pane, with the flow's instance. */
export type OnInit<N extends Node = Node, E extends Edge = Edge> = (instance: SinFlowInstance<N, E>) => void;

/**
 * Called for problems the flow recovers from instead of throwing, with a
 * stable `code`: `"node-type-missing"`, `"node-parent-missing"` (a `parentId`
 * that is missing or makes a cycle; the node is drawn as top-level),
 * `"edge-type-missing"`, `"edge-node-missing"`, `"edge-handle-missing"`.
 */
export type OnError = (code: SinFlowErrorCode, message: string) => void;

/** The codes `onError` receives. */
export type SinFlowErrorCode =
  | "node-type-missing"
  | "node-parent-missing"
  | "edge-type-missing"
  | "edge-node-missing"
  | "edge-handle-missing";

/**
 * What a connection line component receives while a connection is drawn:
 * its start (the handle) and end (the pointer, or the handle it would snap
 * to), the sides, the line type, and whether the target is valid.
 */
export type ConnectionLineComponentProps<N extends Node = Node> = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromPosition: Position;
  toPosition: Position;
  connectionLineType: ConnectionLineType;
  connectionStatus: "valid" | "invalid" | null;
  fromNode: InternalNode<N>;
  fromHandle: Handle;
  toNode: InternalNode<N> | null;
  toHandle: Handle | null;
  pointer: XYPosition;
  style: string | undefined;
};

/** A component that draws the line shown while connecting. */
export type ConnectionLineComponent<N extends Node = Node> = SinwanComponent<ConnectionLineComponentProps<N>>;
