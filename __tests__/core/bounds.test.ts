import { describe, expect, test } from "bun:test";
import { getNodeDimensions, getNodesBounds, getViewportForBounds } from "../../src/core/bounds";
import type { Node } from "../../src/types/nodes";

const box = (id: string, x: number, y: number, extra: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: {},
  width: 100,
  height: 50,
  ...extra,
});

describe("getNodeDimensions", () => {
  test("prefers measured, then width/height, then initial size, then 0", () => {
    expect(getNodeDimensions(box("a", 0, 0, { measured: { width: 10, height: 20 } }))).toEqual({ width: 10, height: 20 });
    expect(getNodeDimensions(box("a", 0, 0))).toEqual({ width: 100, height: 50 });
    expect(
      getNodeDimensions({ id: "a", position: { x: 0, y: 0 }, data: {}, initialWidth: 7, initialHeight: 8 }),
    ).toEqual({ width: 7, height: 8 });
    expect(getNodeDimensions({ id: "a", position: { x: 0, y: 0 }, data: {} })).toEqual({ width: 0, height: 0 });
  });
});

describe("getNodesBounds", () => {
  test("is a zero rectangle for no nodes", () => {
    expect(getNodesBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  test("encloses every node", () => {
    expect(getNodesBounds([box("a", 0, 0), box("b", 200, -30)])).toEqual({ x: 0, y: -30, width: 300, height: 80 });
  });

  test("applies the default origin and a node's own origin", () => {
    expect(getNodesBounds([box("a", 100, 100)], { nodeOrigin: [0.5, 0.5] })).toEqual({ x: 50, y: 75, width: 100, height: 50 });
    expect(getNodesBounds([box("a", 100, 100, { origin: [1, 1] })], { nodeOrigin: [0.5, 0.5] })).toEqual({
      x: 0,
      y: 50,
      width: 100,
      height: 50,
    });
  });

  test("places children relative to their parent's top-left corner", () => {
    const parent = box("p", 100, 100, { origin: [0.5, 0.5] });
    const child = box("c", 10, 20, { parentId: "p" });
    expect(getNodesBounds([child, parent])).toEqual({ x: 50, y: 75, width: 110, height: 70 });
    expect(getNodesBounds([child], { nodeLookup: new Map([["p", parent]]) })).toEqual({ x: 60, y: 95, width: 100, height: 50 });
  });

  test("throws on a missing parent or a parent cycle", () => {
    expect(() => getNodesBounds([box("c", 0, 0, { parentId: "p" })])).toThrow('parent "p" of node "c" was not found');
    const a = box("a", 0, 0, { parentId: "b" });
    const b = box("b", 0, 0, { parentId: "a" });
    expect(() => getNodesBounds([a, b])).toThrow("is its own ancestor (parentId cycle)");
    expect(() => getNodesBounds([box("self", 0, 0, { parentId: "self" })])).toThrow('node "self" is its own ancestor');
  });
});

describe("getViewportForBounds", () => {
  test("centers and fits the bounds with padding", () => {
    const { x, y, zoom } = getViewportForBounds({ x: 0, y: 0, width: 100, height: 100 }, 1100, 550, 0.1, 10, 0.1);
    expect(x).toBeCloseTo(300);
    expect(y).toBeCloseTo(25);
    expect(zoom).toBeCloseTo(5);
  });

  test("uses 10% padding by default and clamps the zoom", () => {
    const bounds = { x: 0, y: 0, width: 1000, height: 1000 };
    expect(getViewportForBounds(bounds, 1100, 1100, 0.5, 2).zoom).toBe(1);
    expect(getViewportForBounds(bounds, 100, 100, 0.5, 2).zoom).toBe(0.5);
    expect(getViewportForBounds({ x: 0, y: 0, width: 0, height: 0 }, 100, 100, 0.5, 2)).toEqual({ x: 50, y: 50, zoom: 2 });
  });
});
