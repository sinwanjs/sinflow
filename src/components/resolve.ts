import { BUILTIN_EDGE_TYPES } from "./builtin-edges";
import { BUILTIN_NODE_TYPES } from "./builtin-nodes";
import type { EdgeComponent, NodeComponent } from "./types";

/**
 * Narrows a `nodeTypes`/`edgeTypes` entry to a component. The maps are typed
 * per kind (`NodeTypes<TaskNode | NoteNode>`), but a lookup by a runtime
 * `type` string cannot be expressed in TypeScript; the renderer only ever
 * gives a component the props of a node whose `type` is the component's key,
 * which is what the map's type promised. The same holds for a
 * `connectionLineComponent` typed for the flow's node type. Internal: used by
 * `resolveNodeType`, `resolveEdgeType` and the connection line.
 */
export function isComponent<C>(value: unknown): value is C {
  return typeof value === "function";
}

/** The component for a node `type` from `nodeTypes`, then the built-ins; `null` when neither has it. Internal: the node renderer. */
export function resolveNodeType(nodeTypes: object | undefined, type: string): NodeComponent | null {
  const custom: unknown = nodeTypes ? Reflect.get(nodeTypes, type) : undefined;
  if (isComponent<NodeComponent>(custom)) return custom;
  return BUILTIN_NODE_TYPES[type] ?? null;
}

/** The component for an edge `type` from `edgeTypes`, then the built-ins; `null` when neither has it. Internal: the edge renderer. */
export function resolveEdgeType(edgeTypes: object | undefined, type: string): EdgeComponent | null {
  const custom: unknown = edgeTypes ? Reflect.get(edgeTypes, type) : undefined;
  if (isComponent<EdgeComponent>(custom)) return custom;
  return BUILTIN_EDGE_TYPES[type] ?? null;
}
