import type { NodeLookup } from "../core/bounds";
import type { ZIndexMode } from "../types/display";
import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";

/** How far selection lifts a node or an edge when elevation on select is on. */
export const SELECTED_Z = 1000;

/** The stacking settings of a flow. Internal: read from the store's options. */
export type ZIndexSettings = {
  mode: ZIndexMode;
  elevateNodesOnSelect: boolean;
  elevateEdgesOnSelect: boolean;
};

function ownZ(zIndex: number | undefined, selected: boolean | undefined, mode: ZIndexMode, elevate: boolean): number {
  const base = zIndex ?? 0;
  return mode !== "manual" && elevate && selected === true ? base + SELECTED_Z : base;
}

/**
 * The z-index a node is drawn with. `manual`: its `zIndex` (default 0).
 * `basic`: that, plus `SELECTED_Z` while selected when `elevateNodesOnSelect`.
 * `auto`: as `basic`, and a child is at least one above its parent, so a sub
 * flow's children stay above their parent (a missing parent or a cycle ends
 * the chain). Internal: `InternalNode.z`.
 */
export function nodeZIndex(node: Node, lookup: NodeLookup, settings: ZIndexSettings): number {
  const own = ownZ(node.zIndex, node.selected, settings.mode, settings.elevateNodesOnSelect);
  if (settings.mode !== "auto" || node.parentId === undefined) return own;
  const chain: Node[] = [];
  const seen = new Set<string>([node.id]);
  let parentId: string | undefined = node.parentId;
  while (parentId !== undefined && !seen.has(parentId)) {
    const parent = lookup.get(parentId);
    if (!parent) break;
    chain.unshift(parent);
    seen.add(parentId);
    parentId = parent.parentId;
  }
  let z: number | null = null;
  for (const ancestor of [...chain, node]) {
    const value = ownZ(ancestor.zIndex, ancestor.selected, settings.mode, settings.elevateNodesOnSelect);
    z = z === null ? value : Math.max(value, z + 1);
  }
  return z ?? own;
}

/** One end of an edge for `edgeZIndex`: the node's drawn z and whether it sits in a sub flow. */
export type EdgeEndZ = { z: number; inSubFlow: boolean };

/**
 * The z-index an edge is drawn with: its `zIndex` (default 0), plus
 * `SELECTED_Z` while selected when `elevateEdgesOnSelect` (not in `manual`).
 * In `auto`, an edge with an end inside a sub flow is raised to that end's z,
 * so it shows above the parent but stays under the nodes it joins. Internal:
 * the edge wrapper.
 */
export function edgeZIndex(edge: Edge, source: EdgeEndZ | undefined, target: EdgeEndZ | undefined, settings: ZIndexSettings): number {
  const own = ownZ(edge.zIndex, edge.selected, settings.mode, settings.elevateEdgesOnSelect);
  if (settings.mode !== "auto") return own;
  const lifts = [source, target].flatMap((end) => (end?.inSubFlow ? [end.z] : []));
  return Math.max(own, ...lifts);
}
