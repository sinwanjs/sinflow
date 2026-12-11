import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";

/** `count` nodes in rows of 40 (150 by 80 apart) and a chain of edges `e<i>` from node `n<i>` to `n<i+1>`. */
export function grid(count: number): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = Array.from({ length: count }, (_, index) => ({
    id: `n${index}`,
    position: { x: (index % 40) * 150, y: Math.floor(index / 40) * 80 },
    data: { label: `Node ${index}` },
  }));
  const edges: Edge[] = Array.from({ length: count - 1 }, (_, index) => ({ id: `e${index}`, source: `n${index}`, target: `n${index + 1}` }));
  return { nodes, edges };
}
