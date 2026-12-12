import { describe, expect, test } from "bun:test";
import { effect, flushSync, setActiveEffectScope, type EffectScope } from "sinwan/reactivity";
import { createFlowStore, type FlowStoreOptions } from "../../src/store/flow-store";
import type { EdgeChange, NodeChange } from "../../src/types/changes";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";

const node = (id: string, x = 0, extra: Partial<Node> = {}): Node => ({
  id,
  position: { x, y: 0 },
  data: {},
  width: 100,
  height: 40,
  ...extra,
});
const edge = (id: string, source = "a", target = "b"): Edge => ({ id, source, target });

function inScope<T>(create: () => T): { value: T; dispose: () => void } {
  const scope: EffectScope = { effects: [] };
  const previous = setActiveEffectScope(scope);
  try {
    return { value: create(), dispose: () => scope.effects.splice(0).forEach((cleanup) => cleanup()) };
  } finally {
    setActiveEffectScope(previous);
  }
}

function recorder() {
  const nodeChanges: NodeChange[][] = [];
  const edgeChanges: EdgeChange[][] = [];
  const options: FlowStoreOptions = {
    onNodesChange: (changes) => nodeChanges.push(changes),
    onEdgesChange: (changes) => edgeChanges.push(changes),
  };
  return { nodeChanges, edgeChanges, options };
}

describe("createFlowStore", () => {
  test("starts empty with React Flow's zoom defaults", () => {
    const store = createFlowStore();
    expect(store.nodes()).toEqual([]);
    expect(store.edges()).toEqual([]);
    expect(store.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect([store.minZoom(), store.maxZoom()]).toEqual([0.5, 2]);
    expect(store.nodeOrigin()).toEqual([0, 0]);
    expect(store.paneSize()).toEqual({ width: 0, height: 0 });
  });

  test("uncontrolled: applies changes, then reports them", () => {
    const { nodeChanges, edgeChanges, options } = recorder();
    const store = createFlowStore({ ...options, defaultNodes: [node("a")], defaultEdges: [edge("e")] });
    store.triggerNodeChanges([{ type: "position", id: "a", position: { x: 9, y: 9 } }]);
    store.triggerEdgeChanges([{ type: "select", id: "e", selected: true }]);
    expect(store.peekNodes()[0]?.position).toEqual({ x: 9, y: 9 });
    expect(store.peekEdges()[0]?.selected).toBe(true);
    expect(nodeChanges).toHaveLength(1);
    expect(edgeChanges).toHaveLength(1);
  });

  test("controlled: only reports changes until the app syncs them back", () => {
    const { nodeChanges, edgeChanges, options } = recorder();
    const store = createFlowStore({
      ...options,
      controlledNodes: true,
      controlledEdges: true,
      defaultNodes: [node("a")],
      defaultEdges: [edge("e")],
    });
    store.triggerNodeChanges([{ type: "remove", id: "a" }]);
    store.triggerEdgeChanges([{ type: "remove", id: "e" }]);
    expect(store.peekNodes()).toHaveLength(1);
    expect(store.peekEdges()).toHaveLength(1);
    expect([nodeChanges.length, edgeChanges.length]).toEqual([1, 1]);
    store.syncNodes([]);
    store.syncEdges([]);
    expect([store.peekNodes().length, store.peekEdges().length]).toEqual([0, 0]);
  });

  test("ignores an empty change list and works without handlers", () => {
    const { nodeChanges, options } = recorder();
    const store = createFlowStore({ ...options, defaultNodes: [node("a")] });
    store.triggerNodeChanges([]);
    store.triggerEdgeChanges([]);
    expect(nodeChanges).toEqual([]);
    const bare = createFlowStore({ defaultNodes: [node("a")], defaultEdges: [edge("e")] });
    bare.triggerNodeChanges([{ type: "remove", id: "a" }]);
    bare.triggerEdgeChanges([{ type: "remove", id: "e" }]);
    expect([bare.peekNodes().length, bare.peekEdges().length]).toEqual([0, 0]);
  });

  test("setNodes and setEdges replace directly when uncontrolled, without reporting", () => {
    const { nodeChanges, edgeChanges, options } = recorder();
    const store = createFlowStore({ ...options, defaultNodes: [node("a")] });
    store.setNodes((current) => [...current, node("b")]);
    store.setEdges([edge("e")]);
    expect(store.peekNodes().map((n) => n.id)).toEqual(["a", "b"]);
    expect(store.peekEdges().map((e) => e.id)).toEqual(["e"]);
    expect([nodeChanges.length, edgeChanges.length]).toEqual([0, 0]);
  });

  test("setNodes and setEdges become changes when controlled", () => {
    const { nodeChanges, edgeChanges, options } = recorder();
    const store = createFlowStore({ ...options, controlledNodes: true, controlledEdges: true, defaultNodes: [node("a")] });
    store.setNodes([node("b")]);
    store.setEdges((current) => [...current, edge("e")]);
    expect(nodeChanges).toEqual([[{ type: "remove", id: "a" }, { type: "add", item: node("b"), index: 0 }]]);
    expect(edgeChanges).toEqual([[{ type: "add", item: edge("e"), index: 0 }]]);
    expect(store.peekNodes().map((n) => n.id)).toEqual(["a"]);
  });

  test("reads options when used, so live props are followed", () => {
    const { nodeChanges, options } = recorder();
    const live: FlowStoreOptions = { ...options, defaultNodes: [node("a")], minZoom: 0.5 };
    const store = createFlowStore(live);
    live.controlledNodes = true;
    store.triggerNodeChanges([{ type: "remove", id: "a" }]);
    expect(store.peekNodes()).toHaveLength(1);
    expect(nodeChanges).toHaveLength(1);
    live.minZoom = 0.8;
    store.setViewport({ x: 0, y: 0, zoom: 0.1 });
    expect(store.viewport().zoom).toBe(0.8);
  });

  test("keeps internal nodes stable and moves only the changed node", () => {
    const store = createFlowStore({ defaultNodes: [node("a"), node("b")] });
    const [internalA, internalB] = store.internalNodes();
    let runsA = 0;
    let runsB = 0;
    const stopA = effect(() => {
      internalA?.node();
      runsA += 1;
    });
    const stopB = effect(() => {
      internalB?.node();
      runsB += 1;
    });
    store.triggerNodeChanges([{ type: "position", id: "b", position: { x: 50, y: 0 } }]);
    flushSync();
    expect(store.internalNodes()[0]).toBe(internalA);
    expect(store.internalNode("b")).toBe(internalB);
    expect([runsA, runsB]).toEqual([1, 2]);
    expect(store.internalNode("missing")).toBeUndefined();
    stopA();
    stopB();
  });

  test("gives each internal node its box, with parents and origin, following the parent", () => {
    const store = createFlowStore({
      nodeOrigin: [0.5, 0.5],
      defaultNodes: [node("parent", 100), node("child", 10, { parentId: "parent", origin: [0, 0] })],
    });
    const child = store.internalNode("child");
    expect(child?.rect()).toEqual({ x: 60, y: -20, width: 100, height: 40 });
    const seen: number[] = [];
    const stop = effect(() => {
      seen.push(child?.rect().x ?? Number.NaN);
    });
    store.triggerNodeChanges([{ type: "position", id: "parent", position: { x: 200, y: 0 } }]);
    flushSync();
    expect(seen).toEqual([60, 160]);
    stop();
  });

  test("keeps a node's box following it after the scope that first read it is disposed", () => {
    const store = createFlowStore({ defaultNodes: [node("a"), node("b")] });
    const firstReader = inScope(() => store.internalNode("b")?.rect().x);
    expect(firstReader.value).toBe(0);
    firstReader.dispose();
    store.triggerNodeChanges([{ type: "position", id: "b", position: { x: 50, y: 0 } }]);
    expect(store.internalNode("b")?.rect().x).toBe(50);
  });

  test("releases a removed node's box, and gives a node added again a new one", () => {
    const store = createFlowStore({ defaultNodes: [node("parent", 100), node("child", 10, { parentId: "parent" })] });
    const child = store.internalNode("child");
    expect(child?.rect().x).toBe(110);
    store.triggerNodeChanges([{ type: "remove", id: "child" }]);
    store.triggerNodeChanges([{ type: "position", id: "parent", position: { x: 300, y: 0 } }]);
    expect(child?.rect().x).toBe(110);
    store.triggerNodeChanges([{ type: "add", item: node("child", 10, { parentId: "parent" }) }]);
    const added = store.internalNode("child");
    expect(added).not.toBe(child);
    expect(added?.rect().x).toBe(310);
  });

  test("releases every node's box when the scope that created the store is disposed", () => {
    const flow = inScope(() => createFlowStore({ defaultNodes: [node("a")] }));
    const a = flow.value.internalNode("a");
    expect(a?.rect().x).toBe(0);
    flow.dispose();
    flow.value.triggerNodeChanges([{ type: "position", id: "a", position: { x: 50, y: 0 } }]);
    expect(a?.rect().x).toBe(0);
    expect(flow.value.internalNode("a")?.rect().x).toBe(50);
  });

  test("clamps the starting and set viewport, and skips equal writes", () => {
    const store = createFlowStore({ defaultViewport: { x: 5, y: 6, zoom: 10 }, maxZoom: 3 });
    expect(store.viewport()).toEqual({ x: 5, y: 6, zoom: 3 });
    let runs = 0;
    const stop = effect(() => {
      store.viewport();
      runs += 1;
    });
    store.setViewport({ x: 5, y: 6, zoom: 4 });
    flushSync();
    store.setViewport({ x: 1, y: 6, zoom: 3 });
    flushSync();
    expect(runs).toBe(2);
    expect(store.viewport()).toEqual({ x: 1, y: 6, zoom: 3 });
    stop();
  });

  test("stores the pane size and skips equal writes", () => {
    const store = createFlowStore();
    const before = store.paneSize();
    store.setPaneSize({ width: 0, height: 0 });
    expect(store.paneSize()).toBe(before);
    store.setPaneSize({ width: 800, height: 600 });
    expect(store.paneSize()).toEqual({ width: 800, height: 600 });
  });

  test("fills edge defaults under the edge's own fields", () => {
    const store = createFlowStore({ defaultEdgeOptions: { animated: true, type: "smoothstep" } });
    expect(store.withEdgeDefaults({ ...edge("e"), type: "step" })).toEqual({ ...edge("e"), animated: true, type: "step" });
    expect(createFlowStore().withEdgeDefaults(edge("e"))).toEqual(edge("e"));
  });

  test("lists edge entries and edges in order", () => {
    const store = createFlowStore({ defaultEdges: [edge("e1"), edge("e2")] });
    expect(store.edgeEntries().map((entry) => entry.id)).toEqual(["e1", "e2"]);
    expect(store.edges().map((e) => e.id)).toEqual(["e1", "e2"]);
  });
});
