import { computed, type Computed } from "sinwan/reactivity";
import { useNodeId } from "../components/node-id";
import type { Edge } from "../types/edges";
import type { ConnectionState, HandleConnection, NodeConnection } from "../types/interaction";
import type { HandleType, Node } from "../types/nodes";
import { useStoreApi } from "./context";

/** Options of `useHandleConnections`: the handle's type, its id (when the node has several), and the node (default: the enclosing node). */
export type UseHandleConnectionsOptions = { type: HandleType; id?: string | null; nodeId?: string };

/** Options of `useNodeConnections`: the node (default: the enclosing node), and optionally only one handle type or handle id. */
export type UseNodeConnectionsOptions = { id?: string; handleType?: HandleType; handleId?: string | null };

function toConnection(edge: Edge): HandleConnection {
  return {
    edgeId: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? null,
    targetHandle: edge.targetHandle ?? null,
  };
}

function touches(edge: Edge, nodeId: string, type: HandleType, handleId: string | null | undefined): boolean {
  const node = type === "source" ? edge.source : edge.target;
  const handle = (type === "source" ? edge.sourceHandle : edge.targetHandle) ?? null;
  return node === nodeId && (handleId === undefined || handle === handleId);
}

function requireNodeId(id: string | undefined, hook: string): string {
  const nodeId = id ?? useNodeId();
  if (nodeId === null) throw new Error(`sinflow: ${hook} needs a node id: pass one, or call it inside a node component`);
  return nodeId;
}

/** The connection being drawn, live: `{ inProgress: false }` or where it starts, where it is and whether its target is valid. */
export function useConnection<N extends Node = Node>(): Computed<ConnectionState<N>> {
  const store = useStoreApi<N>();
  return computed(() => store.connection());
}

/**
 * The edges attached to one handle, live, as connections with their edge id.
 * Inside a node component the node defaults to that node. A missing `id`
 * matches every handle of the type.
 */
export function useHandleConnections(options: UseHandleConnectionsOptions): Computed<HandleConnection[]> {
  const store = useStoreApi();
  const nodeId = requireNodeId(options.nodeId, "useHandleConnections()");
  return computed(() =>
    store
      .edges()
      .filter((edge) => touches(edge, nodeId, options.type, options.id))
      .map(toConnection),
  );
}

/**
 * The edges attached to a node, live, as connections with their edge id; with
 * `handleType` only on that side, with `handleId` only that handle.
 */
export function useNodeConnections(options: UseNodeConnectionsOptions = {}): Computed<NodeConnection[]> {
  const store = useStoreApi();
  const nodeId = requireNodeId(options.id, "useNodeConnections()");
  const sides: readonly HandleType[] = options.handleType ? [options.handleType] : ["source", "target"];
  return computed(() =>
    store
      .edges()
      .filter((edge) => sides.some((side) => touches(edge, nodeId, side, options.handleId)))
      .map(toConnection),
  );
}
