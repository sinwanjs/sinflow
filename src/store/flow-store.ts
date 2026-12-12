import { computed, getActiveEffectScope, setActiveEffectScope, signal, type Computed, type EffectScope, type Signal } from "sinwan/reactivity";
import { getNodeDimensions, getNodeTopLeft, type NodeLookup } from "../core/bounds";
import type { AriaLabelConfig } from "../types/a11y";
import type { ZIndexMode } from "../types/display";
import { withAriaLabelDefaults } from "./aria-labels";
import { visibleFlowRect } from "./visibility";
import { nodeZIndex, type ZIndexSettings } from "./z-index";
import { applyEdgeChanges, applyNodeChanges } from "../core/changes";
import type { EdgeChange, NodeChange } from "../types/changes";
import type { Edge } from "../types/edges";
import type { CoordinateExtent, Dimensions, NodeOrigin, Rect, Viewport } from "../types/geometry";
import type { ConnectionState, OnBeforeDelete, OnDelete, OnEdgesDelete, OnMove, OnNodesDelete, OnSelectionChangeFunc } from "../types/interaction";
import { clampViewport } from "../interaction/math";
import type { Handle, Node } from "../types/nodes";
import type { DefaultEdgeOptions, InternalNode, OnEdgesChange, OnNodesChange, Updater } from "../types/store";
import { createCollection, type Collection, type Entry } from "./collection";
import { diffById } from "./diff";
import { clampZoom, sameViewport } from "./viewport";

/**
 * Settings of a flow store. Every field is read when it is used, not copied:
 * pass a component's live props (or getters over them) and the store follows
 * them. `controlledNodes`/`controlledEdges` mean the app owns that list (it
 * passes `nodes` and applies the changes it receives); otherwise the store
 * applies them itself.
 */
export type FlowStoreOptions<N extends Node = Node, E extends Edge = Edge> = {
  defaultNodes?: readonly N[] | undefined;
  defaultEdges?: readonly E[] | undefined;
  controlledNodes?: boolean | undefined;
  controlledEdges?: boolean | undefined;
  onNodesChange?: OnNodesChange<N> | undefined;
  onEdgesChange?: OnEdgesChange<E> | undefined;
  nodeOrigin?: NodeOrigin | undefined;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  defaultViewport?: Viewport | undefined;
  defaultEdgeOptions?: DefaultEdgeOptions | undefined;
  translateExtent?: CoordinateExtent | undefined;
  nodesDraggable?: boolean | undefined;
  nodesConnectable?: boolean | undefined;
  elementsSelectable?: boolean | undefined;
  zIndexMode?: ZIndexMode | undefined;
  elevateNodesOnSelect?: boolean | undefined;
  elevateEdgesOnSelect?: boolean | undefined;
  nodesFocusable?: boolean | undefined;
  edgesFocusable?: boolean | undefined;
  disableKeyboardA11y?: boolean | undefined;
  autoPanOnNodeFocus?: boolean | undefined;
  ariaLabelConfig?: Partial<AriaLabelConfig> | undefined;
  onlyRenderVisibleElements?: boolean | undefined;
  onBeforeDelete?: OnBeforeDelete<N, E> | undefined;
  onDelete?: OnDelete<N, E> | undefined;
  onNodesDelete?: OnNodesDelete<N> | undefined;
  onEdgesDelete?: OnEdgesDelete<E> | undefined;
};

/** Callbacks for the start, steps and end of a viewport move by the user. */
export type ViewportListener = { onStart?: OnMove | undefined; onChange?: OnMove | undefined; onEnd?: OnMove | undefined };

/** The state of one flow: nodes, edges, viewport and pane, with the change path every write goes through. */
export type FlowStore<N extends Node = Node, E extends Edge = Edge> = {
  /** Unique per store (`sinflow-1`, …); prefixes the ids of SVG markers. */
  readonly id: string;
  /** The current value of a setting: the last bound layer that defines it, else the creation options. */
  option<K extends keyof FlowStoreOptions<N, E>>(key: K): FlowStoreOptions<N, E>[K];
  /** Layers `options` over the creation options until the returned function is called (a `SinFlow` inside a `SinFlowProvider`). */
  bind(options: FlowStoreOptions<N, E>): () => void;
  /** Node objects in order (tracked). */
  nodes(): N[];
  /** Edge objects in order (tracked). */
  edges(): E[];
  /** Finds a node by id, tracked; for checking `parentId` chains. */
  readonly lookup: NodeLookup;
  /** Stable internal nodes in order (tracked: membership and order). */
  internalNodes(): readonly InternalNode<N>[];
  /** The internal node with this id (tracked: membership). */
  internalNode(id: string): InternalNode<N> | undefined;
  /** Edge entries in order (tracked: membership and order); each holds the edge in a signal. */
  edgeEntries(): readonly Entry<E>[];
  /** The current node objects, untracked. */
  peekNodes(): N[];
  /** The current edge objects, untracked. */
  peekEdges(): E[];
  /** Stores the measured handles of a node, relative to its top-left corner; no write when they did not change. */
  setNodeHandles(id: string, handles: readonly Handle[]): void;
  /** Registers how to measure a node again (its rendered wrapper does); returns the unregister function. */
  registerNodeInternals(id: string, measure: () => void): () => void;
  /** Measures the given nodes again: size and handles. */
  updateNodeInternals(ids: readonly string[]): void;
  /** The viewport (tracked). */
  viewport(): Viewport;
  /** Sets the viewport, zoom clamped to `[minZoom, maxZoom]`; no write when nothing changed. */
  setViewport(viewport: Viewport): void;
  /** The pane's size in pixels (tracked); 0 by 0 until the canvas measures it. */
  paneSize(): Dimensions;
  setPaneSize(size: Dimensions): void;
  /** The canvas element, for converting screen positions; `null` before it mounts. */
  paneElement(): HTMLElement | null;
  setPaneElement(element: HTMLElement | null): void;
  minZoom(): number;
  maxZoom(): number;
  nodeOrigin(): NodeOrigin;
  /** The layer `NodeToolbar` and `EdgeToolbar` render into: above the viewport, in pane pixels (tracked). */
  overlayElement(): HTMLElement | null;
  setOverlayElement(element: HTMLElement | null): void;
  /** The layer `EdgeLabelRenderer` renders into: inside the viewport, in flow coordinates (tracked). */
  edgeLabelElement(): HTMLElement | null;
  setEdgeLabelElement(element: HTMLElement | null): void;
  /** False while the flow is locked (the `Controls` lock button); true by default (tracked). */
  interactive(): boolean;
  setInteractive(interactive: boolean): void;
  /** Whether nodes can be dragged: `nodesDraggable` is not false and the flow is not locked (tracked). */
  nodesDraggable(): boolean;
  /** Whether handles can start or end connections: `nodesConnectable` is not false and the flow is not locked (tracked). */
  nodesConnectable(): boolean;
  /** Whether nodes and edges can be selected: `elementsSelectable` is not false and the flow is not locked (tracked). */
  elementsSelectable(): boolean;
  /** `zIndexMode` (default `"basic"`), `elevateNodesOnSelect` (default true) and `elevateEdgesOnSelect` (default false) (tracked). */
  zIndexSettings(): ZIndexSettings;
  /** Whether nodes take keyboard focus by default: `nodesFocusable`, default true; a node's `focusable` wins (tracked). */
  nodesFocusable(): boolean;
  /** Whether edges take keyboard focus by default: `edgesFocusable`, default true; an edge's `focusable` wins (tracked). */
  edgesFocusable(): boolean;
  /** Whether focused nodes and edges answer Enter, Space, Escape and the arrow keys: `disableKeyboardA11y` is not set (tracked). */
  keyboardA11y(): boolean;
  /** Whether a node focused from the keyboard is brought into view: `autoPanOnNodeFocus`, default true (tracked). */
  autoPanOnNodeFocus(): boolean;
  /** The texts for assistive technology: `ariaLabelConfig` over the English defaults (tracked). */
  ariaLabelConfig(): AriaLabelConfig;
  /** What the flow's live region announces; empty until a keyboard move (tracked). */
  ariaLiveMessage(): string;
  setAriaLiveMessage(message: string): void;
  /** With `onlyRenderVisibleElements`, the part of the flow the pane shows (flow coordinates); `null` when every node and edge is drawn: the option is off or the pane is not measured (tracked). */
  renderArea(): Rect | null;
  /** Applies node changes (uncontrolled) and reports them to `onNodesChange`. */
  triggerNodeChanges(changes: NodeChange<N>[]): void;
  /** Applies edge changes (uncontrolled) and reports them to `onEdgesChange`. */
  triggerEdgeChanges(changes: EdgeChange<E>[]): void;
  /** Replaces the nodes: directly when uncontrolled, as changes to `onNodesChange` when controlled. */
  setNodes(update: Updater<readonly N[]>): void;
  /** Replaces the edges: directly when uncontrolled, as changes to `onEdgesChange` when controlled. */
  setEdges(update: Updater<readonly E[]>): void;
  /** Makes the store hold `nodes` without reporting changes: how a controlled flow takes its `nodes` prop. */
  syncNodes(nodes: readonly N[]): void;
  /** Makes the store hold `edges` without reporting changes: how a controlled flow takes its `edges` prop. */
  syncEdges(edges: readonly E[]): void;
  /** `edge` with `defaultEdgeOptions` filled in under its own fields. */
  withEdgeDefaults(edge: E): E;
  /** The connection being drawn, if any (tracked). */
  connection(): ConnectionState<N>;
  setConnection(state: ConnectionState<N>): void;
  /** The handle a click-to-connect started from, waiting for a second click, or `null` (tracked). */
  clickConnectStart(): Handle | null;
  setClickConnectStart(handle: Handle | null): void;
  /** The selection rectangle being drawn, in pane pixels, or `null` (tracked). */
  selectionRect(): Rect | null;
  setSelectionRect(rect: Rect | null): void;
  /** Adds a viewport-move listener; returns the remove function. */
  addViewportListener(listener: ViewportListener): () => void;
  /** Tells the viewport listeners that a user move started, stepped or ended. */
  emitViewportMove(phase: "start" | "change" | "end", event: Event | null): void;
  /** Adds a selection-change listener; returns the remove function. */
  addSelectionListener(listener: OnSelectionChangeFunc<N, E>): () => void;
  /** Tells the selection listeners the current selection. */
  emitSelectionChange(selection: { nodes: N[]; edges: E[] }): void;
};

const DEFAULT_ORIGIN: NodeOrigin = [0, 0];

let storeCount = 0;

function resolveList<T>(update: Updater<readonly T[]>, current: readonly T[]): readonly T[] {
  return typeof update === "function" ? update(current) : update;
}

function sameHandles(a: readonly Handle[], b: readonly Handle[]): boolean {
  return (
    a.length === b.length &&
    a.every((handle, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        handle.id === other.id &&
        handle.nodeId === other.nodeId &&
        handle.type === other.type &&
        handle.position === other.position &&
        handle.x === other.x &&
        handle.y === other.y &&
        handle.width === other.width &&
        handle.height === other.height
      );
    })
  );
}

function declaredHandles(node: Node): Handle[] {
  return (node.handles ?? []).map((handle) => ({
    id: handle.id ?? null,
    nodeId: node.id,
    type: handle.type,
    position: handle.position,
    x: handle.x,
    y: handle.y,
    width: handle.width ?? 1,
    height: handle.height ?? 1,
  }));
}

/** A store for one flow. Create it in a component setup so its derived values are disposed with the component. */
export function createFlowStore<N extends Node = Node, E extends Edge = Edge>(
  options: FlowStoreOptions<N, E> = {},
): FlowStore<N, E> {
  const layers: FlowStoreOptions<N, E>[] = [options];
  const option = <K extends keyof FlowStoreOptions<N, E>>(key: K): FlowStoreOptions<N, E>[K] => {
    for (let index = layers.length - 1; index > 0; index -= 1) {
      const value = layers[index]?.[key];
      if (value !== undefined) return value;
    }
    return options[key];
  };
  const owner = getActiveEffectScope();
  const internal = new WeakMap<Entry<N>, InternalNode<N>>();
  const internalScopes = new Map<Entry<N>, EffectScope>();
  const disposeInternal = (entry: Entry<N>) => {
    const scope = internalScopes.get(entry);
    if (!scope) return;
    internalScopes.delete(entry);
    internal.delete(entry);
    for (const cleanup of scope.effects.splice(0)) cleanup();
  };
  owner?.effects.push(() => {
    for (const entry of [...internalScopes.keys()]) disposeInternal(entry);
  });
  const nodes: Collection<N> = createCollection(options.defaultNodes ?? [], "node", disposeInternal);
  const edges: Collection<E> = createCollection(options.defaultEdges ?? [], "edge");
  const minZoom = () => option("minZoom") ?? 0.5;
  const maxZoom = () => option("maxZoom") ?? 2;
  const nodeOrigin = () => option("nodeOrigin") ?? DEFAULT_ORIGIN;
  const initial = options.defaultViewport ?? { x: 0, y: 0, zoom: 1 };
  const viewport = signal<Viewport>({ ...initial, zoom: clampZoom(initial.zoom, minZoom(), maxZoom()) });
  const paneSize = signal<Dimensions>({ width: 0, height: 0 });
  const connection = signal<ConnectionState<N>>({ inProgress: false });
  const selectionRect = signal<Rect | null>(null);
  const clickStart = signal<Handle | null>(null);
  const interactive = signal(true);
  const ariaLiveMessage = signal("");
  const overlayElement = signal<HTMLElement | null>(null);
  const edgeLabelElement = signal<HTMLElement | null>(null);
  const viewportListeners = new Set<ViewportListener>();
  const selectionListeners = new Set<OnSelectionChangeFunc<N, E>>();
  let paneElement: HTMLElement | null = null;
  const measurers = new Map<string, () => void>();
  const lookup: NodeLookup = { get: (id) => nodes.get(id)?.value.value };
  const measuredHandles = new WeakMap<Entry<N>, Signal<readonly Handle[]>>();
  const handlesOf = (entry: Entry<N>): Signal<readonly Handle[]> => {
    const existing = measuredHandles.get(entry);
    if (existing) return existing;
    const created = signal<readonly Handle[]>([]);
    measuredHandles.set(entry, created);
    return created;
  };
  const zIndexSettings = (): ZIndexSettings => ({
    mode: option("zIndexMode") ?? "basic",
    elevateNodesOnSelect: option("elevateNodesOnSelect") !== false,
    elevateEdgesOnSelect: option("elevateEdgesOnSelect") === true,
  });
  const toInternal = (entry: Entry<N>): InternalNode<N> => {
    const existing = internal.get(entry);
    if (existing) return existing;
    const node = () => entry.value.value;
    const scope: EffectScope = { effects: [] };
    const previous = setActiveEffectScope(scope);
    let rect: Computed<Rect>;
    try {
      rect = computed(() => {
        const current = node();
        return { ...getNodeTopLeft(current, lookup, nodeOrigin(), false), ...getNodeDimensions(current) };
      });
    } finally {
      setActiveEffectScope(previous);
    }
    internalScopes.set(entry, scope);
    const created: InternalNode<N> = {
      id: entry.id,
      node,
      rect: () => rect.value,
      handles: () => {
        const measured = handlesOf(entry).value;
        return measured.length > 0 ? measured : declaredHandles(node());
      },
      z: () => nodeZIndex(node(), lookup, zIndexSettings()),
    };
    internal.set(entry, created);
    return created;
  };

  const store: FlowStore<N, E> = {
    id: `sinflow-${(storeCount += 1)}`,
    option,
    lookup,
    bind(layer) {
      layers.push(layer);
      return () => {
        const index = layers.indexOf(layer);
        if (index > 0) layers.splice(index, 1);
      };
    },
    nodes: () => nodes.values(),
    edges: () => edges.values(),
    internalNodes: () => nodes.entries().map(toInternal),
    internalNode: (id) => {
      const entry = nodes.get(id);
      return entry ? toInternal(entry) : undefined;
    },
    edgeEntries: () => edges.entries(),
    peekNodes: () => nodes.peekValues(),
    peekEdges: () => edges.peekValues(),
    setNodeHandles(id, handles) {
      const entry = nodes.peek(id);
      if (!entry) return;
      const current = handlesOf(entry);
      if (!sameHandles(current.peek(), handles)) current.value = [...handles];
    },
    registerNodeInternals(id, measure) {
      measurers.set(id, measure);
      return () => {
        if (measurers.get(id) === measure) measurers.delete(id);
      };
    },
    updateNodeInternals(ids) {
      for (const id of ids) measurers.get(id)?.();
    },
    viewport: () => viewport.value,
    setViewport(next) {
      const zoomed = { x: next.x, y: next.y, zoom: clampZoom(next.zoom, minZoom(), maxZoom()) };
      const extent = option("translateExtent");
      const pane = paneSize.peek();
      const clamped = extent && pane.width > 0 && pane.height > 0 ? clampViewport(zoomed, pane, extent) : zoomed;
      if (!sameViewport(clamped, viewport.peek())) viewport.value = clamped;
    },
    paneSize: () => paneSize.value,
    setPaneSize(size) {
      const current = paneSize.peek();
      if (current.width !== size.width || current.height !== size.height) paneSize.value = { ...size };
    },
    paneElement: () => paneElement,
    setPaneElement(element) {
      paneElement = element;
    },
    minZoom,
    maxZoom,
    nodeOrigin,
    overlayElement: () => overlayElement.value,
    setOverlayElement(element) {
      overlayElement.value = element;
    },
    edgeLabelElement: () => edgeLabelElement.value,
    setEdgeLabelElement(element) {
      edgeLabelElement.value = element;
    },
    interactive: () => interactive.value,
    setInteractive(next) {
      interactive.value = next;
    },
    nodesDraggable: () => option("nodesDraggable") !== false && interactive.value,
    nodesConnectable: () => option("nodesConnectable") !== false && interactive.value,
    elementsSelectable: () => option("elementsSelectable") !== false && interactive.value,
    zIndexSettings,
    nodesFocusable: () => option("nodesFocusable") !== false,
    edgesFocusable: () => option("edgesFocusable") !== false,
    keyboardA11y: () => option("disableKeyboardA11y") !== true,
    autoPanOnNodeFocus: () => option("autoPanOnNodeFocus") !== false,
    ariaLabelConfig: () => withAriaLabelDefaults(option("ariaLabelConfig")),
    ariaLiveMessage: () => ariaLiveMessage.value,
    setAriaLiveMessage(message) {
      ariaLiveMessage.value = message;
    },
    renderArea: () => (option("onlyRenderVisibleElements") === true ? visibleFlowRect(viewport.value, paneSize.value) : null),
    triggerNodeChanges(changes) {
      if (changes.length === 0) return;
      if (!option("controlledNodes")) nodes.reconcile(applyNodeChanges(changes, nodes.peekValues()));
      option("onNodesChange")?.(changes);
    },
    triggerEdgeChanges(changes) {
      if (changes.length === 0) return;
      if (!option("controlledEdges")) edges.reconcile(applyEdgeChanges(changes, edges.peekValues()));
      option("onEdgesChange")?.(changes);
    },
    setNodes(update) {
      const next = resolveList(update, nodes.peekValues());
      if (option("controlledNodes")) store.triggerNodeChanges(diffById(nodes.peekValues(), next));
      else nodes.reconcile(next);
    },
    setEdges(update) {
      const next = resolveList(update, edges.peekValues());
      if (option("controlledEdges")) store.triggerEdgeChanges(diffById(edges.peekValues(), next));
      else edges.reconcile(next);
    },
    syncNodes: (next) => nodes.reconcile(next),
    syncEdges: (next) => edges.reconcile(next),
    withEdgeDefaults: (edge) => ({ ...option("defaultEdgeOptions"), ...edge }),
    connection: () => connection.value,
    setConnection(state) {
      connection.value = state;
    },
    clickConnectStart: () => clickStart.value,
    setClickConnectStart(handle) {
      clickStart.value = handle;
    },
    selectionRect: () => selectionRect.value,
    setSelectionRect(rect) {
      selectionRect.value = rect;
    },
    addViewportListener(listener) {
      viewportListeners.add(listener);
      return () => viewportListeners.delete(listener);
    },
    emitViewportMove(phase, event) {
      const current = viewport.peek();
      for (const listener of [...viewportListeners]) {
        const callback = phase === "start" ? listener.onStart : phase === "change" ? listener.onChange : listener.onEnd;
        callback?.(event, current);
      }
    },
    addSelectionListener(listener) {
      selectionListeners.add(listener);
      return () => selectionListeners.delete(listener);
    },
    emitSelectionChange(selection) {
      for (const listener of [...selectionListeners]) listener(selection);
    },
  };
  return store;
}
