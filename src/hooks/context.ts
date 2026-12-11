import { inject } from "sinwan/component";
import type { FlowStore } from "../store/flow-store";
import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";

/** The key a flow's store is provided under. Internal: `SinFlowProvider` provides it, `useStoreApi` injects it. */
export const SINFLOW_STORE_KEY: unique symbol = Symbol("sinflow.store");

/**
 * The store of the nearest `SinFlowProvider` (or `SinFlow`). Call it in a
 * component setup. `N` and `E` state the node and edge types the app gave
 * the flow; they are not checked at runtime. Throws without a provider.
 */
export function useStoreApi<N extends Node = Node, E extends Edge = Edge>(): FlowStore<N, E> {
  const store = inject<FlowStore<N, E> | undefined>(SINFLOW_STORE_KEY, undefined);
  if (!store) throw new Error("sinflow: useStoreApi() needs a <SinFlowProvider> or <SinFlow> above this component");
  return store;
}
