import { describe, expect, test } from "bun:test";
import { addEdge, getEdgeId, reconnectEdge } from "../../src/core/edges";
import type { Connection, Edge } from "../../src/types/edges";

type LinkEdge = Edge<{ weight: number }, "link">;

const ab: LinkEdge = { id: "ab", source: "a", target: "b", type: "link", data: { weight: 1 } };
const bc: LinkEdge = { id: "bc", source: "b", target: "c", type: "link", data: { weight: 2 } };

describe("getEdgeId", () => {
  test("joins ends and handles, treating missing handles as empty", () => {
    expect(getEdgeId({ source: "a", target: "b", sourceHandle: "out", targetHandle: "in" })).toBe("sinflow__aout-bin");
    expect(getEdgeId({ source: "a", target: "b", sourceHandle: null })).toBe("sinflow__a-b");
  });
});

describe("addEdge", () => {
  test("appends a full edge and returns a new array", () => {
    const edges = [ab];
    const result = addEdge(bc, edges);
    expect(result).toEqual([ab, bc]);
    expect(result).not.toBe(edges);
    expect(edges).toEqual([ab]);
  });

  test("turns a connection into an edge with a generated id", () => {
    const connection: Connection = { source: "c", target: "a", sourceHandle: "out", targetHandle: null };
    expect(addEdge(connection, [ab])).toEqual([ab, { ...connection, id: "sinflow__cout-a" }]);
  });

  test("skips an edge whose ends and handles already exist, null and missing handles alike", () => {
    const connection: Connection = { source: "a", target: "b", sourceHandle: null, targetHandle: null };
    const result = addEdge(connection, [ab]);
    expect(result).toEqual([ab]);
    expect(addEdge({ ...connection, sourceHandle: "other" }, [ab])).toHaveLength(2);
  });

  test("skips a connection with an empty end", () => {
    expect(addEdge({ source: "", target: "b", sourceHandle: null, targetHandle: null }, [ab])).toEqual([ab]);
    expect(addEdge({ source: "a", target: "", sourceHandle: null, targetHandle: null }, [ab])).toEqual([ab]);
  });
});

describe("reconnectEdge", () => {
  const connection: Connection = { source: "a", target: "c", sourceHandle: "out", targetHandle: null };

  test("moves the edge to the new ends in place, with a new id", () => {
    expect(reconnectEdge(ab, connection, [ab, bc])).toEqual([
      { ...ab, id: "sinflow__aout-c", target: "c", sourceHandle: "out", targetHandle: null },
      bc,
    ]);
  });

  test("keeps the id with shouldReplaceId: false", () => {
    const [moved] = reconnectEdge(ab, connection, [ab], { shouldReplaceId: false });
    expect(moved?.id).toBe("ab");
    expect(moved?.target).toBe("c");
  });

  test("returns an unchanged copy for a missing edge or an empty end", () => {
    const edges = [bc];
    const result = reconnectEdge(ab, connection, edges);
    expect(result).toEqual([bc]);
    expect(result).not.toBe(edges);
    expect(reconnectEdge(ab, { ...connection, target: "" }, [ab])).toEqual([ab]);
  });
});
