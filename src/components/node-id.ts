import { inject } from "sinwan/component";

/** The key each node wrapper provides its node id under. Internal: the node renderer provides it. */
export const NODE_ID_KEY: unique symbol = Symbol("sinflow.node-id");

/** The id of the node this component is rendered in, or `null` outside a node. Call it in a component setup. */
export function useNodeId(): string | null {
  return inject<string | null>(NODE_ID_KEY, null);
}
