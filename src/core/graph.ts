import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";

/** Anything with a node id: a node, or `{ id }`. */
export type NodeRef = Pick<Node, "id">;

/** The nodes that an edge leads to from `node`, in the order of `nodes`. */
export function getOutgoers<N extends Node>(node: NodeRef, nodes: readonly N[], edges: readonly Edge[]): N[] {
  const targets = new Set(edges.filter((edge) => edge.source === node.id).map((edge) => edge.target));
  return nodes.filter((candidate) => targets.has(candidate.id));
}

/** The nodes that an edge leads from into `node`, in the order of `nodes`. */
export function getIncomers<N extends Node>(node: NodeRef, nodes: readonly N[], edges: readonly Edge[]): N[] {
  const sources = new Set(edges.filter((edge) => edge.target === node.id).map((edge) => edge.source));
  return nodes.filter((candidate) => sources.has(candidate.id));
}

/** The edges that start or end at any of `nodes`, in the order of `edges`. */
export function getConnectedEdges<E extends Edge>(nodes: readonly NodeRef[], edges: readonly E[]): E[] {
  const ids = new Set(nodes.map((node) => node.id));
  return edges.filter((edge) => ids.has(edge.source) || ids.has(edge.target));
}
