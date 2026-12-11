import { computed, type Computed } from "sinwan/reactivity";
import { nodesMeasured } from "../components/sin-flow";
import type { Node } from "../types/nodes";
import type { InternalNode } from "../types/store";
import { useStoreApi } from "./context";

/** The internal node with this id (its node, box and handles), live; `undefined` while there is none. */
export function useInternalNode<N extends Node = Node>(id: string): Computed<InternalNode<N> | undefined> {
  const store = useStoreApi<N>();
  return computed(() => store.internalNode(id));
}

/**
 * True once the flow has nodes and every one of them (hidden ones only with
 * `includeHiddenNodes`) has a measured width and height; false again while a
 * new node waits to be measured.
 */
export function useNodesInitialized(options: { includeHiddenNodes?: boolean } = {}): Computed<boolean> {
  const store = useStoreApi();
  return computed(() => nodesMeasured(store.nodes(), options.includeHiddenNodes === true));
}

/**
 * A function that measures nodes again (size and handles). Call it after
 * changing a node's handles or layout in a way its size alone does not show.
 */
export function useUpdateNodeInternals(): (ids: string | readonly string[]) => void {
  const store = useStoreApi();
  return (ids) => store.updateNodeInternals(typeof ids === "string" ? [ids] : ids);
}
