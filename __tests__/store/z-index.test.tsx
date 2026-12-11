import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { flushSync, signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { SinFlow } from "../../src/components/sin-flow";
import { edgeZIndex, nodeZIndex, SELECTED_Z, type ZIndexSettings } from "../../src/store/z-index";
import type { ZIndexMode } from "../../src/types/display";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";
import { flush, setupDom, teardownDom } from "../helpers";
import { resetObservers, standardLayout } from "../layout";

const node = (id: string, extra: Partial<Node> = {}): Node => ({ id, position: { x: 0, y: 0 }, data: {}, ...extra });
const lookupOf = (nodes: Node[]) => ({ get: (id: string) => nodes.find((item) => item.id === id) });
const settings = (mode: ZIndexMode, elevateNodesOnSelect = true, elevateEdgesOnSelect = false): ZIndexSettings => ({ mode, elevateNodesOnSelect, elevateEdgesOnSelect });

describe("nodeZIndex", () => {
  test("manual uses zIndex only, basic lifts the selection unless elevation is off", () => {
    const lone = node("a", { zIndex: 3, selected: true });
    const lookup = lookupOf([lone]);
    expect(nodeZIndex(node("b"), lookup, settings("basic"))).toBe(0);
    expect(nodeZIndex(lone, lookup, settings("manual"))).toBe(3);
    expect(nodeZIndex(lone, lookup, settings("basic"))).toBe(3 + SELECTED_Z);
    expect(nodeZIndex(lone, lookup, settings("basic", false))).toBe(3);
  });

  test("auto stacks children above their parents, selected ancestors included", () => {
    const group = node("g", { zIndex: 2 });
    const child = node("c", { parentId: "g" });
    const grandchild = node("gc", { parentId: "c", zIndex: 10 });
    const lookup = lookupOf([group, child, grandchild]);
    expect(nodeZIndex(child, lookup, settings("auto"))).toBe(3);
    expect(nodeZIndex(grandchild, lookup, settings("auto"))).toBe(10);
    expect(nodeZIndex(child, lookup, settings("basic"))).toBe(0);
    const selectedGroup = node("g", { selected: true });
    expect(nodeZIndex(child, lookupOf([selectedGroup, child]), settings("auto"))).toBe(SELECTED_Z + 1);
  });

  test("auto ends the chain at a missing parent or a cycle", () => {
    const orphan = node("o", { parentId: "gone", zIndex: 4 });
    expect(nodeZIndex(orphan, lookupOf([orphan]), settings("auto"))).toBe(4);
    const a = node("a", { parentId: "b" });
    const b = node("b", { parentId: "a", zIndex: 5 });
    const lookup = lookupOf([a, b]);
    expect(nodeZIndex(a, lookup, settings("auto"))).toBe(6);
    expect(nodeZIndex(node("top"), lookup, settings("auto"))).toBe(0);
  });
});

describe("edgeZIndex", () => {
  const edge = (extra: Partial<Edge> = {}): Edge => ({ id: "e", source: "a", target: "b", ...extra });

  test("uses zIndex, lifts a selected edge only when elevateEdgesOnSelect, never in manual", () => {
    expect(edgeZIndex(edge(), undefined, undefined, settings("basic"))).toBe(0);
    expect(edgeZIndex(edge({ zIndex: 2, selected: true }), undefined, undefined, settings("basic"))).toBe(2);
    expect(edgeZIndex(edge({ zIndex: 2, selected: true }), undefined, undefined, settings("basic", true, true))).toBe(2 + SELECTED_Z);
    expect(edgeZIndex(edge({ zIndex: 2, selected: true }), undefined, undefined, settings("manual", true, true))).toBe(2);
  });

  test("auto raises an edge to the z of its ends inside sub flows", () => {
    const inside = { z: 3, inSubFlow: true };
    const outside = { z: 9, inSubFlow: false };
    expect(edgeZIndex(edge(), inside, outside, settings("auto"))).toBe(3);
    expect(edgeZIndex(edge({ zIndex: 7 }), inside, undefined, settings("auto"))).toBe(7);
    expect(edgeZIndex(edge(), outside, outside, settings("auto"))).toBe(0);
    expect(edgeZIndex(edge(), inside, outside, settings("basic"))).toBe(0);
  });
});

describe("SinFlow zIndexMode", () => {
  beforeEach(() => {
    setupDom();
    standardLayout();
    resetObservers();
  });
  afterEach(async () => {
    await teardownDom();
  });

  const zOf = (element: Element | null) => /z-index:\s*(-?\d+)/.exec(element?.getAttribute("style") ?? "")?.[1];

  test("draws nodes and edge layers with their z, live with the mode, without remounting rows", async () => {
    const mode = signal<ZIndexMode>("auto");
    const elevate = signal(true);
    const nodes: Node[] = [
      node("g", { type: "group", width: 300, height: 200 }),
      node("a", { parentId: "g", handles: [{ id: null, type: "source", position: "right", x: 40, y: 10, width: 2, height: 2 }] }),
      node("b", { parentId: "g", position: { x: 100, y: 0 }, handles: [{ id: null, type: "target", position: "left", x: 0, y: 10, width: 2, height: 2 }] }),
    ];
    const root = document.createElement("div");
    document.body.append(root);
    const app = mount(
      cc(() => (
        <SinFlow
          zIndexMode={mode.value}
          elevateNodesOnSelect={elevate.value}
          defaultNodes={nodes}
          defaultEdges={[{ id: "ab", type: "straight", source: "a", target: "b" }]}
        />
      )),
      root,
    );
    flushSync();
    await flush();
    flushSync();
    const element = (id: string) => root.querySelector(`.sinflow__node[data-id="${id}"]`);
    const layer = () => root.querySelector(".sinflow__edge-layer");
    const childA = element("a");
    expect([zOf(element("g")), zOf(childA), zOf(layer())]).toEqual(["0", "1", "1"]);
    expect(root.querySelectorAll(".sinflow__edges").length).toBe(2);
    expect(layer()?.querySelector('.sinflow__edge[data-id="ab"]')).not.toBeNull();

    mode.value = "basic";
    flushSync();
    await flush();
    expect([zOf(element("g")), zOf(element("a")), zOf(layer())]).toEqual(["0", "0", "0"]);
    expect(element("a")).toBe(childA);

    elevate.value = false;
    mode.value = "manual";
    flushSync();
    await flush();
    expect(zOf(element("a"))).toBe("0");
    app.unmount();
  });
});
