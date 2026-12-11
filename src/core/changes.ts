import type { EdgeAddChange, EdgeChange, NodeAddChange, NodeChange } from "../types/changes";
import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";

type KeyedNodeChange<N extends Node> = Exclude<NodeChange<N>, { type: "add" }>;

type KeyedEdgeChange<E extends Edge> = Exclude<EdgeChange<E>, { type: "add" }>;

function insertAdded<T>(items: T[], added: readonly { item: T; index?: number }[]): T[] {
  for (const { item, index } of added) {
    if (index === undefined) items.push(item);
    else items.splice(index, 0, item);
  }
  return items;
}

function applyKeyed<T extends { id: string }, C>(
  items: readonly T[],
  pending: ReadonlyMap<string, readonly C[]>,
  apply: (change: C, item: T) => T | null,
): T[] {
  const kept: T[] = [];
  for (const item of items) {
    const next = (pending.get(item.id) ?? []).reduce<T | null>(
      (current, change) => (current === null ? null : apply(change, current)),
      item,
    );
    if (next !== null) kept.push(next);
  }
  return kept;
}

function applyNodeChange<N extends Node>(change: KeyedNodeChange<N>, node: N): N | null {
  switch (change.type) {
    case "remove":
      return null;
    case "replace":
      return change.item;
    case "select":
      return { ...node, selected: change.selected };
    case "position":
      return {
        ...node,
        ...(change.position ? { position: change.position } : {}),
        ...(change.dragging !== undefined ? { dragging: change.dragging } : {}),
      };
    case "dimensions": {
      const { dimensions, setAttributes, resizing } = change;
      return {
        ...node,
        ...(dimensions ? { measured: { width: dimensions.width, height: dimensions.height } } : {}),
        ...(dimensions && (setAttributes === true || setAttributes === "width") ? { width: dimensions.width } : {}),
        ...(dimensions && (setAttributes === true || setAttributes === "height") ? { height: dimensions.height } : {}),
        ...(resizing !== undefined ? { resizing } : {}),
      };
    }
  }
}

function applyEdgeChange<E extends Edge>(change: KeyedEdgeChange<E>, edge: E): E | null {
  switch (change.type) {
    case "remove":
      return null;
    case "replace":
      return change.item;
    case "select":
      return { ...edge, selected: change.selected };
  }
}

/**
 * A new array with `changes` applied in order: a changed node becomes a new
 * object, an unchanged one keeps its identity, removed nodes are dropped, and
 * added nodes are inserted at `index` or appended. Changes for unknown ids
 * are ignored.
 */
export function applyNodeChanges<N extends Node>(changes: readonly NodeChange<N>[], nodes: readonly N[]): N[] {
  const pending = new Map<string, KeyedNodeChange<N>[]>();
  const added: NodeAddChange<N>[] = [];
  for (const change of changes) {
    if (change.type === "add") added.push(change);
    else pending.set(change.id, [...(pending.get(change.id) ?? []), change]);
  }
  return insertAdded(applyKeyed(nodes, pending, applyNodeChange), added);
}

/** The edge counterpart of `applyNodeChanges`: add, remove, replace and select. */
export function applyEdgeChanges<E extends Edge>(changes: readonly EdgeChange<E>[], edges: readonly E[]): E[] {
  const pending = new Map<string, KeyedEdgeChange<E>[]>();
  const added: EdgeAddChange<E>[] = [];
  for (const change of changes) {
    if (change.type === "add") added.push(change);
    else pending.set(change.id, [...(pending.get(change.id) ?? []), change]);
  }
  return insertAdded(applyKeyed(edges, pending, applyEdgeChange), added);
}
