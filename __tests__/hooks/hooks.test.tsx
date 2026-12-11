import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { effect, flushSync, type Computed } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { useStoreApi } from "../../src/hooks/context";
import { SinFlowProvider } from "../../src/hooks/provider";
import { useEdgesState, useNodesState } from "../../src/hooks/use-state";
import {
  useEdges,
  useNodes,
  useNodesData,
  useSinFlow,
  useStore,
  useViewport,
  type NodeDataEntry,
} from "../../src/hooks/use-store";
import type { FlowStore } from "../../src/store/flow-store";
import type { Edge } from "../../src/types/edges";
import type { Viewport } from "../../src/types/geometry";
import type { Node } from "../../src/types/nodes";
import type { SinFlowInstance } from "../../src/types/store";
import { flush, setupDom, teardownDom } from "../helpers";

type TaskNode = Node<{ title: string }, "task">;

const task = (id: string, x = 0): TaskNode => ({ id, type: "task", position: { x, y: 0 }, data: { title: id } });
const edge = (id: string): Edge => ({ id, source: "a", target: "b" });

type Captured = {
  store: FlowStore<TaskNode>;
  flow: SinFlowInstance<TaskNode>;
  nodes: Computed<TaskNode[]>;
  edges: Computed<Edge[]>;
  viewport: Computed<Viewport>;
  count: Computed<number>;
  dataA: Computed<TaskNode["data"] | null>;
  dataMany: Computed<NodeDataEntry<TaskNode>[]>;
};

function mountFlow(): { captured: Captured; host: HTMLElement; unmount: () => void } {
  let captured: Captured | undefined;
  const Probe = cc(() => {
    captured = {
      store: useStoreApi<TaskNode>(),
      flow: useSinFlow<TaskNode>(),
      nodes: useNodes<TaskNode>(),
      edges: useEdges(),
      viewport: useViewport(),
      count: useStore((store) => store.nodes().length),
      dataA: useNodesData<TaskNode>("a"),
      dataMany: useNodesData<TaskNode>(["b", "missing", "a"]),
    };
    return <output>{captured.count.value}</output>;
  });
  const App = cc(() => (
    <SinFlowProvider defaultNodes={[task("a"), task("b", 50)]} defaultEdges={[edge("ab")]} maxZoom={4}>
      <Probe />
    </SinFlowProvider>
  ));
  const host = document.createElement("div");
  document.body.append(host);
  const app = mount(App, host);
  if (!captured) throw new Error("Probe did not run");
  return { captured, host, unmount: () => app.unmount() };
}

beforeEach(() => {
  setupDom();
});

afterEach(async () => {
  await teardownDom();
});

describe("SinFlowProvider and hooks", () => {
  test("provide the store to children, which render with it", () => {
    const { captured, host, unmount } = mountFlow();
    expect(host.textContent).toBe("2");
    expect(captured.store.maxZoom()).toBe(4);
    expect(captured.nodes.value.map((n) => n.id)).toEqual(["a", "b"]);
    expect(captured.edges.value.map((e) => e.id)).toEqual(["ab"]);
    expect(captured.viewport.value).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(captured.dataA.value).toEqual({ title: "a" });
    expect(captured.dataMany.value).toEqual([
      { id: "b", type: "task", data: { title: "b" } },
      { id: "a", type: "task", data: { title: "a" } },
    ]);
    unmount();
  });

  test("stay live as the flow changes", async () => {
    const { captured, host, unmount } = mountFlow();
    captured.flow.addNodes(task("c"));
    captured.flow.updateNodeData("a", { title: "A" });
    captured.flow.setEdges([]);
    await captured.flow.setViewport({ x: 3, y: 4, zoom: 2 });
    await flush();
    expect(host.textContent).toBe("3");
    expect(captured.dataA.value).toEqual({ title: "A" });
    expect(captured.edges.value).toEqual([]);
    expect(captured.viewport.value).toEqual({ x: 3, y: 4, zoom: 2 });
    captured.flow.deleteElements({ nodes: [{ id: "a" }] });
    expect(captured.dataA.value).toBeNull();
    unmount();
  });

  test("useNodesData for one node ignores changes to other nodes", () => {
    const { captured, unmount } = mountFlow();
    let runs = 0;
    const stop = effect(() => {
      captured.dataA.value;
      runs += 1;
    });
    captured.flow.updateNode("b", { position: { x: 999, y: 0 } });
    flushSync();
    expect(runs).toBe(1);
    captured.flow.updateNodeData("a", { title: "changed" });
    flushSync();
    expect(runs).toBe(2);
    stop();
    unmount();
  });

  test("useStoreApi throws without a provider", () => {
    const Lonely = cc(() => {
      useStoreApi();
      return <p />;
    });
    const errors: unknown[] = [];
    const app = mount(Lonely, document.createElement("div"), {}, { errors: { uncaught: (error) => errors.push(error) } });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(Error);
    expect(String(errors[0])).toContain("sinflow: useStoreApi() needs a <SinFlowProvider> or <SinFlow> above this component");
    app.unmount();
  });
});

describe("useNodesState and useEdgesState", () => {
  test("hold nodes in a signal, set them, and apply changes", () => {
    const [nodes, setNodes, onNodesChange] = useNodesState([task("a")]);
    setNodes((current) => [...current, task("b")]);
    onNodesChange([{ type: "position", id: "b", position: { x: 5, y: 5 } }]);
    expect(nodes.value.map((n) => [n.id, n.position.x])).toEqual([
      ["a", 0],
      ["b", 5],
    ]);
    setNodes([]);
    expect(nodes.value).toEqual([]);
  });

  test("hold edges in a signal, set them, and apply changes", () => {
    const [edges, setEdges, onEdgesChange] = useEdgesState([edge("e1")]);
    setEdges((current) => [...current, edge("e2")]);
    onEdgesChange([{ type: "remove", id: "e1" }]);
    expect(edges.value.map((e) => e.id)).toEqual(["e2"]);
    setEdges([edge("e3")]);
    expect(edges.value.map((e) => e.id)).toEqual(["e3"]);
  });
});
