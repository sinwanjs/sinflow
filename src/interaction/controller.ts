import { untrack } from "sinwan/reactivity";
import { findHandle, getHandlePoint } from "../core/edge-position";
import type { FlowStore } from "../store/flow-store";
import { createSinFlowInstance } from "../store/instance";
import { clampZoom, zoomAround } from "../store/viewport";
import type { Edge } from "../types/edges";
import { Position, type CoordinateExtent, type SnapGrid, type Viewport, type XYPosition } from "../types/geometry";
import {
  ConnectionMode,
  PanOnScrollMode,
  SelectionMode,
  type ConnectionInProgress,
  type EdgeMouseHandler,
  type IsValidConnection,
  type KeyCode,
  type NodeMouseHandler,
  type OnConnect,
  type OnConnectEnd,
  type OnConnectStart,
  type OnNodeDrag,
  type OnReconnect,
  type SelectionDragHandler,
} from "../types/interaction";
import type { HandleType, Node } from "../types/nodes";
import type { InternalNode } from "../types/store";
import { canPair, findConnectionTarget, toConnection, type HandleRef } from "./connection";
import { arrowStep, defaultMultiSelectionKey, isEditableTarget, matchesKeyCode, modifierHeld } from "./keys";
import { clampPosition, rectFromPoints, rectsMeet, screenRectToFlow, snapPosition } from "./math";
import { dragRoots, selectedElements, selectionChanges } from "./selection";

/**
 * The canvas props the interactions read, live. Every flag defaults like
 * React Flow's: dragging, connecting, selecting, panning by drag and zooming
 * by wheel, pinch and double click on; scroll-panning and drag-selecting off.
 */
export type InteractionProps<N extends Node = Node, E extends Edge = Edge> = {
  nodesDraggable?: boolean | undefined;
  nodesConnectable?: boolean | undefined;
  elementsSelectable?: boolean | undefined;
  selectNodesOnDrag?: boolean | undefined;
  panOnDrag?: boolean | readonly number[] | undefined;
  panOnScroll?: boolean | undefined;
  panOnScrollMode?: PanOnScrollMode | undefined;
  panOnScrollSpeed?: number | undefined;
  zoomOnScroll?: boolean | undefined;
  zoomOnPinch?: boolean | undefined;
  zoomOnDoubleClick?: boolean | undefined;
  preventScrolling?: boolean | undefined;
  selectionOnDrag?: boolean | undefined;
  selectionMode?: SelectionMode | undefined;
  selectionKeyCode?: KeyCode | null | undefined;
  multiSelectionKeyCode?: KeyCode | null | undefined;
  panActivationKeyCode?: KeyCode | null | undefined;
  deleteKeyCode?: KeyCode | null | undefined;
  snapToGrid?: boolean | undefined;
  snapGrid?: SnapGrid | undefined;
  nodeExtent?: CoordinateExtent | undefined;
  nodeDragThreshold?: number | undefined;
  connectionMode?: ConnectionMode | undefined;
  connectionRadius?: number | undefined;
  isValidConnection?: IsValidConnection<E> | undefined;
  edgesReconnectable?: boolean | undefined;
  connectOnClick?: boolean | undefined;
  onClickConnectStart?: OnConnectStart | undefined;
  onClickConnectEnd?: OnConnectEnd<N> | undefined;
  onConnect?: OnConnect | undefined;
  onConnectStart?: OnConnectStart | undefined;
  onConnectEnd?: OnConnectEnd<N> | undefined;
  onReconnect?: OnReconnect<E> | undefined;
  onReconnectStart?: ((event: PointerEvent, edge: E, handleType: HandleType) => void) | undefined;
  onReconnectEnd?: ((event: PointerEvent, edge: E, handleType: HandleType, connectionState: ConnectionInProgress<N>) => void) | undefined;
  onNodeClick?: NodeMouseHandler<N> | undefined;
  onNodeDoubleClick?: NodeMouseHandler<N> | undefined;
  onNodeContextMenu?: NodeMouseHandler<N> | undefined;
  onNodeMouseEnter?: NodeMouseHandler<N> | undefined;
  onNodeMouseLeave?: NodeMouseHandler<N> | undefined;
  onNodeDragStart?: OnNodeDrag<N> | undefined;
  onNodeDrag?: OnNodeDrag<N> | undefined;
  onNodeDragStop?: OnNodeDrag<N> | undefined;
  onSelectionDragStart?: SelectionDragHandler<N> | undefined;
  onSelectionDrag?: SelectionDragHandler<N> | undefined;
  onSelectionDragStop?: SelectionDragHandler<N> | undefined;
  onSelectionStart?: ((event: PointerEvent) => void) | undefined;
  onSelectionEnd?: ((event: PointerEvent) => void) | undefined;
  onEdgeClick?: EdgeMouseHandler<E> | undefined;
  onEdgeDoubleClick?: EdgeMouseHandler<E> | undefined;
  onEdgeContextMenu?: EdgeMouseHandler<E> | undefined;
  onEdgeMouseEnter?: EdgeMouseHandler<E> | undefined;
  onEdgeMouseLeave?: EdgeMouseHandler<E> | undefined;
  onPaneClick?: ((event: MouseEvent) => void) | undefined;
  onPaneContextMenu?: ((event: MouseEvent) => void) | undefined;
};

/** What a pointer event landed on, inside one flow. */
export type Hit =
  | { kind: "handle"; nodeId: string; handleId: string | null; handleType: HandleType; connectable: boolean }
  | { kind: "reconnect"; edgeId: string; end: HandleType }
  | { kind: "node"; nodeId: string; target: Element }
  | { kind: "edge"; edgeId: string }
  | { kind: "pane" }
  | { kind: "none" };

type Gesture = { move(event: PointerEvent): void; end(event: PointerEvent): void; cancel?(event: PointerEvent): void };

type Pinch = { distance: number; from: Viewport; mid: XYPosition; moved: boolean };

/** What the pane shows while a gesture runs, as its `data-gesture` attribute (the stylesheet sets the cursor from it). */
export type GestureKind = "dragging" | "panning" | "connecting" | "selecting";

const WHEEL_END_DELAY = 150;

function opposite(position: Position): Position {
  switch (position) {
    case Position.Left:
      return Position.Right;
    case Position.Right:
      return Position.Left;
    case Position.Top:
      return Position.Bottom;
    case Position.Bottom:
      return Position.Top;
  }
}

function isHandleType(value: string | null): value is HandleType {
  return value === "source" || value === "target";
}

/**
 * What `target` is inside `pane`: a handle, an edge end's reconnect anchor, a
 * node, an edge, the empty pane, or something to leave alone (`none`): a
 * child of another flow, a `.nopan` element, or content outside the viewport
 * such as plugins. Internal: the interaction controller.
 */
export function hitTest(target: EventTarget | null, pane: HTMLElement): Hit {
  if (!(target instanceof Element)) return { kind: "none" };
  if (target === pane || (target.parentElement === pane && target.classList.contains("sinflow__viewport"))) return { kind: "pane" };
  const inFlow = (element: Element | null): element is Element => element !== null && element.closest(".sinflow") === pane;
  if (target.closest(".nopan") || !inFlow(target) || !target.closest(".sinflow__viewport")) return { kind: "none" };
  const handle = target.closest(".sinflow__handle");
  const handleType = handle?.getAttribute("data-handletype") ?? null;
  const handleNode = handle?.getAttribute("data-nodeid") ?? "";
  if (inFlow(handle) && isHandleType(handleType) && handleNode !== "") {
    return {
      kind: "handle",
      nodeId: handleNode,
      handleId: handle.getAttribute("data-handleid") || null,
      handleType,
      connectable: handle.classList.contains("connectable"),
    };
  }
  const anchor = target.closest(".sinflow__edge-reconnect");
  const end = anchor?.getAttribute("data-end") ?? null;
  const anchorEdge = anchor?.closest(".sinflow__edge")?.getAttribute("data-id");
  if (inFlow(anchor) && isHandleType(end) && anchorEdge) return { kind: "reconnect", edgeId: anchorEdge, end };
  const node = target.closest(".sinflow__node");
  const nodeId = node?.getAttribute("data-id");
  if (inFlow(node) && nodeId) return { kind: "node", nodeId, target };
  const edge = target.closest(".sinflow__edge");
  const edgeId = edge?.getAttribute("data-id");
  if (inFlow(edge) && edgeId) return { kind: "edge", edgeId };
  return { kind: "pane" };
}

/**
 * Wires pointer, wheel and keyboard interaction to a flow's pane element and
 * returns the function that removes it. Every gesture ends in store changes
 * (positions, selection), viewport writes or callbacks; reads of `props` are
 * live. Internal: `SinFlow` attaches it on mount.
 */
export function attachInteractions<N extends Node, E extends Edge>(
  pane: HTMLElement,
  store: FlowStore<N, E>,
  props: InteractionProps<N, E>,
): () => void {
  const instance = createSinFlowInstance(store);
  let gesture: Gesture | null = null;
  let gesturePointer: number | null = null;
  let gestureKind: GestureKind | null = null;
  const touches = new Map<number, XYPosition>();
  let pinch: Pinch | null = null;
  let panKeyHeld = false;
  let wheelTimer: ReturnType<typeof setTimeout> | null = null;
  let hoveredNode: string | null = null;
  let hoveredEdge: string | null = null;
  let deleting = false;
  let keyboardInput = false;

  const viewport = () => untrack(store.viewport);
  const internalNode = (id: string) => untrack(() => store.internalNode(id));
  const nodeById = (id: string) => internalNode(id)?.node();
  const edgeById = (id: string) => store.peekEdges().find((edge) => edge.id === id);
  const local = (event: MouseEvent): XYPosition => {
    const box = pane.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const toFlow = (event: MouseEvent): XYPosition => {
    const point = local(event);
    const { x, y, zoom } = viewport();
    return { x: (point.x - x) / zoom, y: (point.y - y) / zoom };
  };
  const selectable = () => untrack(store.elementsSelectable);
  const multiKey = (event: MouseEvent) => {
    const key = props.multiSelectionKeyCode === undefined ? defaultMultiSelectionKey(navigator.platform) : props.multiSelectionKeyCode;
    return key !== null && modifierHeld(event, key);
  };
  const selectionKey = (event: MouseEvent) => {
    const key = props.selectionKeyCode === undefined ? "Shift" : props.selectionKeyCode;
    return key !== null && modifierHeld(event, key);
  };

  const selectOnly = (nodeIds: ReadonlySet<string>, edgeIds: ReadonlySet<string>) => {
    store.triggerNodeChanges(selectionChanges(store.peekNodes(), (node) => nodeIds.has(node.id)));
    store.triggerEdgeChanges(selectionChanges(store.peekEdges(), (edge) => edgeIds.has(edge.id)));
  };
  const toggleNode = (node: N) => store.triggerNodeChanges([{ type: "select", id: node.id, selected: !node.selected }]);
  const toggleEdge = (edge: E) => store.triggerEdgeChanges([{ type: "select", id: edge.id, selected: !edge.selected }]);

  const begin = (next: Gesture, pointerId: number, kind?: GestureKind) => {
    gesture = next;
    gesturePointer = pointerId;
    gestureKind = kind ?? null;
    if (kind) pane.setAttribute("data-gesture", kind);
    window.addEventListener("pointermove", onWindowMove);
    window.addEventListener("pointerup", onWindowUp);
    window.addEventListener("pointercancel", onWindowUp);
  };
  const finish = () => {
    gesture = null;
    gesturePointer = null;
    gestureKind = null;
    pane.removeAttribute("data-gesture");
    window.removeEventListener("pointermove", onWindowMove);
    window.removeEventListener("pointerup", onWindowUp);
    window.removeEventListener("pointercancel", onWindowUp);
  };
  function onWindowMove(event: PointerEvent) {
    if (event.pointerId === gesturePointer) gesture?.move(event);
  }
  function onWindowUp(event: PointerEvent) {
    if (event.pointerId !== gesturePointer) return;
    const current = gesture;
    finish();
    current?.end(event);
  }

  const threshold = () => props.nodeDragThreshold ?? 1;
  const movedPast = (start: XYPosition, event: MouseEvent, distance: number) =>
    Math.hypot(event.clientX - start.x, event.clientY - start.y) >= distance;

  const startPan = (event: PointerEvent): Gesture => {
    const origin = { x: event.clientX, y: event.clientY };
    const from = viewport();
    let moving = false;
    return {
      move(next) {
        if (!moving && !movedPast(origin, next, 1)) return;
        if (!moving) store.emitViewportMove("start", next);
        moving = true;
        store.setViewport({ x: from.x + next.clientX - origin.x, y: from.y + next.clientY - origin.y, zoom: from.zoom });
        store.emitViewportMove("change", next);
      },
      end(last) {
        if (moving) store.emitViewportMove("end", last);
        else paneClick(last);
      },
      cancel(last) {
        if (moving) store.emitViewportMove("end", last);
      },
    };
  };

  const firstTwoTouches = (): [XYPosition, XYPosition] | null => {
    const [a, b] = touches.values();
    return a && b ? [a, b] : null;
  };
  function onTouchMove(event: PointerEvent) {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, local(event));
    const pair = firstTwoTouches();
    if (!pinch || !pair) return;
    const [a, b] = pair;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const zoom = clampZoom(pinch.from.zoom * (Math.hypot(b.x - a.x, b.y - a.y) / pinch.distance), store.minZoom(), store.maxZoom());
    const zoomed = zoomAround(pinch.from, zoom, pinch.mid);
    if (!pinch.moved) store.emitViewportMove("start", event);
    pinch.moved = true;
    store.setViewport({ x: zoomed.x + mid.x - pinch.mid.x, y: zoomed.y + mid.y - pinch.mid.y, zoom });
    store.emitViewportMove("change", event);
  }
  function onTouchEnd(event: PointerEvent) {
    if (!touches.delete(event.pointerId)) return;
    if (pinch && touches.size < 2) {
      if (pinch.moved) store.emitViewportMove("end", event);
      pinch = null;
    }
    if (touches.size === 0) unlistenTouches();
  }
  const listenTouches = () => {
    window.addEventListener("pointermove", onTouchMove);
    window.addEventListener("pointerup", onTouchEnd);
    window.addEventListener("pointercancel", onTouchEnd);
  };
  const unlistenTouches = () => {
    window.removeEventListener("pointermove", onTouchMove);
    window.removeEventListener("pointerup", onTouchEnd);
    window.removeEventListener("pointercancel", onTouchEnd);
  };
  /** Tracks a touch on the pane; a second one starts a pinch (taking over a one-finger pan). True when the touch belongs to a pinch. */
  const trackTouch = (event: PointerEvent): boolean => {
    if (touches.size === 0) listenTouches();
    touches.set(event.pointerId, local(event));
    if (pinch) return true;
    const pair = firstTwoTouches();
    if (!pair || props.zoomOnPinch === false || (gesture !== null && gestureKind !== "panning")) return false;
    const current = gesture;
    finish();
    current?.cancel?.(event);
    const [a, b] = pair;
    pinch = { distance: Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1), from: viewport(), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, moved: false };
    return true;
  };

  const paneClick = (event: PointerEvent) => {
    store.setClickConnectStart(null);
    if (selectable()) selectOnly(new Set(), new Set());
    props.onPaneClick?.(event);
  };

  const startSelection = (event: PointerEvent): Gesture => {
    const origin = local(event);
    const pressedAt = { x: event.clientX, y: event.clientY };
    let started = false;
    const full = (props.selectionMode ?? SelectionMode.Full) === SelectionMode.Full;
    return {
      move(next) {
        if (!started && !movedPast(pressedAt, next, 1)) return;
        if (!started) props.onSelectionStart?.(event);
        started = true;
        const box = rectFromPoints(origin, local(next));
        store.setSelectionRect(box);
        const area = screenRectToFlow(box, viewport());
        const chosen = new Set(
          untrack(store.internalNodes)
            .filter((internal) => {
              const node = internal.node();
              return !node.hidden && node.selectable !== false && rectsMeet(area, internal.rect(), full);
            })
            .map((internal) => internal.id),
        );
        const edges = store
          .peekEdges()
          .filter((edge) => !edge.hidden && edge.selectable !== false && chosen.has(edge.source) && chosen.has(edge.target));
        selectOnly(chosen, new Set(edges.map((edge) => edge.id)));
      },
      end(last) {
        store.setSelectionRect(null);
        if (started) props.onSelectionEnd?.(last);
        else paneClick(last);
      },
    };
  };

  const dragExtent = (node: N): CoordinateExtent | undefined => {
    if (node.extent === "parent") {
      const parent = node.parentId === undefined ? undefined : internalNode(node.parentId);
      if (!parent) return undefined;
      const { width, height } = untrack(parent.rect);
      return [[0, 0], [width, height]];
    }
    if (node.extent) return node.extent;
    return node.parentId === undefined ? props.nodeExtent : undefined;
  };

  const startNodeDrag = (event: PointerEvent, node: N, ids: readonly string[]): Gesture => {
    const origin = { x: event.clientX, y: event.clientY };
    const starts = new Map(
      ids.flatMap((id) => {
        const current = nodeById(id);
        return current ? [[id, current.position] as const] : [];
      }),
    );
    let dragging = false;
    const moved = () => [...starts.keys()].flatMap((id) => {
      const current = nodeById(id);
      return current ? [current] : [];
    });
    return {
      move(next) {
        if (!dragging && !movedPast(origin, next, threshold())) return;
        const zoom = viewport().zoom;
        const delta = { x: (next.clientX - origin.x) / zoom, y: (next.clientY - origin.y) / zoom };
        const changes = [...starts].flatMap(([id, start]) => {
          const current = internalNode(id);
          if (!current) return [];
          const target = { x: start.x + delta.x, y: start.y + delta.y };
          const snapped = props.snapToGrid ? snapPosition(target, props.snapGrid ?? [15, 15]) : target;
          const size = untrack(current.rect);
          const extent = dragExtent(untrack(current.node));
          const position = extent ? clampPosition(snapped, extent, size) : snapped;
          return [{ type: "position" as const, id, position, dragging: true }];
        });
        store.triggerNodeChanges(changes);
        const current = nodeById(node.id) ?? node;
        if (!dragging) {
          props.onNodeDragStart?.(next, current, moved());
          if (starts.size > 1) props.onSelectionDragStart?.(next, moved());
        }
        dragging = true;
        props.onNodeDrag?.(next, current, moved());
        if (starts.size > 1) props.onSelectionDrag?.(next, moved());
      },
      end(last) {
        const current = nodeById(node.id) ?? node;
        if (!dragging) {
          props.onNodeClick?.(last, current);
          return;
        }
        store.triggerNodeChanges([...starts.keys()].map((id) => ({ type: "position" as const, id, dragging: false })));
        props.onNodeDragStop?.(last, nodeById(node.id) ?? current, moved());
        if (starts.size > 1) props.onSelectionDragStop?.(last, moved());
      },
    };
  };

  const onNodeDown = (event: PointerEvent, nodeId: string, target: Element) => {
    const node = nodeById(nodeId);
    if (!node) return;
    const canSelect = selectable() && node.selectable !== false;
    const multi = multiKey(event);
    const selectOnDrag = props.selectNodesOnDrag !== false;
    let selectedIds = new Set(store.peekNodes().filter((item) => item.selected).map((item) => item.id));
    if (canSelect && multi) {
      toggleNode(node);
      if (node.selected) selectedIds.delete(node.id);
      else selectedIds.add(node.id);
    } else if (canSelect && !node.selected && selectOnDrag) {
      selectOnly(new Set([node.id]), new Set());
      selectedIds = new Set([node.id]);
    }
    const handle = node.dragHandle;
    const draggable =
      untrack(store.nodesDraggable) &&
      node.draggable !== false &&
      target.closest(".nodrag") === null &&
      (handle === undefined || target.closest(handle) !== null);
    const group = selectedIds.has(node.id) ? [...selectedIds] : [node.id];
    const ids = dragRoots(
      group.filter((id) => {
        const item = nodeById(id);
        return item !== undefined && item.draggable !== false;
      }),
      (id) => nodeById(id)?.parentId,
    );
    if (!draggable) {
      const origin = { x: event.clientX, y: event.clientY };
      begin(
        {
          move() {},
          end(last) {
            if (!movedPast(origin, last, threshold())) props.onNodeClick?.(last, nodeById(nodeId) ?? node);
          },
        },
        event.pointerId,
      );
      return;
    }
    begin(startNodeDrag(event, node, ids), event.pointerId, "dragging");
  };

  const onEdgeDown = (event: PointerEvent, edgeId: string) => {
    const edge = edgeById(edgeId);
    if (!edge) return;
    if (selectable() && edge.selectable !== false) {
      if (multiKey(event)) toggleEdge(edge);
      else if (!edge.selected) selectOnly(new Set(), new Set([edge.id]));
    }
    const origin = { x: event.clientX, y: event.clientY };
    begin(
      {
        move() {},
        end(last) {
          if (!movedPast(origin, last, threshold())) props.onEdgeClick?.(last, edgeById(edgeId) ?? edge);
        },
      },
      event.pointerId,
    );
  };

  const startConnection = (
    event: PointerEvent,
    from: HandleRef<InternalNode<N>>,
    done: (event: PointerEvent, state: ConnectionInProgress<N>, target: HandleRef<InternalNode<N>> | null, clicked: boolean) => void,
  ) => {
    const pressedAt = { x: event.clientX, y: event.clientY };
    const rect = untrack(from.node.rect);
    const start = getHandlePoint(rect, from.handle);
    let state: ConnectionInProgress<N> = {
      inProgress: true,
      isValid: null,
      from: start,
      fromHandle: from.handle,
      fromPosition: from.handle.position,
      fromNode: from.node,
      to: toFlow(event),
      toHandle: null,
      toPosition: opposite(from.handle.position),
      toNode: null,
      pointer: toFlow(event),
    };
    let target: HandleRef<InternalNode<N>> | null = null;
    store.setConnection(state);
    const update = (next: PointerEvent) => {
      const pointer = toFlow(next);
      const radius = (props.connectionRadius ?? 20) / viewport().zoom;
      const mode = props.connectionMode ?? ConnectionMode.Strict;
      target = untrack(() => findConnectionTarget(pointer, store.internalNodes(), from, radius, mode));
      if (target) {
        const connection = toConnection(from, target);
        const valid = props.isValidConnection ? props.isValidConnection(connection) : true;
        state = {
          ...state,
          isValid: valid,
          to: getHandlePoint(untrack(target.node.rect), target.handle),
          toHandle: target.handle,
          toPosition: target.handle.position,
          toNode: target.node,
          pointer,
        };
      } else {
        state = { ...state, isValid: null, to: pointer, toHandle: null, toPosition: opposite(from.handle.position), toNode: null, pointer };
      }
    };
    begin({
      move(next) {
        update(next);
        store.setConnection(state);
      },
      end(last) {
        update(last);
        store.setConnection({ inProgress: false });
        const clicked = !movedPast(pressedAt, last, 1);
        done(last, state, state.isValid === true && !clicked ? target : null, clicked);
      },
    }, event.pointerId, "connecting");
  };

  const onHandleDown = (event: PointerEvent, hit: Extract<Hit, { kind: "handle" }>) => {
    const node = internalNode(hit.nodeId);
    if (!node || !hit.connectable || !untrack(store.nodesConnectable) || untrack(node.node).connectable === false) return;
    const handle = findHandle(untrack(node.handles), hit.handleType, hit.handleId);
    if (!handle) return;
    props.onConnectStart?.(event, { nodeId: hit.nodeId, handleId: hit.handleId, handleType: hit.handleType });
    startConnection(event, { node, handle }, (last, state, target, clicked) => {
      if (target) props.onConnect?.(toConnection({ node, handle }, target));
      props.onConnectEnd?.(last, state);
      if (!clicked) store.setClickConnectStart(null);
      else if (props.connectOnClick !== false) clickConnect(last, { node, handle });
    });
  };

  const clickConnect = (event: PointerEvent, to: HandleRef<InternalNode<N>>) => {
    const pending = untrack(store.clickConnectStart);
    if (!pending) {
      store.setClickConnectStart(to.handle);
      props.onClickConnectStart?.(event, { nodeId: to.node.id, handleId: to.handle.id, handleType: to.handle.type });
      return;
    }
    store.setClickConnectStart(null);
    const fromNode = internalNode(pending.nodeId);
    if (!fromNode) return;
    const from = { node: fromNode, handle: pending };
    const connection = toConnection(from, to);
    const valid =
      canPair(from, to, props.connectionMode ?? ConnectionMode.Strict) &&
      (props.isValidConnection ? props.isValidConnection(connection) : true);
    if (valid) props.onConnect?.(connection);
    props.onClickConnectEnd?.(event, {
      inProgress: true,
      isValid: valid,
      from: getHandlePoint(untrack(fromNode.rect), pending),
      fromHandle: pending,
      fromPosition: pending.position,
      fromNode,
      to: getHandlePoint(untrack(to.node.rect), to.handle),
      toHandle: to.handle,
      toPosition: to.handle.position,
      toNode: to.node,
      pointer: toFlow(event),
    });
  };

  const onReconnectDown = (event: PointerEvent, hit: Extract<Hit, { kind: "reconnect" }>) => {
    const edge = edgeById(hit.edgeId);
    if (!edge || props.edgesReconnectable === false || !untrack(store.interactive)) return;
    if (edge.reconnectable === false || (typeof edge.reconnectable === "string" && edge.reconnectable !== hit.end)) return;
    const fixedType: HandleType = hit.end === "target" ? "source" : "target";
    const fixedNode = internalNode(fixedType === "source" ? edge.source : edge.target);
    if (!fixedNode) return;
    const handle = findHandle(untrack(fixedNode.handles), fixedType, fixedType === "source" ? edge.sourceHandle : edge.targetHandle);
    if (!handle) return;
    props.onReconnectStart?.(event, edge, hit.end);
    startConnection(event, { node: fixedNode, handle }, (last, state, target) => {
      if (target) props.onReconnect?.(edge, toConnection({ node: fixedNode, handle }, target));
      props.onReconnectEnd?.(last, edge, hit.end, state);
    });
  };

  const panButtons = (event: PointerEvent) => {
    const setting = props.panOnDrag ?? true;
    return typeof setting === "boolean" ? setting && event.button === 0 : setting.includes(event.button);
  };

  function onPointerDown(event: PointerEvent) {
    keyboardInput = false;
    const hit = hitTest(event.target, pane);
    if (event.pointerType === "touch" && hit.kind !== "none" && trackTouch(event)) return;
    if (gesture) return;
    if (hit.kind === "none") return;
    if (panKeyHeld && hit.kind !== "pane") {
      begin(startPan(event), event.pointerId, "panning");
      return;
    }
    if (hit.kind === "handle" && event.button === 0) onHandleDown(event, hit);
    else if (hit.kind === "reconnect" && event.button === 0) onReconnectDown(event, hit);
    else if (hit.kind === "node" && event.button === 0) onNodeDown(event, hit.nodeId, hit.target);
    else if (hit.kind === "edge" && event.button === 0) onEdgeDown(event, hit.edgeId);
    else if (hit.kind === "pane") {
      const select = selectable() && event.button === 0 && !panKeyHeld && (selectionKey(event) || props.selectionOnDrag === true);
      if (select) begin(startSelection(event), event.pointerId, "selecting");
      else if (panKeyHeld || panButtons(event)) begin(startPan(event), event.pointerId, "panning");
      else if (event.button === 0) {
        begin({ move() {}, end: paneClick }, event.pointerId);
      }
    }
  }

  function onWheel(event: WheelEvent) {
    if (event.target instanceof Element && event.target.closest(".nowheel") !== null) return;
    const pinch = event.ctrlKey;
    const zoomWanted = pinch ? props.zoomOnPinch !== false : props.panOnScroll !== true && props.zoomOnScroll !== false;
    const panWanted = !pinch && props.panOnScroll === true;
    if (!zoomWanted && !panWanted) return;
    if (props.preventScrolling !== false) event.preventDefault();
    if (wheelTimer === null) store.emitViewportMove("start", event);
    const current = viewport();
    if (zoomWanted) {
      const unit = event.deltaMode === 1 ? 0.05 : event.deltaMode === 2 ? 1 : 0.002;
      const factor = 2 ** (-event.deltaY * unit * (pinch ? 10 : 1));
      const zoom = clampZoom(current.zoom * factor, store.minZoom(), store.maxZoom());
      store.setViewport(zoomAround(current, zoom, local(event)));
    } else {
      const speed = props.panOnScrollSpeed ?? 0.5;
      const mode = props.panOnScrollMode ?? PanOnScrollMode.Free;
      const dx = mode === PanOnScrollMode.Vertical ? 0 : -(event.shiftKey ? event.deltaY : event.deltaX) * speed;
      const dy = mode === PanOnScrollMode.Horizontal || event.shiftKey ? 0 : -event.deltaY * speed;
      store.setViewport({ x: current.x + dx, y: current.y + dy, zoom: current.zoom });
    }
    store.emitViewportMove("change", event);
    if (wheelTimer !== null) clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      wheelTimer = null;
      store.emitViewportMove("end", event);
    }, WHEEL_END_DELAY);
  }

  function onDoubleClick(event: MouseEvent) {
    const hit = hitTest(event.target, pane);
    if (hit.kind === "node") {
      const node = nodeById(hit.nodeId);
      if (node) props.onNodeDoubleClick?.(event, node);
    } else if (hit.kind === "edge") {
      const edge = edgeById(hit.edgeId);
      if (edge) props.onEdgeDoubleClick?.(event, edge);
    } else if (hit.kind === "pane" && props.zoomOnDoubleClick !== false) {
      const current = viewport();
      const zoom = clampZoom(current.zoom * (event.shiftKey ? 0.5 : 2), store.minZoom(), store.maxZoom());
      store.setViewport(zoomAround(current, zoom, local(event)));
    }
  }

  function onContextMenu(event: MouseEvent) {
    const hit = hitTest(event.target, pane);
    if (hit.kind === "node") {
      const node = nodeById(hit.nodeId);
      if (node) props.onNodeContextMenu?.(event, node);
    } else if (hit.kind === "edge") {
      const edge = edgeById(hit.edgeId);
      if (edge) props.onEdgeContextMenu?.(event, edge);
    } else if (hit.kind === "pane") {
      if (Array.isArray(props.panOnDrag) && props.panOnDrag.includes(2)) {
        event.preventDefault();
        return;
      }
      props.onPaneContextMenu?.(event);
    }
  }

  const hover = (event: MouseEvent, nodeId: string | null, edgeId: string | null) => {
    if (nodeId !== hoveredNode) {
      const left = hoveredNode === null ? undefined : nodeById(hoveredNode);
      if (left) props.onNodeMouseLeave?.(event, left);
      const entered = nodeId === null ? undefined : nodeById(nodeId);
      if (entered) props.onNodeMouseEnter?.(event, entered);
      hoveredNode = nodeId;
    }
    if (edgeId !== hoveredEdge) {
      const left = hoveredEdge === null ? undefined : edgeById(hoveredEdge);
      if (left) props.onEdgeMouseLeave?.(event, left);
      const entered = edgeId === null ? undefined : edgeById(edgeId);
      if (entered) props.onEdgeMouseEnter?.(event, entered);
      hoveredEdge = edgeId;
    }
  };

  function onPointerOver(event: PointerEvent) {
    const hit = hitTest(event.target, pane);
    hover(event, hit.kind === "node" ? hit.nodeId : null, hit.kind === "edge" ? hit.edgeId : null);
  }

  function onPointerLeave(event: PointerEvent) {
    hover(event, null, null);
  }

  function onKeyDown(event: KeyboardEvent) {
    keyboardInput = true;
    if (isEditableTarget(event.target)) return;
    const panKey = props.panActivationKeyCode === undefined ? "Space" : props.panActivationKeyCode;
    if (panKey !== null && matchesKeyCode(event, panKey)) panKeyHeld = true;
    if (event.key === "Escape") store.setClickConnectStart(null);
    const deleteKey = props.deleteKeyCode === undefined ? ["Backspace", "Delete"] : props.deleteKeyCode;
    if (deleteKey !== null && matchesKeyCode(event, deleteKey) && !event.repeat && !deleting) {
      const { nodes, edges } = selectedElements(store.peekNodes(), store.peekEdges());
      if (nodes.length === 0 && edges.length === 0) return;
      deleting = true;
      void instance.deleteElements({ nodes, edges }).finally(() => {
        deleting = false;
      });
    }
  }

  function onBlur() {
    panKeyHeld = false;
  }

  const ownElement = (target: EventTarget | null, selector: string): Element | null =>
    target instanceof Element && target.matches(selector) && target.closest(".sinflow") === pane ? target : null;
  const keyMulti = (event: KeyboardEvent) => {
    const key = props.multiSelectionKeyCode === undefined ? defaultMultiSelectionKey(navigator.platform) : props.multiSelectionKeyCode;
    return key !== null && modifierHeld(event, key);
  };
  const isSelectionKey = (key: string) => key === "Enter" || key === " " || key === "Escape";

  const moveSelection = (event: KeyboardEvent, focusedId: string, step: NonNullable<ReturnType<typeof arrowStep>>) => {
    const grid = props.snapGrid ?? [15, 15];
    const [stepX, stepY] = props.snapToGrid ? grid : [5, 5];
    const factor = event.shiftKey ? 4 : 1;
    const ids = dragRoots(
      store.peekNodes().flatMap((node) => (node.selected && node.draggable !== false ? [node.id] : [])),
      (id) => nodeById(id)?.parentId,
    );
    const changes = ids.flatMap((id) => {
      const internal = internalNode(id);
      if (!internal) return [];
      const current = untrack(internal.node);
      const target = { x: current.position.x + step.x * stepX * factor, y: current.position.y + step.y * stepY * factor };
      const snapped = props.snapToGrid ? snapPosition(target, grid) : target;
      const extent = dragExtent(current);
      const position = extent ? clampPosition(snapped, extent, untrack(internal.rect)) : snapped;
      return [{ type: "position" as const, id, position }];
    });
    store.triggerNodeChanges(changes);
    const position = changes.find((change) => change.id === focusedId)?.position ?? nodeById(focusedId)?.position;
    if (!position) return;
    const message = untrack(store.ariaLabelConfig)["node.a11yDescription.ariaLiveMessage"];
    store.setAriaLiveMessage(message({ direction: step.direction, x: Math.trunc(position.x), y: Math.trunc(position.y) }));
  };

  const nodeKey = (event: KeyboardEvent, node: N) => {
    if (isSelectionKey(event.key)) {
      if (!selectable() || node.selectable === false) return;
      event.preventDefault();
      if (event.key === "Escape") {
        if (node.selected) store.triggerNodeChanges([{ type: "select", id: node.id, selected: false }]);
      } else if (keyMulti(event)) {
        toggleNode(node);
      } else if (!node.selected) {
        selectOnly(new Set([node.id]), new Set());
      }
      return;
    }
    const step = arrowStep(event.key);
    if (!step || !node.selected || !untrack(store.nodesDraggable) || node.draggable === false) return;
    event.preventDefault();
    moveSelection(event, node.id, step);
  };

  const edgeKey = (event: KeyboardEvent, edge: E) => {
    if (!isSelectionKey(event.key) || !selectable() || edge.selectable === false) return;
    event.preventDefault();
    if (event.key === "Escape") {
      if (edge.selected) store.triggerEdgeChanges([{ type: "select", id: edge.id, selected: false }]);
    } else if (keyMulti(event)) {
      toggleEdge(edge);
    } else if (!edge.selected) {
      selectOnly(new Set(), new Set([edge.id]));
    }
  };

  function onElementKeyDown(event: KeyboardEvent) {
    if (!untrack(store.keyboardA11y)) return;
    const nodeId = ownElement(event.target, ".sinflow__node[data-id]")?.getAttribute("data-id");
    const node = nodeId ? nodeById(nodeId) : undefined;
    if (node) {
      nodeKey(event, node);
      return;
    }
    const edgeId = ownElement(event.target, ".sinflow__edge[data-id]")?.getAttribute("data-id");
    const edge = edgeId ? edgeById(edgeId) : undefined;
    if (edge) edgeKey(event, edge);
  }

  function onFocusIn(event: FocusEvent) {
    if (!keyboardInput || !untrack(store.autoPanOnNodeFocus)) return;
    const nodeId = ownElement(event.target, ".sinflow__node[data-id]")?.getAttribute("data-id");
    const internal = nodeId ? internalNode(nodeId) : undefined;
    if (!internal) return;
    const rect = untrack(internal.rect);
    const { x, y, zoom } = viewport();
    const size = untrack(store.paneSize);
    const onScreen = { x: rect.x * zoom + x, y: rect.y * zoom + y, width: rect.width * zoom, height: rect.height * zoom };
    if (rectsMeet({ x: 0, y: 0, width: size.width, height: size.height }, onScreen, true)) return;
    void instance.setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, { zoom });
  }

  function onKeyUp(event: KeyboardEvent) {
    const panKey = props.panActivationKeyCode === undefined ? "Space" : props.panActivationKeyCode;
    if (panKey !== null && matchesKeyCode(event, panKey)) panKeyHeld = false;
  }

  pane.addEventListener("pointerdown", onPointerDown);
  pane.addEventListener("pointerover", onPointerOver);
  pane.addEventListener("pointerleave", onPointerLeave);
  pane.addEventListener("wheel", onWheel, { passive: false });
  pane.addEventListener("dblclick", onDoubleClick);
  pane.addEventListener("contextmenu", onContextMenu);
  pane.addEventListener("keydown", onElementKeyDown);
  pane.addEventListener("focusin", onFocusIn);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  return () => {
    finish();
    unlistenTouches();
    touches.clear();
    pinch = null;
    if (wheelTimer !== null) clearTimeout(wheelTimer);
    store.setConnection({ inProgress: false });
    store.setClickConnectStart(null);
    store.setSelectionRect(null);
    pane.removeEventListener("pointerdown", onPointerDown);
    pane.removeEventListener("pointerover", onPointerOver);
    pane.removeEventListener("pointerleave", onPointerLeave);
    pane.removeEventListener("wheel", onWheel);
    pane.removeEventListener("dblclick", onDoubleClick);
    pane.removeEventListener("contextmenu", onContextMenu);
    pane.removeEventListener("keydown", onElementKeyDown);
    pane.removeEventListener("focusin", onFocusIn);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
  };
}
