import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { isEdgeVisible, isNodeVisible, visibleFlowRect } from "../../src/store/visibility";
import type { Node } from "../../src/types/nodes";
import { setupDom, teardownDom } from "../helpers";
import { box, mountFlow, settle } from "../interaction/harness";
import { standardLayout } from "../layout";

const view = { x: 0, y: 0, width: 800, height: 600 };
const measured = (extra: Partial<Node> = {}): Node => ({ id: "n", position: { x: 0, y: 0 }, data: {}, measured: { width: 100, height: 40 }, ...extra });

describe("visibility rules", () => {
  test("visibleFlowRect is the pane in flow coordinates, null before the pane is measured", () => {
    expect(visibleFlowRect({ x: -100, y: 50, zoom: 2 }, { width: 800, height: 600 })).toEqual({ x: 50, y: -25, width: 400, height: 300 });
    expect(visibleFlowRect({ x: 0, y: 0, zoom: 1 }, { width: 0, height: 600 })).toBeNull();
    expect(visibleFlowRect({ x: 0, y: 0, zoom: 1 }, { width: 800, height: 0 })).toBeNull();
  });

  test("a node is drawn in view, unmeasured, dragging, or when there is no view", () => {
    const far = { x: 2000, y: 0, width: 100, height: 40 };
    expect(isNodeVisible(measured(), { x: 10, y: 10, width: 100, height: 40 }, view)).toBe(true);
    expect(isNodeVisible(measured(), far, view)).toBe(false);
    expect(isNodeVisible(measured(), far, null)).toBe(true);
    expect(isNodeVisible(measured({ dragging: true }), far, view)).toBe(true);
    expect(isNodeVisible(measured({ measured: undefined }), far, view)).toBe(true);
    expect(isNodeVisible(measured({ measured: { width: 100 } }), far, view)).toBe(true);
  });

  test("an edge is drawn when the box around its ends meets the view", () => {
    const left = { x: -500, y: 100, width: 100, height: 40 };
    const right = { x: 1500, y: 100, width: 100, height: 40 };
    const below = { x: -500, y: 900, width: 100, height: 40 };
    expect(isEdgeVisible(left, right, view)).toBe(true);
    expect(isEdgeVisible(left, below, view)).toBe(false);
    expect(isEdgeVisible(left, below, null)).toBe(true);
  });
});

describe("onlyRenderVisibleElements", () => {
  beforeEach(() => {
    setupDom();
    standardLayout();
  });
  afterEach(async () => {
    await teardownDom();
  });

  test("draws only the nodes and edges in view, following the viewport", async () => {
    const flow = await mountFlow({
      onlyRenderVisibleElements: true,
      defaultNodes: [box("a", 0, 0), box("far", 2000, 0), box("farther", 2000, 1000)],
      defaultEdges: [
        { id: "a-far", source: "a", target: "far" },
        { id: "far-farther", source: "far", target: "farther" },
        { id: "a-ghost", source: "a", target: "ghost" },
      ],
    });
    const drawnNodes = () => [...flow.pane.querySelectorAll(".sinflow__node")].map((element) => element.getAttribute("data-id"));
    const drawnEdges = () => [...flow.pane.querySelectorAll(".sinflow__edge-layer .sinflow__edge")].map((element) => element.getAttribute("data-id"));
    await settle();
    expect(drawnNodes()).toEqual(["a"]);
    expect(drawnEdges()).toEqual(["a-far"]);
    expect(flow.pane.querySelectorAll(".sinflow__edge-layer").length).toBe(1);
    await flow.flow.setViewport({ x: -1900, y: -900, zoom: 1 });
    await settle();
    expect(drawnNodes()).toEqual(["farther"]);
    expect(drawnEdges()).toEqual(["far-farther"]);
    flow.flow.addNodes([box("new", 5000, 5000)]);
    await settle();
    expect(drawnNodes()).toEqual(["farther"]);
    expect(flow.flow.getNode("new")?.measured).toEqual({ width: 100, height: 40 });
    flow.unmount();
  });
});
