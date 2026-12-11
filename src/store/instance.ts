import { untrack } from "sinwan/reactivity";
import { getViewportForBounds } from "../core/bounds";
import type { Edge } from "../types/edges";
import type { Rect } from "../types/geometry";
import type { Node } from "../types/nodes";
import type { InternalNode, SinFlowInstance } from "../types/store";
import type { FlowStore } from "./flow-store";
import { clampZoom, zoomAround } from "./viewport";

const ZOOM_STEP = 1.2;

function isList<T>(items: T | readonly T[]): items is readonly T[] {
  return Array.isArray(items);
}

function toList<T>(items: T | readonly T[]): readonly T[] {
  return isList(items) ? items : [items];
}

function unionRects(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const minX = Math.min(...rects.map((rect) => rect.x));
  const minY = Math.min(...rects.map((rect) => rect.y));
  const maxX = Math.max(...rects.map((rect) => rect.x + rect.width));
  const maxY = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** The imperative API over a store; every read is an untracked snapshot. Internal: `useSinFlow()` returns it. */
export function createSinFlowInstance<N extends Node, E extends Edge>(store: FlowStore<N, E>): SinFlowInstance<N, E> {
  const getInternalNode = (id: string) => untrack(() => store.internalNode(id));
  const getNode = (id: string) => untrack(() => store.internalNode(id)?.node());
  const getEdge = (id: string) => store.peekEdges().find((edge) => edge.id === id);
  const pane = () => untrack(store.paneSize);
  const viewport = () => untrack(store.viewport);
  const rectsOf = (nodes: readonly InternalNode<N>[]) => untrack(() => nodes.map((node) => node.rect()));
  const paneOrigin = () => {
    const element = store.paneElement();
    if (!element) return { x: 0, y: 0 };
    const { left, top } = element.getBoundingClientRect();
    return { x: left, y: top };
  };

  const fitRect = (bounds: Rect | null, padding: number, minZoom: number, maxZoom: number): Promise<boolean> => {
    const { width, height } = pane();
    if (!bounds || width === 0 || height === 0) return Promise.resolve(false);
    store.setViewport(getViewportForBounds(bounds, width, height, minZoom, maxZoom, padding));
    return Promise.resolve(true);
  };

  const zoomTo = (zoom: number): Promise<boolean> => {
    const { width, height } = pane();
    const next = clampZoom(zoom, store.minZoom(), store.maxZoom());
    store.setViewport(zoomAround(viewport(), next, { x: width / 2, y: height / 2 }));
    return Promise.resolve(true);
  };

  return {
    getNodes: () => store.peekNodes(),
    getNode,
    getInternalNode,
    setNodes: (update) => store.setNodes(update),
    addNodes: (nodes) => store.triggerNodeChanges(toList(nodes).map((item) => ({ type: "add", item }))),
    updateNode(id, update) {
      const node = getNode(id);
      if (!node) return;
      const patch = typeof update === "function" ? update(node) : update;
      store.triggerNodeChanges([{ type: "replace", id, item: { ...node, ...patch, id } }]);
    },
    updateNodeData(id, update) {
      const node = getNode(id);
      if (!node) return;
      const patch = typeof update === "function" ? update(node) : update;
      store.triggerNodeChanges([{ type: "replace", id, item: { ...node, data: { ...node.data, ...patch } } }]);
    },
    getEdges: () => store.peekEdges(),
    getEdge,
    setEdges: (update) => store.setEdges(update),
    addEdges: (edges) =>
      store.triggerEdgeChanges(toList(edges).map((edge) => ({ type: "add", item: store.withEdgeDefaults(edge) }))),
    updateEdge(id, update) {
      const edge = getEdge(id);
      if (!edge) return;
      const patch = typeof update === "function" ? update(edge) : update;
      store.triggerEdgeChanges([{ type: "replace", id, item: { ...edge, ...patch, id } }]);
    },
    updateEdgeData(id, update) {
      const edge = getEdge(id);
      if (!edge) return;
      const patch = typeof update === "function" ? update(edge) : update;
      store.triggerEdgeChanges([{ type: "replace", id, item: { ...edge, data: { ...edge.data, ...patch } } }]);
    },
    async deleteElements({ nodes = [], edges = [] }) {
      const all = store.peekNodes();
      const deletable = new Set(all.filter((node) => node.deletable !== false).map((node) => node.id));
      const nodeIds = new Set(nodes.map((node) => node.id).filter((id) => deletable.has(id)));
      let grew = nodeIds.size > 0;
      while (grew) {
        grew = false;
        for (const node of all) {
          if (node.parentId !== undefined && nodeIds.has(node.parentId) && !nodeIds.has(node.id)) {
            nodeIds.add(node.id);
            grew = true;
          }
        }
      }
      const edgeIds = new Set(edges.map((edge) => edge.id));
      const requested = {
        nodes: all.filter((node) => nodeIds.has(node.id)),
        edges: store
          .peekEdges()
          .filter(
            (edge) =>
              nodeIds.has(edge.source) || nodeIds.has(edge.target) || (edgeIds.has(edge.id) && edge.deletable !== false),
          ),
      };
      if (requested.nodes.length === 0 && requested.edges.length === 0) return { deletedNodes: [], deletedEdges: [] };
      const before = store.option("onBeforeDelete");
      const answer = before ? await before(requested) : true;
      if (answer === false) return { deletedNodes: [], deletedEdges: [] };
      const chosen = answer === true ? requested : answer;
      store.triggerEdgeChanges(chosen.edges.map((edge) => ({ type: "remove", id: edge.id })));
      store.triggerNodeChanges(chosen.nodes.map((node) => ({ type: "remove", id: node.id })));
      if (chosen.nodes.length > 0) store.option("onNodesDelete")?.(chosen.nodes);
      if (chosen.edges.length > 0) store.option("onEdgesDelete")?.(chosen.edges);
      store.option("onDelete")?.(chosen);
      return { deletedNodes: chosen.nodes, deletedEdges: chosen.edges };
    },
    toObject: () => ({
      nodes: store.peekNodes().map((node) => ({ ...node })),
      edges: store.peekEdges().map((edge) => ({ ...edge })),
      viewport: { ...viewport() },
    }),
    getNodesBounds(nodes) {
      const found = nodes.flatMap((node) => {
        const internal = getInternalNode(typeof node === "string" ? node : node.id);
        return internal ? [internal] : [];
      });
      return unionRects(rectsOf(found)) ?? { x: 0, y: 0, width: 0, height: 0 };
    },
    screenToFlowPosition(position) {
      const origin = paneOrigin();
      const { x, y, zoom } = viewport();
      return { x: (position.x - origin.x - x) / zoom, y: (position.y - origin.y - y) / zoom };
    },
    flowToScreenPosition(position) {
      const origin = paneOrigin();
      const { x, y, zoom } = viewport();
      return { x: position.x * zoom + x + origin.x, y: position.y * zoom + y + origin.y };
    },
    viewportInitialized: () => pane().width > 0 && pane().height > 0,
    getViewport: () => ({ ...viewport() }),
    setViewport(next) {
      store.setViewport(next);
      return Promise.resolve(true);
    },
    getZoom: () => viewport().zoom,
    zoomIn: () => zoomTo(viewport().zoom * ZOOM_STEP),
    zoomOut: () => zoomTo(viewport().zoom / ZOOM_STEP),
    zoomTo,
    setCenter(x, y, options = {}) {
      const { width, height } = pane();
      const zoom = clampZoom(options.zoom ?? viewport().zoom, store.minZoom(), store.maxZoom());
      store.setViewport({ x: width / 2 - x * zoom, y: height / 2 - y * zoom, zoom });
      return Promise.resolve(true);
    },
    fitView(options = {}) {
      const candidates = options.nodes
        ? options.nodes.flatMap((node) => {
            const internal = getInternalNode(node.id);
            return internal ? [internal] : [];
          })
        : untrack(store.internalNodes);
      const visible = candidates.filter((node) => options.includeHiddenNodes || !untrack(node.node).hidden);
      return fitRect(
        unionRects(rectsOf(visible)),
        options.padding ?? 0.1,
        options.minZoom ?? store.minZoom(),
        options.maxZoom ?? store.maxZoom(),
      );
    },
    fitBounds: (bounds, options = {}) => fitRect(bounds, options.padding ?? 0.1, store.minZoom(), store.maxZoom()),
  };
}
