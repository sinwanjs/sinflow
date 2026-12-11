import { describe, expect, test } from "bun:test";
import { findConnectionTarget, handleCenter, toConnection } from "../../src/interaction/connection";
import { defaultMultiSelectionKey, isEditableTarget, matchesKeyCode, modifierHeld } from "../../src/interaction/keys";
import { clampPosition, clampViewport, rectFromPoints, rectsMeet, screenRectToFlow, snapPosition } from "../../src/interaction/math";
import { dragRoots, selectedElements, selectionChanges, selectionKey } from "../../src/interaction/selection";
import type { Edge } from "../../src/types/edges";
import { ConnectionMode } from "../../src/types/interaction";
import type { Handle, Node } from "../../src/types/nodes";
import type { InternalNode } from "../../src/types/store";
import { setupDom, teardownDom } from "../helpers";

const key = (key: string, mods: Partial<Record<"shiftKey" | "ctrlKey" | "altKey" | "metaKey", boolean>> = {}, code = "") => ({
  key,
  code,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
});

describe("math", () => {
  test("snaps to the nearest grid point", () => {
    expect(snapPosition({ x: 14, y: 26 }, [10, 25])).toEqual({ x: 10, y: 25 });
  });

  test("clamps a box inside an extent, keeping it at the minimum when it does not fit", () => {
    const extent: [[number, number], [number, number]] = [[0, 0], [200, 100]];
    expect(clampPosition({ x: -5, y: 90 }, extent, { width: 50, height: 20 })).toEqual({ x: 0, y: 80 });
    expect(clampPosition({ x: 500, y: 5 }, extent, { width: 300, height: 20 })).toEqual({ x: 0, y: 5 });
  });

  test("builds rectangles from two corners and converts them to flow units", () => {
    expect(rectFromPoints({ x: 10, y: 50 }, { x: 0, y: 20 })).toEqual({ x: 0, y: 20, width: 10, height: 30 });
    expect(screenRectToFlow({ x: 20, y: 40, width: 100, height: 50 }, { x: 10, y: 20, zoom: 2 })).toEqual({
      x: 5,
      y: 10,
      width: 50,
      height: 25,
    });
  });

  test("tells whether rectangles contain or touch each other", () => {
    const outer = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectsMeet(outer, { x: 10, y: 10, width: 20, height: 20 }, true)).toBe(true);
    expect(rectsMeet(outer, { x: 90, y: 10, width: 20, height: 20 }, true)).toBe(false);
    expect(rectsMeet(outer, { x: 90, y: 10, width: 20, height: 20 }, false)).toBe(true);
    expect(rectsMeet(outer, { x: 200, y: 10, width: 20, height: 20 }, false)).toBe(false);
  });

  test("keeps the viewport inside the extent, centering a smaller extent", () => {
    const pane = { width: 400, height: 300 };
    expect(clampViewport({ x: 100, y: -900, zoom: 1 }, pane, [[0, 0], [1000, 1000]])).toEqual({ x: 0, y: -700, zoom: 1 });
    expect(clampViewport({ x: 0, y: 0, zoom: 1 }, pane, [[0, 0], [100, 100]])).toEqual({ x: 150, y: 100, zoom: 1 });
  });
});

describe("keys", () => {
  test("matches keys, codes, combinations and alternatives without case", () => {
    expect(matchesKeyCode(key("Backspace"), "backspace")).toBe(true);
    expect(matchesKeyCode(key("x", {}, "KeyX"), "keyx")).toBe(true);
    expect(matchesKeyCode(key(" "), "Space")).toBe(true);
    expect(matchesKeyCode(key("s", { metaKey: true }), "Meta+s")).toBe(true);
    expect(matchesKeyCode(key("s"), "Meta+s")).toBe(false);
    expect(matchesKeyCode(key("s", { ctrlKey: true, shiftKey: true }), ["Alt+s", "Ctrl+Shift+s"])).toBe(true);
    expect(matchesKeyCode(key("s", { ctrlKey: true }), "Hyper+s")).toBe(false);
  });

  test("checks modifiers held during a pointer event", () => {
    const event = { shiftKey: true, ctrlKey: false, altKey: false, metaKey: true };
    expect(modifierHeld(event, "Shift")).toBe(true);
    expect(modifierHeld(event, ["Control", "Meta"])).toBe(true);
    expect(modifierHeld(event, "Alt")).toBe(false);
    expect(modifierHeld(event, "a")).toBe(false);
  });

  test("picks Meta on Apple platforms and Control elsewhere", () => {
    expect(defaultMultiSelectionKey("MacIntel")).toBe("Meta");
    expect(defaultMultiSelectionKey("iPhone")).toBe("Meta");
    expect(defaultMultiSelectionKey("Win32")).toBe("Control");
  });

  test("recognizes editable targets", async () => {
    setupDom();
    const input = document.createElement("input");
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    const inside = document.createElement("span");
    editable.append(inside);
    document.body.append(input, editable);
    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(inside)).toBe(true);
    expect(isEditableTarget(document.body)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
    await teardownDom();
  });
});

describe("selection", () => {
  test("drags only the nodes whose ancestors are not dragged too", () => {
    const parents: Record<string, string> = { child: "parent", grandchild: "child", loose: "outside", x: "y", y: "x" };
    const parentOf = (id: string) => parents[id];
    expect(dragRoots(["parent", "grandchild", "loose", "x"], parentOf)).toEqual(["parent", "loose", "x"]);
    expect(dragRoots(["x", "y"], parentOf)).toEqual([]);
    expect(dragRoots(["child", "grandchild"], parentOf)).toEqual(["child"]);
  });

  const nodes: Node[] = [
    { id: "a", position: { x: 0, y: 0 }, data: {}, selected: true },
    { id: "b", position: { x: 0, y: 0 }, data: {} },
  ];
  const edges: Edge[] = [{ id: "e", source: "a", target: "b", selected: true }];

  test("emits select changes only for items that differ", () => {
    expect(selectionChanges(nodes, (node) => node.id === "b")).toEqual([
      { type: "select", id: "a", selected: false },
      { type: "select", id: "b", selected: true },
    ]);
    expect(selectionChanges(nodes, (node) => node.id === "a")).toEqual([]);
  });

  test("lists the selection and keys it by ids", () => {
    expect(selectedElements(nodes, edges)).toEqual({ nodes: nodes.slice(0, 1), edges });
    expect(selectionKey(nodes, edges)).not.toBe(selectionKey(nodes, []));
  });
});

describe("connection targets", () => {
  const handle = (type: "source" | "target", id: string | null, x: number): Handle => ({
    id,
    nodeId: "",
    type,
    position: type === "source" ? "right" : "left",
    x,
    y: 10,
    width: 10,
    height: 10,
  });
  const internal = (id: string, x: number, handles: Handle[], hidden = false): InternalNode => {
    const node: Node = { id, position: { x, y: 0 }, data: {}, hidden };
    return { id, node: () => node, rect: () => ({ x, y: 0, width: 100, height: 30 }), handles: () => handles, z: () => 0 };
  };
  const a = internal("a", 0, [handle("source", "out", 95), handle("target", "in", -5)]);
  const b = internal("b", 200, [handle("target", "in", -5), handle("source", null, 95)]);
  const hidden = internal("h", 200, [handle("target", null, -5)], true);
  const from = { node: a, handle: handle("source", "out", 95) };

  test("finds the center of a handle", () => {
    expect(handleCenter({ x: 10, y: 20, width: 0, height: 0 }, handle("source", null, 5))).toEqual({ x: 20, y: 35 });
  });

  test("snaps to the closest handle of the other type within the radius, never on a hidden node", () => {
    expect(findConnectionTarget({ x: 201, y: 15 }, [a, hidden, b], from, 20, ConnectionMode.Strict)?.handle.id).toBe("in");
    expect(findConnectionTarget({ x: 201, y: 15 }, [a, b], from, 0.5, ConnectionMode.Strict)).toBeNull();
    expect(findConnectionTarget({ x: 300, y: 15 }, [a, b], from, 20, ConnectionMode.Strict)).toBeNull();
  });

  test("allows any other handle in loose mode, but not the one it started on", () => {
    expect(findConnectionTarget({ x: 300, y: 15 }, [a, b], from, 20, ConnectionMode.Loose)?.handle.type).toBe("source");
    expect(findConnectionTarget({ x: 100, y: 15 }, [a], from, 20, ConnectionMode.Loose)).toBeNull();
  });

  test("orients connections from source to target", () => {
    const target = { node: b, handle: handle("target", "in", -5) };
    expect(toConnection(from, target)).toEqual({ source: "a", sourceHandle: "out", target: "b", targetHandle: "in" });
    expect(toConnection(target, from)).toEqual({ source: "a", sourceHandle: "out", target: "b", targetHandle: "in" });
  });
});
