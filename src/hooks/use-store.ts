import { computed, type Computed } from "sinwan/reactivity";
import type { FlowStore } from "../store/flow-store";
import { createSinFlowInstance } from "../store/instance";
import type { Edge } from "../types/edges";
import type { Viewport } from "../types/geometry";
import type { Node } from "../types/nodes";
import type { SinFlowInstance } from "../types/store";
import { useStoreApi } from "./context";

/** One entry of `useNodesData(ids)`: a node's id, type and data. */
export type NodeDataEntry<N extends Node = Node> = { id: string; type: N["type"] | undefined; data: N["data"] };

function toDataEntry<N extends Node>(node: N): NodeDataEntry<N> {
  return { id: node.id, type: node.type, data: node.data };
}

/** A computed over the store: `selector` runs again when what it read changes. Call it in a component setup. */
export function useStore<T, N extends Node = Node, E extends Edge = Edge>(
  selector: (store: FlowStore<N, E>) => T,
): Computed<T> {
  const store = useStoreApi<N, E>();
  return computed(() => selector(store));
}

/** The flow's nodes, live. Updates when any node changes; prefer `useNodesData` or `useStore` for less. */
export function useNodes<N extends Node = Node>(): Computed<N[]> {
  return useStore((store: FlowStore<N>) => store.nodes());
}

/** The flow's edges, live. */
export function useEdges<E extends Edge = Edge>(): Computed<E[]> {
  return useStore((store: FlowStore<Node, E>) => store.edges());
}

/** The viewport (`x`, `y`, `zoom`), live. */
export function useViewport(): Computed<Viewport> {
  return useStore((store) => store.viewport());
}

/**
 * The data of one node (`null` when there is none with that id), or `{ id,
 * type, data }` for several, skipping missing ids. Updates only when those
 * nodes change.
 */
export function useNodesData<N extends Node = Node>(id: string): Computed<N["data"] | null>;
export function useNodesData<N extends Node = Node>(ids: readonly string[]): Computed<NodeDataEntry<N>[]>;
export function useNodesData<N extends Node = Node>(
  idOrIds: string | readonly string[],
): Computed<N["data"] | null> | Computed<NodeDataEntry<N>[]> {
  const store = useStoreApi<N>();
  if (typeof idOrIds === "string") return computed(() => store.internalNode(idOrIds)?.node().data ?? null);
  return computed(() =>
    idOrIds.flatMap((id) => {
      const node = store.internalNode(id)?.node();
      return node ? [toDataEntry(node)] : [];
    }),
  );
}

/** The imperative API of the nearest flow: read, add, update and delete elements, and move the viewport. */
export function useSinFlow<N extends Node = Node, E extends Edge = Edge>(): SinFlowInstance<N, E> {
  return createSinFlowInstance(useStoreApi<N, E>());
}
