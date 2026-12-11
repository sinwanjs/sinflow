import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";

/** What `isNode` narrows to: `Node` for unknown input, else the members of `T` that are nodes. */
export type NodeOf<T> = unknown extends T ? T & Node : Extract<T, Node>;

/** What `isEdge` narrows to: `Edge` for unknown input, else the members of `T` that are edges. */
export type EdgeOf<T> = unknown extends T ? T & Edge : Extract<T, Edge>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * True when `value` has a string `id`, a numeric `position.x` and `position.y`,
 * an object `data`, and no `source` or `target`. Narrows unknown input to
 * `Node`, and a union such as `TaskNode | LinkEdge` to its node members.
 */
export function isNode<T>(value: T): value is NodeOf<T> {
  if (!isRecord(value) || typeof value.id !== "string") return false;
  if ("source" in value || "target" in value) return false;
  const { position, data } = value;
  return isRecord(position) && typeof position.x === "number" && typeof position.y === "number" && isRecord(data);
}

/**
 * True when `value` has string `id`, `source` and `target` fields. Narrows
 * unknown input to `Edge`, and a union to its edge members.
 */
export function isEdge<T>(value: T): value is EdgeOf<T> {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.source === "string" &&
    typeof value.target === "string"
  );
}
