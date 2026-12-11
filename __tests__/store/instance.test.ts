import { describe, expect, test } from "bun:test";
import { effect, flushSync } from "sinwan/reactivity";
import { createFlowStore, type FlowStoreOptions } from "../../src/store/flow-store";
import { createSinFlowInstance } from "../../src/store/instance";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";

type TaskNode = Node<{ title: string; done: boolean }, "task">;
type LinkEdge = Edge<{ weight: number; label: string }, "link">;

const task = (id: string, x = 0, extra: Partial<TaskNode> = {}): TaskNode => ({
  id,
  type: "task",
  position: { x, y: 0 },
  data: { title: id, done: false },
  width: 100,
  height: 50,
  ...extra,
});
const link = (id: string, source: string, target: string, extra: Partial<LinkEdge> = {}): LinkEdge => ({
  id,
  source,
  target,
  ...extra,
});

function setup(options: FlowStoreOptions<TaskNode, LinkEdge> = {}) {
  const store = createFlowStore<TaskNode, LinkEdge>({
    defaultNodes: [task("a"), task("b", 200)],
    defaultEdges: [link("ab", "a", "b", { data: { weight: 1, label: "x" } })],
    ...options,
  });
  return { store, flow: createSinFlowInstance(store) };
}

describe("elements", () => {
  test("reads nodes, edges and internal nodes as snapshots", () => {
    const { flow } = setup();
    expect(flow.getNodes().map((n) => n.id)).toEqual(["a", "b"]);
    expect(flow.getNode("b")?.position.x).toBe(200);
    expect(flow.getNode("x")).toBeUndefined();
    expect(flow.getInternalNode("a")?.id).toBe("a");
    expect(flow.getEdges().map((e) => e.id)).toEqual(["ab"]);
    expect(flow.getEdge("ab")?.data?.weight).toBe(1);
    expect(flow.getEdge("x")).toBeUndefined();
  });

  test("reads do not subscribe the running effect", () => {
    const { flow } = setup();
    let runs = 0;
    const stop = effect(() => {
      flow.getNode("a");
      flow.getInternalNode("a");
      flow.getViewport();
      flow.getNodesBounds(["a"]);
      runs += 1;
    });
    flow.updateNode("a", { position: { x: 5, y: 5 } });
    flow.setViewport({ x: 1, y: 1, zoom: 1 });
    flushSync();
    expect(runs).toBe(1);
    stop();
  });

  test("sets and adds nodes and edges", () => {
    const { flow } = setup({ defaultEdgeOptions: { animated: true } });
    flow.addNodes(task("c"));
    flow.addNodes([task("d"), task("e")]);
    flow.setNodes((nodes) => nodes.filter((n) => n.id !== "e"));
    expect(flow.getNodes().map((n) => n.id)).toEqual(["a", "b", "c", "d"]);
    flow.addEdges(link("bc", "b", "c"));
    flow.addEdges([link("cd", "c", "d", { animated: false })]);
    expect(flow.getEdges().map((e) => [e.id, e.animated])).toEqual([
      ["ab", undefined],
      ["bc", true],
      ["cd", false],
    ]);
    flow.setEdges([]);
    expect(flow.getEdges()).toEqual([]);
  });

  test("updates a node or its data by patch or function, keeping its id", () => {
    const { flow } = setup();
    flow.updateNode("a", { position: { x: 7, y: 7 } });
    flow.updateNode("a", (node) => ({ hidden: !node.hidden }));
    flow.updateNode("a", { id: "renamed" });
    flow.updateNodeData("b", { done: true });
    flow.updateNodeData("b", (node) => ({ title: `${node.data.title}!` }));
    flow.updateNode("missing", { hidden: true });
    flow.updateNodeData("missing", { done: true });
    expect(flow.getNode("a")).toEqual({ ...task("a"), position: { x: 7, y: 7 }, hidden: true });
    expect(flow.getNode("b")?.data).toEqual({ title: "b!", done: true });
  });

  test("updates an edge or its data, merging into missing data", () => {
    const { flow } = setup();
    flow.addEdges(link("bare", "b", "a"));
    flow.updateEdge("ab", { animated: true });
    flow.updateEdge("ab", (edge) => ({ label: edge.id, id: "x" }));
    flow.updateEdgeData("ab", { weight: 5 });
    flow.updateEdgeData("bare", (edge) => ({ weight: 2, label: edge.id }));
    flow.updateEdge("missing", { animated: true });
    flow.updateEdgeData("missing", { weight: 1 });
    expect(flow.getEdge("ab")).toEqual(link("ab", "a", "b", { animated: true, label: "ab", data: { weight: 5, label: "x" } }));
    expect(flow.getEdge("bare")?.data).toEqual({ weight: 2, label: "bare" });
  });

  test("deletes nodes with their children and touching edges, respecting deletable", async () => {
    const { flow } = setup({
      defaultNodes: [
        task("group"),
        task("child", 10, { parentId: "group" }),
        task("grandchild", 10, { parentId: "child", deletable: false }),
        task("kept", 300, { deletable: false }),
        task("other", 400),
      ],
      defaultEdges: [
        link("e1", "other", "child"),
        link("e2", "other", "kept", { deletable: false }),
        link("e3", "kept", "other"),
      ],
    });
    const result = await flow.deleteElements({ nodes: [{ id: "group" }, { id: "kept" }], edges: [{ id: "e2" }, { id: "e3" }] });
    expect(result.deletedNodes.map((n) => n.id)).toEqual(["group", "child", "grandchild"]);
    expect(result.deletedEdges.map((e) => e.id)).toEqual(["e1", "e3"]);
    expect(flow.getNodes().map((n) => n.id)).toEqual(["kept", "other"]);
    expect(flow.getEdges().map((e) => e.id)).toEqual(["e2"]);
    expect(await flow.deleteElements({})).toEqual({ deletedNodes: [], deletedEdges: [] });
  });

  test("reports writes to the handlers of a controlled flow", () => {
    const reported: string[] = [];
    const { flow } = setup({
      controlledNodes: true,
      onNodesChange: (changes) => reported.push(...changes.map((change) => change.type)),
    });
    flow.updateNodeData("a", { done: true });
    flow.addNodes(task("c"));
    expect(reported).toEqual(["replace", "add"]);
    expect(flow.getNode("a")?.data.done).toBe(false);
  });

  test("copies nodes, edges and viewport into a plain object", () => {
    const { flow } = setup();
    const saved = flow.toObject();
    expect(saved).toEqual({ nodes: flow.getNodes(), edges: flow.getEdges(), viewport: { x: 0, y: 0, zoom: 1 } });
    expect(saved.nodes[0]).not.toBe(flow.getNodes()[0]);
    expect(JSON.parse(JSON.stringify(saved))).toEqual(saved);
  });

  test("measures the bounds of nodes by id or object, skipping missing ones", () => {
    const { flow } = setup();
    expect(flow.getNodesBounds(["a", { id: "b" }, "missing"])).toEqual({ x: 0, y: 0, width: 300, height: 50 });
    expect(flow.getNodesBounds([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

describe("viewport", () => {
  test("is not initialized until the pane has a size", () => {
    const { store, flow } = setup();
    expect(flow.viewportInitialized()).toBe(false);
    store.setPaneSize({ width: 800, height: 0 });
    expect(flow.viewportInitialized()).toBe(false);
    store.setPaneSize({ width: 800, height: 600 });
    expect(flow.viewportInitialized()).toBe(true);
  });

  test("sets, reads and zooms around the pane center within the limits", async () => {
    const { store, flow } = setup({ maxZoom: 2 });
    store.setPaneSize({ width: 800, height: 600 });
    expect(await flow.setViewport({ x: 0, y: 0, zoom: 1 })).toBe(true);
    await flow.zoomIn();
    expect(flow.getViewport()).toEqual({ x: -80, y: -60, zoom: 1.2 });
    await flow.zoomOut();
    expect(flow.getZoom()).toBeCloseTo(1);
    await flow.zoomTo(5);
    expect(flow.getZoom()).toBe(2);
  });

  test("centers a flow point, at the current zoom or a given one", async () => {
    const { store, flow } = setup();
    store.setPaneSize({ width: 800, height: 600 });
    await flow.setCenter(100, 50);
    expect(flow.getViewport()).toEqual({ x: 300, y: 250, zoom: 1 });
    await flow.setCenter(100, 50, { zoom: 2 });
    expect(flow.getViewport()).toEqual({ x: 200, y: 200, zoom: 2 });
  });

  test("fits all visible nodes, chosen nodes, or a rectangle", async () => {
    const { store, flow } = setup({ minZoom: 0.1, maxZoom: 4 });
    expect(await flow.fitView()).toBe(false);
    store.setPaneSize({ width: 660, height: 330 });
    flow.addNodes(task("far", 5000, { hidden: true }));
    expect(await flow.fitView({ padding: 0.1 })).toBe(true);
    expect(flow.getZoom()).toBeCloseTo(2);
    await flow.fitView({ includeHiddenNodes: true });
    expect(flow.getZoom()).toBeCloseTo(660 / (5100 * 1.1));
    await flow.fitView({ nodes: [{ id: "a" }, { id: "missing" }], maxZoom: 1.5 });
    expect(flow.getZoom()).toBe(1.5);
    expect(await flow.fitView({ nodes: [{ id: "missing" }] })).toBe(false);
    expect(await flow.fitBounds({ x: 0, y: 0, width: 600, height: 300 }, { padding: 0 })).toBe(true);
    expect(flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1.1 });
    await flow.fitBounds({ x: 0, y: 0, width: 600, height: 300 });
    expect(flow.getZoom()).toBe(1);
  });
});
