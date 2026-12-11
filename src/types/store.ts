import type { EdgeChange, NodeChange } from "./changes";
import type { Edge } from "./edges";
import type { Rect, Viewport, XYPosition } from "./geometry";
import type { Handle, Node } from "./nodes";

/** A tracked read: calling it in JSX, a `computed` or an `effect` subscribes to the value. */
export type Accessor<T> = () => T;

/** A new value, or a function from the current value to the new one. */
export type Updater<T> = T | ((current: T) => T);

/**
 * The store's view of a node. The object stays the same for as long as a node
 * with this `id` exists, so lists keyed by it never remount while the node
 * moves or changes.
 */
export type InternalNode<N extends Node = Node> = {
  readonly id: string;
  /** The current node object (tracked). */
  readonly node: Accessor<N>;
  /** The node's box in flow coordinates, parents and origin applied (tracked). */
  readonly rect: Accessor<Rect>;
  /** The node's handles, relative to its top-left corner: measured, else declared in `node.handles` (tracked). */
  readonly handles: Accessor<readonly Handle[]>;
  /** The z-index the node is drawn with: its `zIndex`, selection and sub flows applied per `zIndexMode` (tracked). */
  readonly z: Accessor<number>;
};

/** Receives the node changes a flow reports. */
export type OnNodesChange<N extends Node = Node> = (changes: NodeChange<N>[]) => void;

/** Receives the edge changes a flow reports. */
export type OnEdgesChange<E extends Edge = Edge> = (changes: EdgeChange<E>[]) => void;

/** Fields given to every edge added through the store; the edge's own fields win. */
export type DefaultEdgeOptions = Omit<Edge, "id" | "source" | "target" | "sourceHandle" | "targetHandle" | "selected">;

/**
 * How `fitView` frames the graph: `padding` (fraction, default 0.1), zoom
 * limits for this fit, hidden nodes (left out by default), or only `nodes`.
 */
export type FitViewOptions = {
  padding?: number;
  includeHiddenNodes?: boolean;
  minZoom?: number;
  maxZoom?: number;
  nodes?: readonly Pick<Node, "id">[];
};

/** What `deleteElements` is asked to delete. */
export type DeleteElementsParams = {
  nodes?: readonly Pick<Node, "id">[];
  edges?: readonly Pick<Edge, "id">[];
};

/** What `deleteElements` deleted: the nodes asked for and their children, and every edge touching them. */
export type DeleteElementsResult<N extends Node = Node, E extends Edge = Edge> = {
  deletedNodes: N[];
  deletedEdges: E[];
};

/** Deletes nodes and edges and resolves with what was deleted. */
export type DeleteElements<N extends Node = Node, E extends Edge = Edge> = (
  params: DeleteElementsParams,
) => Promise<DeleteElementsResult<N, E>>;

/** A flow as plain data: `toObject()` returns it, and it can be stored and loaded again. */
export type SinFlowJsonObject<N extends Node = Node, E extends Edge = Edge> = {
  nodes: N[];
  edges: E[];
  viewport: Viewport;
};

/**
 * The imperative API of a flow (`useSinFlow()`). Reads are untracked
 * snapshots; use the hooks (`useNodes`, `useViewport` …) for live values.
 * Writes go through the same change path as interactions, so a controlled
 * flow reports them to `onNodesChange`/`onEdgesChange`.
 */
export type SinFlowInstance<N extends Node = Node, E extends Edge = Edge> = {
  getNodes(): N[];
  getNode(id: string): N | undefined;
  getInternalNode(id: string): InternalNode<N> | undefined;
  setNodes(update: Updater<readonly N[]>): void;
  addNodes(nodes: N | readonly N[]): void;
  updateNode(id: string, update: Partial<N> | ((node: N) => Partial<N>)): void;
  updateNodeData(id: string, update: Partial<N["data"]> | ((node: N) => Partial<N["data"]>)): void;
  getEdges(): E[];
  getEdge(id: string): E | undefined;
  setEdges(update: Updater<readonly E[]>): void;
  addEdges(edges: E | readonly E[]): void;
  updateEdge(id: string, update: Partial<E> | ((edge: E) => Partial<E>)): void;
  updateEdgeData(id: string, update: Partial<NonNullable<E["data"]>> | ((edge: E) => Partial<NonNullable<E["data"]>>)): void;
  deleteElements: DeleteElements<N, E>;
  toObject(): SinFlowJsonObject<N, E>;
  getNodesBounds(nodes: readonly (Pick<Node, "id"> | string)[]): Rect;
  screenToFlowPosition(position: XYPosition): XYPosition;
  flowToScreenPosition(position: XYPosition): XYPosition;
  viewportInitialized(): boolean;
  getViewport(): Viewport;
  setViewport(viewport: Viewport): Promise<boolean>;
  getZoom(): number;
  zoomIn(): Promise<boolean>;
  zoomOut(): Promise<boolean>;
  zoomTo(zoom: number): Promise<boolean>;
  setCenter(x: number, y: number, options?: { zoom?: number }): Promise<boolean>;
  fitView(options?: FitViewOptions): Promise<boolean>;
  fitBounds(bounds: Rect, options?: { padding?: number }): Promise<boolean>;
};
