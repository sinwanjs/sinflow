import { describe, expect, test } from "bun:test";
import { getConnectedEdges, getIncomers, getOutgoers } from "../../src/core/graph";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";

const node = (id: string): Node => ({ id, position: { x: 0, y: 0 }, data: {} });
const edge = (source: string, target: string): Edge => ({ id: `${source}-${target}`, source, target });

const nodes = ["a", "b", "c", "d"].map(node);
const edges = [edge("a", "b"), edge("a", "c"), edge("c", "b"), edge("b", "b")];

describe("getOutgoers", () => {
  test("lists target nodes in node order, once each", () => {
    expect(getOutgoers({ id: "a" }, nodes, [...edges, edge("a", "b")]).map((n) => n.id)).toEqual(["b", "c"]);
  });

  test("includes the node itself for a self-loop, and is empty for a sink", () => {
    expect(getOutgoers({ id: "b" }, nodes, edges).map((n) => n.id)).toEqual(["b"]);
    expect(getOutgoers({ id: "d" }, nodes, edges)).toEqual([]);
  });
});

describe("getIncomers", () => {
  test("lists source nodes in node order", () => {
    expect(getIncomers({ id: "b" }, nodes, edges).map((n) => n.id)).toEqual(["a", "b", "c"]);
    expect(getIncomers({ id: "a" }, nodes, edges)).toEqual([]);
  });
});

describe("getConnectedEdges", () => {
  test("keeps edges touching any of the nodes, in edge order", () => {
    expect(getConnectedEdges([{ id: "c" }], edges).map((e) => e.id)).toEqual(["a-c", "c-b"]);
    expect(getConnectedEdges([{ id: "d" }], edges)).toEqual([]);
    expect(getConnectedEdges([], edges)).toEqual([]);
  });
});
