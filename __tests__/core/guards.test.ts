import { describe, expect, test } from "bun:test";
import { isEdge, isNode } from "../../src/core/guards";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";

const node: Node = { id: "a", position: { x: 1, y: 2 }, data: {} };
const edge: Edge = { id: "e", source: "a", target: "b" };

describe("isNode", () => {
  test("accepts a node", () => {
    expect(isNode(node)).toBe(true);
  });

  test("rejects edges, non-objects and malformed nodes", () => {
    for (const value of [
      edge,
      { ...node, source: "a" },
      { ...node, target: "b" },
      null,
      "a",
      { ...node, id: 1 },
      { ...node, position: null },
      { ...node, position: { x: "1", y: 2 } },
      { ...node, position: { x: 1, y: "2" } },
      { id: "a", position: { x: 1, y: 2 } },
    ]) {
      expect(isNode(value)).toBe(false);
    }
  });

  test("narrows a mixed list to its nodes", () => {
    const elements: Array<Node | Edge> = [node, edge];
    const nodes = elements.filter(isNode);
    expect(nodes).toEqual([node]);
  });
});

describe("isEdge", () => {
  test("accepts an edge and rejects the rest", () => {
    expect(isEdge(edge)).toBe(true);
    for (const value of [node, null, 1, { id: "e", source: "a" }, { id: "e", source: "a", target: 2 }, { source: "a", target: "b" }]) {
      expect(isEdge(value)).toBe(false);
    }
  });
});
