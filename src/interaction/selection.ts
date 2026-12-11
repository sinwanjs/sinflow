import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";

/** A change of an item's `selected` flag. */
export type SelectChange = { type: "select"; id: string; selected: boolean };

/** Select changes that make `selected(item)` true for exactly the chosen items; items already right get none. Internal: selection gestures. */
export function selectionChanges<T extends { id: string; selected?: boolean | undefined }>(
  items: readonly T[],
  selected: (item: T) => boolean,
): SelectChange[] {
  return items.flatMap((item) => {
    const next = selected(item);
    return (item.selected === true) === next ? [] : [{ type: "select" as const, id: item.id, selected: next }];
  });
}

/** The selected nodes and edges, in list order. Internal: `onSelectionChange` and deleting the selection. */
export function selectedElements<N extends Node, E extends Edge>(nodes: readonly N[], edges: readonly E[]): { nodes: N[]; edges: E[] } {
  return { nodes: nodes.filter((node) => node.selected === true), edges: edges.filter((edge) => edge.selected === true) };
}

/** A key that changes only when the set of selected ids changes. Internal: `onSelectionChange`. */
export function selectionKey(nodes: readonly Node[], edges: readonly Edge[]): string {
  const { nodes: selectedNodes, edges: selectedEdges } = selectedElements(nodes, edges);
  return `${selectedNodes.map((node) => node.id).join("\u0000")}\u0001${selectedEdges.map((edge) => edge.id).join("\u0000")}`;
}

/**
 * The ids of `ids` that have no ancestor in `ids`: moving a parent moves its
 * children, so a child dragged along with its parent must not move again.
 * `parentOf` gives a node's `parentId`; a cycle ends the walk. Internal: node drag.
 */
export function dragRoots(ids: readonly string[], parentOf: (id: string) => string | undefined): string[] {
  const chosen = new Set(ids);
  return ids.filter((id) => {
    const seen = new Set([id]);
    for (let parent = parentOf(id); parent !== undefined && !seen.has(parent); parent = parentOf(parent)) {
      if (chosen.has(parent)) return false;
      seen.add(parent);
    }
    return true;
  });
}
