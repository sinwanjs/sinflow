import { describe, expect, test } from "bun:test";
import { applyEdgeChanges, applyNodeChanges } from "../../src/core/changes";
import type { EdgeChange, NodeChange } from "../../src/types/changes";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";

type TaskNode = Node<{ title: string }, "task">;

const task = (id: string, x = 0): TaskNode => ({ id, type: "task", position: { x, y: 0 }, data: { title: id } });

describe("applyNodeChanges", () => {
  test("keeps unchanged nodes by identity and returns a new array", () => {
    const nodes = [task("a"), task("b")];
    const result = applyNodeChanges([{ type: "select", id: "b", selected: true }], nodes);
    expect(result).not.toBe(nodes);
    expect(result[0]).toBe(nodes[0]);
    expect(result[1]).toEqual({ ...task("b"), selected: true });
    expect(nodes[1]?.selected).toBeUndefined();
  });

  test("moves and flags dragging, leaving fields the change omits", () => {
    const [moved] = applyNodeChanges([{ type: "position", id: "a", position: { x: 5, y: 6 }, dragging: true }], [task("a")]);
    expect(moved).toEqual({ ...task("a"), position: { x: 5, y: 6 }, dragging: true });
    const [same] = applyNodeChanges([{ type: "position", id: "a" }], [task("a", 3)]);
    expect(same).toEqual(task("a", 3));
  });

  test("stores measured size, and width or height only when setAttributes names them", () => {
    const dimensions = { width: 120, height: 40 };
    const [measured] = applyNodeChanges([{ type: "dimensions", id: "a", dimensions, resizing: true }], [task("a")]);
    expect(measured).toEqual({ ...task("a"), measured: dimensions, resizing: true });
    const [both] = applyNodeChanges([{ type: "dimensions", id: "a", dimensions, setAttributes: true }], [task("a")]);
    expect([both?.width, both?.height]).toEqual([120, 40]);
    const [width] = applyNodeChanges([{ type: "dimensions", id: "a", dimensions, setAttributes: "width" }], [task("a")]);
    expect([width?.width, width?.height]).toEqual([120, undefined]);
    const [height] = applyNodeChanges([{ type: "dimensions", id: "a", dimensions, setAttributes: "height" }], [task("a")]);
    expect([height?.width, height?.height]).toEqual([undefined, 40]);
    const [none] = applyNodeChanges([{ type: "dimensions", id: "a", setAttributes: true }], [task("a")]);
    expect(none).toEqual(task("a"));
  });

  test("removes, replaces, and inserts added nodes at an index or the end", () => {
    const changes: NodeChange<TaskNode>[] = [
      { type: "remove", id: "a" },
      { type: "replace", id: "b", item: task("b", 9) },
      { type: "add", item: task("z") },
      { type: "add", item: task("first"), index: 0 },
    ];
    expect(applyNodeChanges(changes, [task("a"), task("b")]).map((n) => [n.id, n.position.x])).toEqual([
      ["first", 0],
      ["b", 9],
      ["z", 0],
    ]);
  });

  test("applies several changes to one node in order and stops after a removal", () => {
    const changes: NodeChange<TaskNode>[] = [
      { type: "select", id: "a", selected: true },
      { type: "position", id: "a", position: { x: 1, y: 1 } },
      { type: "remove", id: "b" },
      { type: "select", id: "b", selected: true },
    ];
    expect(applyNodeChanges(changes, [task("a"), task("b")])).toEqual([
      { ...task("a"), selected: true, position: { x: 1, y: 1 } },
    ]);
  });

  test("ignores changes for unknown ids", () => {
    const nodes = [task("a")];
    expect(applyNodeChanges([{ type: "remove", id: "x" }], nodes)).toEqual(nodes);
  });
});

describe("applyEdgeChanges", () => {
  const edge = (id: string): Edge => ({ id, source: "a", target: "b" });

  test("selects, removes, replaces and adds", () => {
    const changes: EdgeChange[] = [
      { type: "select", id: "e1", selected: true },
      { type: "remove", id: "e2" },
      { type: "replace", id: "e3", item: { ...edge("e3"), animated: true } },
      { type: "add", item: edge("e4") },
      { type: "add", item: edge("e0"), index: 0 },
    ];
    expect(applyEdgeChanges(changes, [edge("e1"), edge("e2"), edge("e3")])).toEqual([
      edge("e0"),
      { ...edge("e1"), selected: true },
      { ...edge("e3"), animated: true },
      edge("e4"),
    ]);
  });
});
