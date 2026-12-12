import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { hitTest } from "../../src/interaction/controller";
import type { Edge } from "../../src/types/edges";
import { PanOnScrollMode, SelectionMode } from "../../src/types/interaction";
import type { Node } from "../../src/types/nodes";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout, stubLayout } from "../layout";
import { box, down, drag, key, mountFlow, move, settle, up, wheel } from "./harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

const positions = (nodes: readonly Node[]) => Object.fromEntries(nodes.map((node) => [node.id, [node.position.x, node.position.y]]));
const selected = (items: readonly { id: string; selected?: boolean | undefined }[]) =>
  items.filter((item) => item.selected === true).map((item) => item.id);

describe("hitTest", () => {
  test("names what a target is inside one flow, and leaves the rest alone", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0), box("b", 0, 200)], defaultEdges: [{ id: "e", source: "a", target: "b" }] });
    expect(hitTest(flow.pane, flow.pane)).toEqual({ kind: "pane" });
    const viewport = flow.pane.querySelector(".sinflow__viewport");
    expect(hitTest(viewport, flow.pane)).toEqual({ kind: "pane" });
    expect(hitTest(flow.node("a"), flow.pane)).toMatchObject({ kind: "node", nodeId: "a" });
    expect(hitTest(flow.handle("a", "source"), flow.pane)).toEqual({
      kind: "handle",
      nodeId: "a",
      handleId: null,
      handleType: "source",
      connectable: true,
    });
    expect(hitTest(flow.anchor("e", "target"), flow.pane)).toEqual({ kind: "reconnect", edgeId: "e", end: "target" });
    expect(hitTest(flow.edge("e").querySelector(".sinflow__edge-path"), flow.pane)).toEqual({ kind: "edge", edgeId: "e" });
    expect(hitTest(flow.pane.querySelector(".plugin"), flow.pane)).toEqual({ kind: "none" });
    expect(hitTest(flow.pane.querySelector(".sinflow__nodes"), flow.pane)).toEqual({ kind: "pane" });
    flow.node("a").classList.add("nopan");
    expect(hitTest(flow.node("a"), flow.pane)).toEqual({ kind: "none" });
    expect(hitTest(document.body, flow.pane)).toEqual({ kind: "none" });
    expect(hitTest(null, flow.pane)).toEqual({ kind: "none" });
    flow.unmount();
  });
});

describe("dragging nodes", () => {
  test("selects the node, moves it with snapping, and reports start, drag and stop", async () => {
    const events: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 300, 0, { selected: true })],
      snapToGrid: true,
      snapGrid: [10, 10],
      onNodeDragStart: (_, node, nodes) => events.push(`start ${node.id} ${nodes.length}`),
      onNodeDrag: (_, node) => events.push(`drag ${node.id}`),
      onNodeDragStop: (_, node) => events.push(`stop ${node.id} ${node.dragging}`),
    });
    drag(flow.node("a"), 10, 10, 23, 47);
    expect(positions(flow.flow.getNodes())).toEqual({ a: [20, 50], b: [300, 0] });
    expect(selected(flow.flow.getNodes())).toEqual(["a"]);
    expect(events).toEqual(["start a 1", "drag a", "drag a", "stop a false"]);
    flow.unmount();
  });

  test("moves both ends of a deleted edge, also after they are connected again", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0), box("b", 300, 0)], defaultEdges: [{ id: "e", source: "a", target: "b" }] });
    const placed = (id: string) => flow.node(id).getAttribute("style")?.match(/translate\([^)]*\)/)?.[0];
    await flow.flow.deleteElements({ edges: [{ id: "e" }] });
    await settle();
    drag(flow.node("a"), 10, 10, 20, 40);
    drag(flow.node("b"), 310, 10, 30, 50);
    await settle();
    expect([placed("a"), placed("b")]).toEqual(["translate(20px,40px)", "translate(330px,50px)"]);
    flow.flow.addEdges([{ id: "again", source: "a", target: "b" }]);
    await settle();
    drag(flow.node("b"), 340, 60, 10, 10);
    await settle();
    expect(placed("b")).toBe("translate(340px,60px)");
    flow.unmount();
  });

  test("moves every selected node together and reports the selection drag", async () => {
    const events: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 300, 0, { selected: true }), box("pinned", 600, 0, { selected: true, draggable: false })],
      onSelectionDragStart: (_, nodes) => events.push(`start ${nodes.length}`),
      onSelectionDrag: () => events.push("drag"),
      onSelectionDragStop: (_, nodes) => events.push(`stop ${nodes.length}`),
    });
    drag(flow.node("a"), 10, 10, 10, 20, {}, 1);
    expect(positions(flow.flow.getNodes())).toEqual({ a: [10, 20], b: [310, 20], pinned: [600, 0] });
    expect(events).toEqual(["start 2", "drag", "stop 2"]);
    flow.unmount();
  });

  test("toggles with the multi-selection key and keeps the node on drag when selectNodesOnDrag is off", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 300, 0)],
      multiSelectionKeyCode: "Meta",
      selectNodesOnDrag: false,
    });
    down(flow.node("b"), 310, 10, { metaKey: true });
    up(310, 10, { metaKey: true });
    expect(selected(flow.flow.getNodes())).toEqual(["a", "b"]);
    down(flow.node("a"), 10, 10, { metaKey: true });
    up(10, 10, { metaKey: true });
    expect(selected(flow.flow.getNodes())).toEqual(["b"]);
    flow.flow.setNodes((nodes) => nodes.map((node) => ({ ...node, selected: false })));
    drag(flow.node("a"), 10, 10, 30, 0);
    expect(selected(flow.flow.getNodes())).toEqual([]);
    expect(flow.flow.getNode("a")?.position).toEqual({ x: 30, y: 0 });
    flow.unmount();
  });

  test("uses the platform's multi-selection key by default, and none with null", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 300, 0)] });
    down(flow.node("b"), 310, 10, { ctrlKey: true, metaKey: true });
    up(310, 10);
    expect(selected(flow.flow.getNodes())).toEqual(["a", "b"]);
    flow.unmount();
    const plain = await mountFlow({ defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 300, 0)], multiSelectionKeyCode: null });
    down(plain.node("b"), 310, 10, { ctrlKey: true, metaKey: true });
    up(310, 10);
    expect(selected(plain.flow.getNodes())).toEqual(["b"]);
    plain.unmount();
  });

  test("clicks instead of dragging below the threshold, for nodes that cannot be dragged too", async () => {
    const clicks: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("fixed", 300, 0, { draggable: false })],
      nodeDragThreshold: 5,
      onNodeClick: (_, node) => clicks.push(node.id),
    });
    drag(flow.node("a"), 10, 10, 2, 2);
    drag(flow.node("fixed"), 310, 10, 40, 0);
    drag(flow.node("fixed"), 310, 10, 1, 0);
    expect(clicks).toEqual(["a", "fixed"]);
    expect(positions(flow.flow.getNodes())).toEqual({ a: [0, 0], fixed: [300, 0] });
    flow.unmount();
  });

  test("respects nodesDraggable, .nodrag, dragHandle and unselectable nodes", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { dragHandle: ".sinflow__handle-target" }), box("b", 300, 0, { selectable: false })],
    });
    drag(flow.node("a"), 10, 10, 30, 0);
    expect(flow.flow.getNode("a")?.position.x).toBe(0);
    drag(flow.handle("a", "target"), 10, 0, 30, 0);
    expect(flow.flow.getNode("a")?.position.x).toBe(0);
    flow.node("b").classList.add("nodrag");
    drag(flow.node("b"), 310, 10, 30, 0);
    flow.node("b").classList.remove("nodrag");
    drag(flow.node("b"), 310, 10, 30, 0);
    expect(flow.flow.getNode("b")).toMatchObject({ position: { x: 330, y: 0 } });
    expect(flow.flow.getNode("b")?.selected).toBeUndefined();
    flow.unmount();
    const locked = await mountFlow({ defaultNodes: [box("a", 0, 0)], nodesDraggable: false, elementsSelectable: false });
    drag(locked.node("a"), 10, 10, 30, 0);
    expect(locked.flow.getNode("a")).toEqual(box("a", 0, 0, { measured: { width: 100, height: 40 } }));
    locked.unmount();
  });

  test("keeps nodes inside nodeExtent, their own extent, or their parent", async () => {
    stubLayout({
      size: (element) => {
        if (element.dataset.id === "parent") return { width: 300, height: 200 };
        if (element.classList.contains("sinflow__node")) return { width: 100, height: 40 };
        return element.classList.contains("sinflow") ? { width: 800, height: 600 } : null;
      },
    });
    const problems: string[] = [];
    const flow = await mountFlow({
      onError: (code) => problems.push(code),
      defaultNodes: [
        box("free", 0, 0),
        box("boxed", 300, 0, { extent: [[250, 0], [450, 100]] }),
        box("parent", 0, 300, { width: 300, height: 200 }),
        box("child", 10, 10, { parentId: "parent", extent: "parent" }),
        box("orphan", 10, 10, { parentId: "ghost", extent: "parent" }),
      ],
      nodeExtent: [[0, 0], [500, 500]],
    });
    drag(flow.node("orphan"), 10, 10, 40, 0);
    expect(problems).toEqual(["node-parent-missing"]);
    expect(flow.flow.getNode("orphan")?.position).toEqual({ x: 50, y: 10 });
    drag(flow.node("free"), 10, 10, -100, -100);
    drag(flow.node("boxed"), 310, 10, 500, 500);
    drag(flow.node("child"), 20, 320, 1000, 1000);
    expect(positions(flow.flow.getNodes())).toMatchObject({ free: [0, 0], boxed: [350, 60], child: [200, 160] });
    flow.unmount();
  });

  test("ignores moves and releases of another pointer, and a second press during a gesture", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0), box("b", 300, 0)] });
    down(flow.node("a"), 10, 10);
    move(500, 500, { pointerId: 2 });
    down(flow.node("b"), 310, 10);
    up(500, 500, { pointerId: 2 });
    move(30, 10);
    up(30, 10);
    expect(positions(flow.flow.getNodes())).toEqual({ a: [20, 0], b: [300, 0] });
    flow.unmount();
  });

  test("ignores non-primary buttons on nodes, edges and handles", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0), box("b", 0, 200)], defaultEdges: [{ id: "e", source: "a", target: "b" }], panOnDrag: false });
    drag(flow.node("a"), 10, 10, 30, 0, { button: 2 });
    drag(flow.edge("e").querySelector(".sinflow__edge-path") ?? flow.pane, 50, 100, 0, 0, { button: 2 });
    drag(flow.handle("a", "source"), 50, 40, 0, 100, { button: 2 });
    drag(flow.anchor("e", "target"), 50, 200, 0, 0, { button: 2 });
    expect(flow.flow.getNode("a")?.position.x).toBe(0);
    expect(selected(flow.flow.getEdges())).toEqual([]);
    expect(flow.flow.getEdges()).toHaveLength(1);
    flow.unmount();
  });
});

describe("edges and the pane", () => {
  const nodes = [box("a", 0, 0), box("b", 0, 200)];
  const edges: Edge[] = [
    { id: "e1", source: "a", target: "b" },
    { id: "e2", source: "b", target: "a", selectable: false },
  ];

  test("selects an edge on press, toggles it with the multi key, and reports clicks", async () => {
    const clicks: string[] = [];
    const flow = await mountFlow({ defaultNodes: nodes, defaultEdges: edges, multiSelectionKeyCode: "Shift", onEdgeClick: (_, edge) => clicks.push(edge.id) });
    const path = (id: string) => flow.edge(id).querySelector(".sinflow__edge-interaction") ?? flow.pane;
    drag(path("e1"), 50, 100, 0, 0);
    expect(selected(flow.flow.getEdges())).toEqual(["e1"]);
    drag(path("e1"), 50, 100, 0, 0);
    drag(path("e1"), 50, 100, 0, 0, { shiftKey: true });
    expect(selected(flow.flow.getEdges())).toEqual([]);
    drag(path("e2"), 50, 100, 0, 0);
    drag(path("e1"), 50, 100, 20, 0);
    expect(selected(flow.flow.getEdges())).toEqual(["e1"]);
    expect(clicks).toEqual(["e1", "e1", "e1", "e2"]);
    flow.unmount();
  });

  test("clears the selection on a pane click, and reports it", async () => {
    let paneClicks = 0;
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { selected: true })],
      defaultEdges: [],
      onPaneClick: () => {
        paneClicks += 1;
      },
    });
    drag(flow.pane, 400, 400, 0, 0);
    expect(selected(flow.flow.getNodes())).toEqual([]);
    expect(paneClicks).toBe(1);
    flow.unmount();
    const fixed = await mountFlow({ defaultNodes: [box("a", 0, 0, { selected: true })], elementsSelectable: false, panOnDrag: false });
    drag(fixed.pane, 400, 400, 0, 0);
    drag(fixed.pane, 400, 400, 0, 0, { button: 1 });
    expect(selected(fixed.flow.getNodes())).toEqual(["a"]);
    fixed.unmount();
  });

  test("pans by dragging the pane, reporting the move, with any button panOnDrag lists", async () => {
    const moves: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      panOnDrag: [1],
      onMoveStart: (_, viewport) => moves.push(`start ${viewport.x}`),
      onMove: (_, viewport) => moves.push(`move ${viewport.x}`),
      onMoveEnd: (_, viewport) => moves.push(`end ${viewport.x}`),
    });
    drag(flow.pane, 400, 400, 50, 20);
    expect(flow.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    drag(flow.pane, 400, 400, 50, 20, { button: 1 });
    expect(flow.flow.getViewport()).toEqual({ x: 50, y: 20, zoom: 1 });
    expect(moves).toEqual(["start 0", "move 25", "move 50", "end 50"]);
    flow.unmount();
  });

  test("pans from anywhere while the pan key is held", async () => {
    const flow = await mountFlow({ defaultNodes: nodes, panOnDrag: false });
    key("keydown", " ");
    drag(flow.node("a"), 10, 10, 40, 0);
    key("keyup", " ");
    expect(flow.flow.getViewport().x).toBe(40);
    expect(flow.flow.getNode("a")?.position.x).toBe(0);
    drag(flow.pane, 400, 400, 40, 0);
    expect(flow.flow.getViewport().x).toBe(40);
    flow.unmount();
    const custom = await mountFlow({ defaultNodes: nodes, panActivationKeyCode: null });
    key("keydown", " ");
    drag(custom.node("a"), 10, 10, 40, 0);
    expect(custom.flow.getNode("a")?.position.x).toBe(40);
    custom.unmount();
  });

  test("draws a selection box with the selection key, selecting nodes fully inside and edges between them", async () => {
    const events: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200), box("far", 500, 500), box("hidden", 10, 10, { hidden: true }), box("locked", 20, 20, { selectable: false })],
      defaultEdges: [{ id: "ab", source: "a", target: "b" }, { id: "b-far", source: "b", target: "far" }],
      onSelectionStart: () => events.push("start"),
      onSelectionEnd: () => events.push("end"),
    });
    down(flow.pane, 300, 300, { shiftKey: true });
    move(-10, -10, { shiftKey: true });
    await settle();
    expect(flow.pane.querySelector(".sinflow__selection")?.getAttribute("style")).toContain("width: 310px");
    up(-10, -10, { shiftKey: true });
    await settle();
    expect(flow.pane.querySelector(".sinflow__selection")).toBeNull();
    expect(selected(flow.flow.getNodes())).toEqual(["a", "b"]);
    expect(selected(flow.flow.getEdges())).toEqual(["ab"]);
    expect(events).toEqual(["start", "end"]);
    drag(flow.pane, 300, 300, 0, 0, { shiftKey: true });
    expect(selected(flow.flow.getNodes())).toEqual([]);
    flow.unmount();
  });

  test("selects on a plain drag with selectionOnDrag, partially in partial mode, and not with a null key", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0), box("b", 0, 200)], selectionOnDrag: true, selectionMode: SelectionMode.Partial });
    drag(flow.pane, 50, 230, 10, 10);
    expect(selected(flow.flow.getNodes())).toEqual(["b"]);
    flow.unmount();
    const off = await mountFlow({ defaultNodes: [box("a", 0, 0)], selectionKeyCode: null });
    drag(off.pane, 300, 300, -300, -300, { shiftKey: true });
    expect(selected(off.flow.getNodes())).toEqual([]);
    expect(off.flow.getViewport().x).toBe(-300);
    off.unmount();
  });
});

describe("wheel, double click, context menu and hover", () => {
  test("zooms around the pointer on wheel and pinch, and reports the move after it settles", async () => {
    const moves: string[] = [];
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0)], maxZoom: 4, onMoveEnd: () => moves.push("end") });
    const first = wheel(flow.pane, { deltaY: -500, clientX: 100, clientY: 100 });
    expect(first.defaultPrevented).toBe(true);
    expect(flow.flow.getZoom()).toBe(2);
    expect(flow.flow.getViewport()).toEqual({ x: -100, y: -100, zoom: 2 });
    wheel(flow.pane, { deltaY: 10, deltaMode: 1, clientX: 100, clientY: 100 });
    wheel(flow.pane, { deltaY: 1, deltaMode: 2, clientX: 100, clientY: 100 });
    wheel(flow.pane, { deltaY: -10, ctrlKey: true, clientX: 0, clientY: 0 });
    expect(flow.flow.getZoom()).toBeCloseTo(2 * 2 ** -0.5 * 2 ** -1 * 2 ** 0.2, 5);
    expect(moves).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(moves).toEqual(["end"]);
    flow.unmount();
  });

  test("pans on scroll in every mode, and leaves the page alone when nothing applies", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0)], panOnScroll: true, panOnScrollSpeed: 1 });
    wheel(flow.pane, { deltaX: 10, deltaY: 20 });
    wheel(flow.pane, { deltaY: 30, shiftKey: true });
    expect(flow.flow.getViewport()).toEqual({ x: -40, y: -20, zoom: 1 });
    flow.unmount();
    const vertical = await mountFlow({ defaultNodes: [box("a", 0, 0)], panOnScroll: true, panOnScrollMode: PanOnScrollMode.Vertical, preventScrolling: false });
    const event = wheel(vertical.pane, { deltaX: 10, deltaY: 20 });
    expect(event.defaultPrevented).toBe(false);
    expect(vertical.flow.getViewport()).toEqual({ x: 0, y: -10, zoom: 1 });
    vertical.unmount();
    const inner = await mountFlow({ defaultNodes: [box("a", 0, 0)] });
    const list = document.createElement("div");
    list.className = "nowheel";
    inner.pane.append(list);
    const scrolled = wheel(list, { deltaY: -500, clientX: 100, clientY: 100 });
    expect(scrolled.defaultPrevented).toBe(false);
    expect(inner.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    inner.unmount();
    const horizontal = await mountFlow({ defaultNodes: [box("a", 0, 0)], panOnScroll: true, panOnScrollMode: PanOnScrollMode.Horizontal });
    wheel(horizontal.pane, { deltaX: 10, deltaY: 20 });
    expect(horizontal.flow.getViewport()).toEqual({ x: -5, y: 0, zoom: 1 });
    horizontal.unmount();
    const still = await mountFlow({ defaultNodes: [box("a", 0, 0)], zoomOnScroll: false, zoomOnPinch: false });
    expect(wheel(still.pane, { deltaY: 20 }).defaultPrevented).toBe(false);
    expect(wheel(still.pane, { deltaY: 20, ctrlKey: true }).defaultPrevented).toBe(false);
    expect(still.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    still.unmount();
  });

  test("zooms in on a pane double click, out with Shift, and reports node and edge double clicks", async () => {
    const seen: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
      maxZoom: 4,
      onNodeDoubleClick: (_, node) => seen.push(`node ${node.id}`),
      onEdgeDoubleClick: (_, edge) => seen.push(`edge ${edge.id}`),
    });
    flow.pane.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: 0, clientY: 0 }));
    expect(flow.flow.getZoom()).toBe(2);
    flow.pane.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: 0, clientY: 0, shiftKey: true }));
    expect(flow.flow.getZoom()).toBe(1);
    flow.node("a").dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    flow.edge("e").querySelector(".sinflow__edge-path")?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    flow.pane.querySelector(".plugin")?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(seen).toEqual(["node a", "edge e"]);
    expect(flow.flow.getZoom()).toBe(1);
    flow.unmount();
    const off = await mountFlow({ defaultNodes: [box("a", 0, 0)], zoomOnDoubleClick: false });
    off.pane.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect(off.flow.getZoom()).toBe(1);
    off.unmount();
  });

  test("routes context menus to the node, the edge or the pane", async () => {
    const seen: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
      onNodeContextMenu: (_, node) => seen.push(`node ${node.id}`),
      onEdgeContextMenu: (_, edge) => seen.push(`edge ${edge.id}`),
      onPaneContextMenu: () => seen.push("pane"),
    });
    flow.node("a").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    flow.edge("e").querySelector(".sinflow__edge-path")?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    flow.pane.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    flow.pane.querySelector(".plugin")?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    expect(seen).toEqual(["node a", "edge e", "pane"]);
    flow.unmount();
  });

  test("reports entering and leaving nodes and edges", async () => {
    const seen: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
      onNodeMouseEnter: (_, node) => seen.push(`enter ${node.id}`),
      onNodeMouseLeave: (_, node) => seen.push(`leave ${node.id}`),
      onEdgeMouseEnter: (_, edge) => seen.push(`enter ${edge.id}`),
      onEdgeMouseLeave: (_, edge) => seen.push(`leave ${edge.id}`),
    });
    const over = (target: Element | null) => target?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
    over(flow.node("a"));
    over(flow.handle("a", "source"));
    over(flow.node("b"));
    over(flow.edge("e").querySelector(".sinflow__edge-path"));
    over(flow.pane);
    over(flow.edge("e").querySelector(".sinflow__edge-path"));
    flow.pane.dispatchEvent(new PointerEvent("pointerleave"));
    expect(seen).toEqual(["enter a", "leave a", "enter b", "leave b", "enter e", "leave e", "enter e", "leave e"]);
    flow.unmount();
  });
});

describe("keyboard", () => {
  test("deletes the selection with Backspace or Delete, not while typing, not with a null key", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
    });
    const input = document.createElement("input");
    document.body.append(input);
    key("keydown", "Delete", input);
    await settle();
    expect(flow.flow.getNodes()).toHaveLength(2);
    key("keydown", "Delete");
    await settle();
    expect(flow.flow.getNodes().map((node) => node.id)).toEqual(["b"]);
    expect(flow.flow.getEdges()).toEqual([]);
    key("keydown", "Backspace");
    await settle();
    expect(flow.flow.getNodes()).toHaveLength(1);
    flow.unmount();
    const custom = await mountFlow({ defaultNodes: [box("a", 0, 0, { selected: true })], deleteKeyCode: null });
    key("keydown", "Delete");
    await settle();
    expect(custom.flow.getNodes()).toHaveLength(1);
    custom.unmount();
  });

  test("stops listening when the flow unmounts, mid-gesture included", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0, { selected: true })] });
    down(flow.node("a"), 10, 10);
    flow.unmount();
    move(50, 50);
    up(50, 50);
    key("keydown", "Delete");
    await settle();
    expect(flow.flow.getNodes()).toHaveLength(1);
    expect(flow.flow.getNode("a")?.position.x).toBe(0);
  });
});

describe("gesture cursor", () => {
  test("marks the pane with the running gesture and clears it on release", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0)] });
    down(flow.node("a"), 10, 10);
    expect(flow.pane.getAttribute("data-gesture")).toBe("dragging");
    up(10, 10);
    expect(flow.pane.hasAttribute("data-gesture")).toBe(false);
    down(flow.pane, 400, 400);
    expect(flow.pane.getAttribute("data-gesture")).toBe("panning");
    up(400, 400);
    down(flow.pane, 400, 400, { shiftKey: true });
    expect(flow.pane.getAttribute("data-gesture")).toBe("selecting");
    up(400, 400);
    expect(flow.pane.hasAttribute("data-gesture")).toBe(false);
    flow.unmount();
  });
});

describe("edge cases", () => {
  test("moves a child dragged with its parent only through the parent", async () => {
    const flow = await mountFlow({ defaultNodes: [{ ...box("p", 0, 0), selected: true }, { ...box("c", 10, 10), parentId: "p", selected: true }] });
    drag(flow.node("p"), 10, 10, 50, 0);
    expect(positions(flow.flow.getNodes())).toEqual({ p: [50, 0], c: [10, 10] });
    flow.unmount();
  });

  test("releases the pan key when the window loses focus", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0)] });
    key("keydown", " ");
    window.dispatchEvent(new Event("blur"));
    drag(flow.node("a"), 10, 10, 50, 0);
    expect(positions(flow.flow.getNodes())).toEqual({ a: [50, 0] });
    expect(flow.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    flow.unmount();
  });

  test("leaves hidden and unselectable edges out of the selection box", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [
        { id: "shown", source: "a", target: "b" },
        { id: "hidden", source: "a", target: "b", hidden: true },
        { id: "fixed", source: "a", target: "b", selectable: false },
      ],
    });
    drag(flow.pane, 500, 500, -500, -500, { shiftKey: true });
    expect(flow.flow.getEdges().map((edge) => [edge.id, edge.selected === true])).toEqual([["shown", true], ["hidden", false], ["fixed", false]]);
    flow.unmount();
  });
});

describe("menus and repeated deletes", () => {
  test("keeps the context menu closed when the right button pans", async () => {
    let menus = 0;
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0)], panOnDrag: [2], onPaneContextMenu: () => menus++ });
    drag(flow.pane, 400, 400, 50, 0, { button: 2 });
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 450, clientY: 400 });
    flow.pane.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(menus).toBe(0);
    expect(flow.flow.getViewport()).toEqual({ x: 50, y: 0, zoom: 1 });
    flow.unmount();
  });

  test("asks once while a delete is pending, and ignores key repeat", async () => {
    let asks = 0;
    let deletes = 0;
    const flow = await mountFlow({
      defaultNodes: [{ ...box("a", 0, 0), selected: true }, box("b", 300, 0)],
      onBeforeDelete: async () => {
        asks++;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return true;
      },
      onDelete: () => {
        deletes++;
      },
    });
    key("keydown", "Delete");
    key("keydown", "Delete");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", repeat: true, bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect([asks, deletes]).toEqual([1, 1]);
    expect(flow.flow.getNodes().map((node) => node.id)).toEqual(["b"]);
    flow.flow.updateNode("b", { selected: true });
    key("keydown", "Delete");
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect([asks, deletes]).toEqual([2, 2]);
    flow.unmount();
  });
});
