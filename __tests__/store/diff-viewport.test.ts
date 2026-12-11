import { describe, expect, test } from "bun:test";
import { applyNodeChanges } from "../../src/core/changes";
import { diffById } from "../../src/store/diff";
import { clampZoom, sameViewport, zoomAround } from "../../src/store/viewport";
import type { Node } from "../../src/types/nodes";

const node = (id: string, x = 0): Node => ({ id, position: { x, y: 0 }, data: {} });

describe("diffById", () => {
  test("removes, replaces changed objects and adds at their index", () => {
    const a = node("a");
    const previous = [a, node("b"), node("c")];
    const next = [node("z"), a, node("c", 5)];
    expect(diffById(previous, next)).toEqual([
      { type: "remove", id: "b" },
      { type: "add", item: node("z"), index: 0 },
      { type: "replace", id: "c", item: node("c", 5) },
    ]);
  });

  test("applied with applyNodeChanges, gives the next list", () => {
    const previous = [node("a"), node("b"), node("c")];
    const next = [node("x"), previous[0] ?? node("a"), node("c", 9), node("y")];
    expect(applyNodeChanges(diffById(previous, next), previous)).toEqual(next);
  });

  test("is empty for the same objects", () => {
    const list = [node("a")];
    expect(diffById(list, [...list])).toEqual([]);
  });
});

describe("viewport helpers", () => {
  test("clampZoom limits the zoom", () => {
    expect([clampZoom(0.1, 0.5, 2), clampZoom(1, 0.5, 2), clampZoom(5, 0.5, 2)]).toEqual([0.5, 1, 2]);
  });

  test("sameViewport compares every field", () => {
    const base = { x: 1, y: 2, zoom: 1 };
    expect(sameViewport(base, { ...base })).toBe(true);
    expect(sameViewport(base, { ...base, x: 0 })).toBe(false);
    expect(sameViewport(base, { ...base, y: 0 })).toBe(false);
    expect(sameViewport(base, { ...base, zoom: 2 })).toBe(false);
  });

  test("zoomAround keeps the flow point under the anchor", () => {
    const viewport = { x: 100, y: 50, zoom: 1 };
    const anchor = { x: 300, y: 250 };
    const next = zoomAround(viewport, 2, anchor);
    const before = { x: (anchor.x - viewport.x) / viewport.zoom, y: (anchor.y - viewport.y) / viewport.zoom };
    const after = { x: (anchor.x - next.x) / next.zoom, y: (anchor.y - next.y) / next.zoom };
    expect(after).toEqual(before);
    expect(next).toEqual({ x: -100, y: -150, zoom: 2 });
  });
});
