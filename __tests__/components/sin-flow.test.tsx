import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { cc } from "sinwan/component";
import { flushSync, signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { BaseEdge } from "../../src/components/base-edge";
import { Handle } from "../../src/components/handle";
import { useNodeId } from "../../src/components/node-id";
import { SinFlow } from "../../src/components/sin-flow";
import type { EdgeProps, NodeProps, OnError, SinFlowErrorCode } from "../../src/components/types";
import { useStoreApi } from "../../src/hooks/context";
import { SinFlowProvider } from "../../src/hooks/provider";
import { useInternalNode, useNodesInitialized, useUpdateNodeInternals } from "../../src/hooks/use-internal-node";
import { useNodesState } from "../../src/hooks/use-state";
import { useNodes, useSinFlow } from "../../src/hooks/use-store";
import type { FlowStore } from "../../src/store/flow-store";
import type { Edge } from "../../src/types/edges";
import { Position } from "../../src/types/geometry";
import type { Node } from "../../src/types/nodes";
import type { SinFlowInstance } from "../../src/types/store";
import { flush, setupDom, teardownDom } from "../helpers";
import { FakeResizeObserver, observedCount, resetObservers, resizeAll, standardLayout, stubLayout } from "../layout";

type TaskNode = Node<{ title: string }, "task">;
type LinkEdge = Edge<{ weight: number }, "link">;

const plain = (id: string, x = 0, y = 0, extra: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: id.toUpperCase() },
  ...extra,
});

const straightAb: Edge[] = [{ id: "ab", type: "straight", source: "a", target: "b" }];

function host(): HTMLElement {
  const element = document.createElement("div");
  document.body.append(element);
  return element;
}

async function settle(): Promise<void> {
  flushSync();
  await flush();
  flushSync();
}

function errors(): { list: Array<[SinFlowErrorCode, string]>; onError: OnError } {
  const list: Array<[SinFlowErrorCode, string]> = [];
  return { list, onError: (code, message) => list.push([code, message]) };
}

function query(root: ParentNode, selector: string): Element {
  const found = root.querySelector(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
}

beforeEach(() => {
  setupDom();
  standardLayout();
  resetObservers();
});

afterEach(async () => {
  await teardownDom();
});

describe("rendering", () => {
  test("draws nodes in the viewport and edges between their measured handles", async () => {
    const root = host();
    const app = mount(
      cc(() => (
        <SinFlow
          id="flow"
          class="mine"
          style="height:300px"
          defaultNodes={[plain("a"), plain("b", 0, 200, { class: "special", selected: true, width: 120, height: 50, zIndex: 3, style: "color:red" })]}
          defaultEdges={[{ id: "ab", source: "a", target: "b", markerEnd: { type: "arrowclosed", color: "#f00" }, animated: true, selected: true }]}
          defaultViewport={{ x: 10, y: 20, zoom: 1 }}
        />
      )),
      root,
    );
    await settle();
    const pane = query(root, ".sinflow");
    expect(pane.id).toBe("flow");
    expect(pane.getAttribute("class")).toBe("sinflow light mine");
    expect(pane.getAttribute("style")).toContain("height: 300px");
    expect(query(root, ".sinflow__viewport").getAttribute("style")).toContain("translate(10px,20px) scale(1)");
    const b = query(root, '.sinflow__node[data-id="b"]');
    expect(b.getAttribute("class")).toBe("sinflow__node sinflow__node-default selected special");
    expect(b.getAttribute("style")).toContain("translate(0px,200px)");
    expect(b.getAttribute("style")).toContain("width: 120px");
    expect(b.getAttribute("style")).toContain("color: red");
    expect(query(root, '.sinflow__node[data-id="a"]').textContent).toBe("A");
    const edge = query(root, '.sinflow__edge[data-id="ab"]');
    expect(edge.getAttribute("class")).toBe("sinflow__edge sinflow__edge-default selected animated");
    const path = query(edge, ".sinflow__edge-path");
    expect(path.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(path.getAttribute("d")).toBe("M50,44 C50,120 50,120 50,196");
    const markerId = path.getAttribute("marker-end")?.slice(5, -1) ?? "";
    expect(query(root, "marker").id).toBe(markerId);
    expect(query(root, "marker").getAttribute("orient")).toBe("auto-start-reverse");
    expect(query(root, "marker polyline").getAttribute("fill")).toBe("#f00");
    app.unmount();
  });

  test("draws open arrows, every built-in edge type, and hides edges whose end is hidden", async () => {
    const root = host();
    const nodes = [plain("a"), plain("b", 0, 200), plain("c", 300, 0, { hidden: true })];
    const edges: Edge[] = [
      { id: "default", source: "a", target: "b", markerStart: { type: "arrow", orient: "auto" } },
      { id: "straight", type: "straight", source: "a", target: "b" },
      { id: "step", type: "step", source: "a", target: "b" },
      { id: "smoothstep", type: "smoothstep", source: "a", target: "b" },
      { id: "simplebezier", type: "simplebezier", source: "a", target: "b" },
      { id: "own-marker", source: "a", target: "b", markerEnd: "my-arrow" },
      { id: "to-hidden", source: "a", target: "c" },
      { id: "hidden", source: "a", target: "b", hidden: true },
    ];
    const app = mount(cc(() => <SinFlow defaultNodes={nodes} defaultEdges={edges} />), root);
    await settle();
    const ids = [...root.querySelectorAll(".sinflow__edge")].map((edge) => edge.getAttribute("data-id"));
    expect(ids).toEqual(["default", "straight", "step", "smoothstep", "simplebezier", "own-marker"]);
    expect(query(root, '[data-id="straight"] path').getAttribute("d")).toBe("M50,44 L50,196");
    expect(query(root, '[data-id="step"] path').getAttribute("d")).toBe("M50 44L50 64L50 120L50 176L50 196");
    expect(query(root, '[data-id="own-marker"] path').getAttribute("marker-end")).toBe("url(#my-arrow)");
    expect(query(root, "marker").getAttribute("orient")).toBe("auto");
    expect(query(root, "marker polyline").getAttribute("fill")).toBe("none");
    expect(root.querySelector('.sinflow__node[data-id="c"]')).toBeNull();
    app.unmount();
  });

  test("uses handles declared on the node before any are measured", async () => {
    stubLayout({});
    const root = host();
    const handles = [
      { type: "source" as const, position: Position.Right, x: 100, y: 15, width: 10, height: 10 },
      { id: "in", type: "target" as const, position: Position.Left, x: -10, y: 15 },
    ];
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a", 0, 0, { type: "group", handles }), plain("b", 300, 0, { type: "group", handles })]}
          defaultEdges={[{ id: "ab", type: "straight", source: "a", target: "b", targetHandle: "in" }]}
        />
      )),
      root,
    );
    await settle();
    expect(query(root, ".sinflow__edge-path").getAttribute("d")).toBe("M110,20 L290,15.5");
    app.unmount();
  });

  test("follows nodes as they move, without remounting them", async () => {
    const root = host();
    let flow: SinFlowInstance | undefined;
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a"), plain("b", 0, 200)]}
          defaultEdges={straightAb}
          onInit={(instance) => {
            flow = instance;
          }}
        />
      )),
      root,
    );
    await settle();
    const before = query(root, '.sinflow__node[data-id="b"]');
    flow?.updateNode("b", { position: { x: 100, y: 300 } });
    await flow?.setViewport({ x: 5, y: 5, zoom: 2 });
    await settle();
    expect(query(root, '.sinflow__node[data-id="b"]')).toBe(before);
    expect(before.getAttribute("style")).toContain("translate(100px,300px)");
    expect(query(root, ".sinflow__edge-path").getAttribute("d")).toBe("M50,44 L150,296");
    expect(query(root, ".sinflow__viewport").getAttribute("style")).toContain("scale(2)");
    app.unmount();
  });
});

describe("measurement", () => {
  test("stores each node's size and handles when uncontrolled", async () => {
    const root = host();
    let store: FlowStore | undefined;
    const Probe = cc(() => {
      store = useStoreApi();
      return null;
    });
    const app = mount(cc(() => <SinFlow defaultNodes={[plain("a")]}><Probe /></SinFlow>), root);
    await settle();
    expect(store?.peekNodes()[0]?.measured).toEqual({ width: 100, height: 40 });
    expect(store?.internalNode("a")?.handles().map((handle) => [handle.type, handle.position, handle.x, handle.y])).toEqual([
      ["target", "top", 45, -4],
      ["source", "bottom", 45, 36],
    ]);
    app.unmount();
  });

  test("reports measurements to onNodesChange when controlled, and shows what the app applies", async () => {
    const root = host();
    const [nodes, , onNodesChange] = useNodesState([plain("a")]);
    const reported: string[] = [];
    const app = mount(
      cc(() => (
        <SinFlow
          nodes={nodes.value}
          onNodesChange={(changes) => {
            reported.push(...changes.map((change) => change.type));
            onNodesChange(changes);
          }}
        />
      )),
      root,
    );
    await settle();
    expect(reported).toEqual(["dimensions"]);
    expect(nodes.value[0]?.measured).toEqual({ width: 100, height: 40 });
    nodes.value = [...nodes.value, plain("b", 0, 100)];
    await settle();
    expect(root.querySelectorAll(".sinflow__node")).toHaveLength(2);
    app.unmount();
  });

  test("measures again on resize and through useUpdateNodeInternals, in flow units", async () => {
    globalThis.ResizeObserver = FakeResizeObserver;
    let width = 100;
    stubLayout({
      size: (element) => {
        if (element.classList.contains("sinflow__node")) return { width, height: 40 };
        if (element.classList.contains("sinflow")) return { width: 800, height: 600 };
        return null;
      },
      box: (element) => (element.classList.contains("sinflow__handle") ? { x: 20, y: 0, width: 20, height: 20 } : null),
    });
    const root = host();
    const extra = signal(false);
    let store: FlowStore | undefined;
    let update: ((ids: string | readonly string[]) => void) | undefined;
    const Card = cc<NodeProps>(() => (
      <>
        <Handle type="source" position={Position.Right} id="main" />
        {extra.value ? <Handle type="source" position={Position.Right} id="extra" /> : null}
      </>
    ));
    const Probe = cc(() => {
      store = useStoreApi();
      update = useUpdateNodeInternals();
      return null;
    });
    const app = mount(
      cc(() => (
        <SinFlow defaultNodes={[plain("a", 0, 0, { type: "card" })]} nodeTypes={{ card: Card }} defaultViewport={{ x: 0, y: 0, zoom: 2 }}>
          <Probe />
        </SinFlow>
      )),
      root,
    );
    await settle();
    expect(store?.internalNode("a")?.handles()).toEqual([
      { id: "main", nodeId: "a", type: "source", position: "right", x: 10, y: 0, width: 10, height: 10 },
    ]);
    width = 150;
    resizeAll();
    expect(store?.peekNodes()[0]?.measured?.width).toBe(150);
    extra.value = true;
    await settle();
    update?.("a");
    expect(store?.internalNode("a")?.handles().map((handle) => handle.id)).toEqual(["main", "extra"]);
    update?.(["a", "missing"]);
    expect(store?.internalNode("a")?.handles()).toHaveLength(2);
    app.unmount();
    expect(observedCount()).toBe(0);
  });

  test("ignores a node that has no layout yet, keeping its own size and declared handles", async () => {
    stubLayout({});
    const root = host();
    let store: FlowStore | undefined;
    const Probe = cc(() => {
      store = useStoreApi();
      return null;
    });
    const declared = [{ type: "source" as const, position: Position.Right, x: 90, y: 10 }];
    const app = mount(
      cc(() => (
        <SinFlow defaultNodes={[plain("a", 0, 0, { width: 90, height: 20, handles: declared })]}>
          <Probe />
        </SinFlow>
      )),
      root,
    );
    await settle();
    expect(store?.peekNodes()[0]?.measured).toBeUndefined();
    expect(store?.internalNode("a")?.rect()).toEqual({ x: 0, y: 0, width: 90, height: 20 });
    expect(store?.internalNode("a")?.handles().map((handle) => [handle.x, handle.y])).toEqual([[90, 10]]);
    app.unmount();
  });

  test("ignores handles of other nodes and handles with unknown data", async () => {
    const root = host();
    let store: FlowStore | undefined;
    const Card = cc<NodeProps>(() => (
      <>
        <div class="sinflow__handle" data-handletype="source" data-handlepos="right" data-nodeid="other" />
        <div class="sinflow__handle" data-handletype="sideways" data-handlepos="right" data-nodeid="a" />
        <div class="sinflow__handle" data-handletype="source" data-handlepos="middle" data-nodeid="a" />
      </>
    ));
    const Probe = cc(() => {
      store = useStoreApi();
      return null;
    });
    const app = mount(cc(() => <SinFlow defaultNodes={[plain("a", 0, 0, { type: "card" })]} nodeTypes={{ card: Card }}><Probe /></SinFlow>), root);
    await settle();
    expect(store?.internalNode("a")?.handles()).toEqual([]);
    app.unmount();
  });

  test("measures a node again when it is shown after being hidden", async () => {
    globalThis.ResizeObserver = FakeResizeObserver;
    const root = host();
    let flow: SinFlowInstance | undefined;
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a", 0, 0, { hidden: true })]}
          onInit={(instance) => {
            flow = instance;
          }}
        />
      )),
      root,
    );
    await settle();
    expect(observedCount()).toBe(1);
    flow?.updateNode("a", { hidden: false });
    await settle();
    expect(observedCount()).toBe(2);
    resizeAll();
    expect(flow?.getNode("a")?.measured).toEqual({ width: 100, height: 40 });
    flow?.updateNode("a", { hidden: true });
    await settle();
    expect(observedCount()).toBe(1);
    app.unmount();
  });
});

describe("node and edge types", () => {
  test("give custom components live props, typed per kind", async () => {
    const root = host();
    let flow: SinFlowInstance<TaskNode, LinkEdge> | undefined;
    const seenIds: Array<string | null> = [];
    const Task = cc<NodeProps<TaskNode>>((props) => {
      seenIds.push(useNodeId());
      return (
        <>
          <Handle type="target" position={Position.Left} />
          <strong>{props.data.title}</strong>
          <em>{props.selected ? "on" : "off"}</em>
          <Handle type="source" position={Position.Right} isConnectable={false} class="out" style="opacity:0.5" />
        </>
      );
    });
    const Link = cc<EdgeProps<LinkEdge>>((props) => (
      <BaseEdge path={`M${props.sourceX},${props.sourceY} L${props.targetX},${props.targetY}`} label={`w${props.data?.weight}`} labelX={1} labelY={2} interactionWidth={0} />
    ));
    const nodes: TaskNode[] = [
      { id: "t1", type: "task", position: { x: 0, y: 0 }, data: { title: "First" } },
      { id: "t2", type: "task", position: { x: 300, y: 0 }, data: { title: "Second" } },
    ];
    const edges: LinkEdge[] = [{ id: "l", type: "link", source: "t1", target: "t2", data: { weight: 3 } }];
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={nodes}
          defaultEdges={edges}
          nodeTypes={{ task: Task }}
          edgeTypes={{ link: Link }}
          onInit={(instance) => {
            flow = instance;
          }}
        />
      )),
      root,
    );
    await settle();
    const first = query(root, '.sinflow__node[data-id="t1"]');
    expect(first.getAttribute("class")).toBe("sinflow__node sinflow__node-task");
    expect(query(first, "strong").textContent).toBe("First");
    expect(query(first, ".sinflow__handle-source").getAttribute("class")).toBe(
      "sinflow__handle sinflow__handle-right sinflow__handle-source out",
    );
    expect(query(root, ".sinflow__edge-path").getAttribute("d")).toBe("M105,20 L295,20");
    expect(query(root, ".sinflow__edge-label").textContent).toBe("w3");
    expect(root.querySelector(".sinflow__edge-interaction")).toBeNull();
    const strong = query(first, "strong");
    flow?.updateNodeData("t1", { title: "Renamed" });
    flow?.updateNode("t1", { selected: true });
    await settle();
    expect(query(root, '.sinflow__node[data-id="t1"] strong')).toBe(strong);
    expect(strong.textContent).toBe("Renamed");
    expect(query(first, "em").textContent).toBe("on");
    expect(seenIds).toEqual(["t1", "t2"]);
    app.unmount();
  });

  test("give a node component every NodeProps field", async () => {
    const root = host();
    let read: () => Record<string, unknown> = () => ({});
    const Inspect = cc<NodeProps>((props) => {
      read = () => ({
        id: props.id,
        type: props.type,
        data: props.data,
        selected: props.selected,
        dragging: props.dragging,
        draggable: props.draggable,
        selectable: props.selectable,
        deletable: props.deletable,
        isConnectable: props.isConnectable,
        positionAbsoluteX: props.positionAbsoluteX,
        positionAbsoluteY: props.positionAbsoluteY,
        width: props.width,
        height: props.height,
        zIndex: props.zIndex,
        parentId: props.parentId,
        dragHandle: props.dragHandle,
        sourcePosition: props.sourcePosition,
        targetPosition: props.targetPosition,
      });
      return null;
    });
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[
            plain("p", 10, 20, { type: "group" }),
            plain("c", 5, 5, {
              type: "inspect",
              parentId: "p",
              dragging: true,
              draggable: false,
              selectable: false,
              deletable: false,
              connectable: false,
              zIndex: 4,
              dragHandle: ".grip",
              sourcePosition: Position.Right,
              targetPosition: Position.Left,
            }),
          ]}
          nodeTypes={{ inspect: Inspect }}
        />
      )),
      root,
    );
    await settle();
    expect(read()).toEqual({
      id: "c",
      type: "inspect",
      data: { label: "C" },
      selected: false,
      dragging: true,
      draggable: false,
      selectable: false,
      deletable: false,
      isConnectable: false,
      positionAbsoluteX: 15,
      positionAbsoluteY: 25,
      width: 100,
      height: 40,
      zIndex: 4,
      parentId: "p",
      dragHandle: ".grip",
      sourcePosition: "right",
      targetPosition: "left",
    });
    app.unmount();
  });

  test("label built-in edges at their path's label point", async () => {
    const root = host();
    const app = mount(
      cc(() => <SinFlow defaultNodes={[plain("a"), plain("b", 0, 200)]} defaultEdges={[{ id: "ab", source: "a", target: "b", label: "go" }]} />),
      root,
    );
    await settle();
    const label = query(root, ".sinflow__edge-label");
    expect([label.textContent, label.getAttribute("transform")]).toEqual(["go", "translate(50 120)"]);
    app.unmount();
  });

  test("draws the built-in input, output and group nodes", async () => {
    const root = host();
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[
            plain("in", 0, 0, { type: "input" }),
            plain("out", 0, 100, { type: "output", data: { label: 7 } }),
            plain("box", 0, 200, { type: "group", data: { label: { not: "text" } } }),
          ]}
        />
      )),
      root,
    );
    await settle();
    expect(query(root, '[data-id="in"]').textContent).toBe("IN");
    expect([...query(root, '[data-id="in"]').querySelectorAll(".sinflow__handle")].map((h) => h.getAttribute("data-handletype"))).toEqual(["source"]);
    expect(query(root, '[data-id="out"]').textContent).toBe("7");
    expect([...query(root, '[data-id="out"]').querySelectorAll(".sinflow__handle")].map((h) => h.getAttribute("data-handletype"))).toEqual(["target"]);
    expect(query(root, '[data-id="box"]').textContent).toBe("");
    app.unmount();
  });

  test("report unknown types, missing nodes and missing handles once, and draw what they can", async () => {
    const root = host();
    const { list, onError } = errors();
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a", 0, 0, { type: "mystery" }), plain("b", 0, 200)]}
          defaultEdges={[
            { id: "odd", type: "wavy", source: "a", target: "b" },
            { id: "ghost", source: "a", target: "nobody" },
            { id: "ghost-source", source: "nobody", target: "b" },
            { id: "bad-handle", source: "a", target: "b", sourceHandle: "nope" },
            { id: "bad-target-handle", source: "a", target: "b", targetHandle: "nope" },
          ]}
          onError={onError}
        />
      )),
      root,
    );
    await settle();
    await settle();
    expect(list.map(([code]) => code).sort()).toEqual([
      "edge-handle-missing",
      "edge-handle-missing",
      "edge-node-missing",
      "edge-node-missing",
      "edge-type-missing",
      "node-type-missing",
    ]);
    expect(list.find(([code]) => code === "edge-node-missing")?.[1]).toBe('edge "ghost" points to node "nobody", which does not exist');
    expect(query(root, '.sinflow__node[data-id="a"]').textContent).toBe("A");
    expect(query(root, '.sinflow__edge[data-id="odd"] path').getAttribute("d")).toBe("M50,44 C50,120 50,120 50,196");
    expect(root.querySelector('[data-id="ghost"]')).toBeNull();
    app.unmount();
  });

  test("warn on the console without onError", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const app = mount(cc(() => <SinFlow defaultNodes={[plain("a", 0, 0, { type: "mystery" })]} />), host());
    await settle();
    expect(warn).toHaveBeenCalledWith('[sinflow] node-type-missing: node type "mystery" is not in nodeTypes; drawing node "a" as "default"');
    warn.mockRestore();
    app.unmount();
  });
});

describe("store, init and viewport", () => {
  test("measures the pane, calls onInit, fits the view and converts screen positions", async () => {
    globalThis.ResizeObserver = FakeResizeObserver;
    let paneWidth = 800;
    stubLayout({
      size: (element) => {
        if (element.classList.contains("sinflow__node")) return { width: 100, height: 40 };
        if (element.classList.contains("sinflow")) return { width: paneWidth, height: 600 };
        return null;
      },
      box: (element) => (element.classList.contains("sinflow") ? { x: 50, y: 30, width: paneWidth, height: 600 } : null),
    });
    const root = host();
    const inits: SinFlowInstance[] = [];
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a"), plain("b", 300, 200)]}
          fitView
          fitViewOptions={{ padding: 0, maxZoom: 10 }}
          minZoom={0.1}
          maxZoom={10}
          onInit={(instance) => inits.push(instance)}
        />
      )),
      root,
    );
    await settle();
    const [flow] = inits;
    expect(inits).toHaveLength(1);
    expect(flow?.viewportInitialized()).toBe(true);
    expect(flow?.getViewport()).toEqual({ x: 0, y: 60, zoom: 2 });
    expect(flow?.screenToFlowPosition({ x: 50 + 0, y: 30 + 60 })).toEqual({ x: 0, y: 0 });
    expect(flow?.flowToScreenPosition({ x: 100, y: 10 })).toEqual({ x: 250, y: 110 });
    flow?.addNodes(plain("c", 900, 900));
    await settle();
    expect(flow?.getZoom()).toBe(2);
    paneWidth = 400;
    resizeAll();
    await flow?.fitView({ padding: 0 });
    expect(flow?.getZoom()).toBeCloseTo(400 / 1000);
    app.unmount();
    const viewport = flow?.getViewport() ?? { x: Number.NaN, y: Number.NaN, zoom: 1 };
    expect(flow?.screenToFlowPosition({ x: 10, y: 10 })).toEqual({
      x: (10 - viewport.x) / viewport.zoom,
      y: (10 - viewport.y) / viewport.zoom,
    });
  });

  test("waits with fitView until nodes are measured and the prop is on", async () => {
    stubLayout({ size: (element) => (element.classList.contains("sinflow") ? { width: 800, height: 600 } : null) });
    const root = host();
    const fit = signal(false);
    let flow: SinFlowInstance | undefined;
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a")]}
          fitView={fit.value}
          onInit={(instance) => {
            flow = instance;
          }}
        />
      )),
      root,
    );
    await settle();
    fit.value = true;
    await settle();
    expect(flow?.getZoom()).toBe(1);
    flow?.updateNode("a", { measured: { width: 100, height: 40 } });
    await settle();
    expect(flow?.getZoom()).toBe(2);
    app.unmount();
  });

  test("inside a provider: shares its store with outside hooks and binds its props until unmounted", async () => {
    const root = host();
    const show = signal(true);
    let outside: { nodes: () => number } | undefined;
    let store: FlowStore | undefined;
    const reported: string[] = [];
    const Outside = cc(() => {
      const nodes = useNodes();
      store = useStoreApi();
      outside = { nodes: () => nodes.value.length };
      return null;
    });
    const app = mount(
      cc(() => (
        <SinFlowProvider defaultNodes={[plain("a")]} minZoom={0.25}>
          <Outside />
          {show.value ? (
            <SinFlow nodes={[plain("a"), plain("b", 0, 100)]} minZoom={0.1} onNodesChange={(changes) => reported.push(...changes.map((c) => c.type))} />
          ) : null}
        </SinFlowProvider>
      )),
      root,
    );
    await settle();
    expect(outside?.nodes()).toBe(2);
    expect(store?.minZoom()).toBe(0.1);
    expect(reported).toContain("dimensions");
    show.value = false;
    await settle();
    expect(store?.minZoom()).toBe(0.25);
    expect(store?.paneElement()).toBeNull();
    app.unmount();
  });

  test("hooks inside the canvas see its nodes, their measurements and their ids", async () => {
    const root = host();
    let initialized: (() => boolean) | undefined;
    let hiddenToo: (() => boolean) | undefined;
    let box: (() => number | undefined) | undefined;
    let flow: SinFlowInstance | undefined;
    const Probe = cc(() => {
      const ready = useNodesInitialized();
      const all = useNodesInitialized({ includeHiddenNodes: true });
      const internal = useInternalNode("a");
      flow = useSinFlow();
      initialized = () => ready.value;
      hiddenToo = () => all.value;
      box = () => internal.value?.rect().width;
      expect(useNodeId()).toBeNull();
      return null;
    });
    const app = mount(
      cc(() => (
        <SinFlow defaultNodes={[plain("a"), plain("h", 0, 0, { hidden: true })]}>
          <Probe />
        </SinFlow>
      )),
      root,
    );
    await settle();
    expect(initialized?.()).toBe(true);
    expect(hiddenToo?.()).toBe(false);
    expect(box?.()).toBe(100);
    flow?.setNodes([]);
    await settle();
    expect(initialized?.()).toBe(false);
    app.unmount();
  });

  test("controls edges: reports changes and adds edges with the default options", async () => {
    const root = host();
    const edges = signal<Edge[]>([{ id: "ab", source: "a", target: "b" }]);
    const reported: string[] = [];
    let flow: SinFlowInstance | undefined;
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a"), plain("b", 0, 200)]}
          edges={edges.value}
          defaultEdgeOptions={{ animated: true }}
          onEdgesChange={(changes) => reported.push(...changes.map((change) => change.type))}
          onInit={(instance) => {
            flow = instance;
          }}
        />
      )),
      root,
    );
    await settle();
    flow?.addEdges({ id: "ba", source: "b", target: "a" });
    await settle();
    expect(reported).toEqual(["add"]);
    expect(root.querySelectorAll(".sinflow__edge")).toHaveLength(1);
    edges.value = [...edges.value, { id: "ba", source: "b", target: "a", animated: true }];
    await settle();
    expect(query(root, '.sinflow__edge[data-id="ba"]').getAttribute("class")).toContain("animated");
    app.unmount();
  });

  test("works without ResizeObserver", async () => {
    Reflect.deleteProperty(globalThis, "ResizeObserver");
    const root = host();
    let flow: SinFlowInstance | undefined;
    const app = mount(
      cc(() => (
        <SinFlow
          defaultNodes={[plain("a")]}
          onInit={(instance) => {
            flow = instance;
          }}
        />
      )),
      root,
    );
    await settle();
    expect(flow?.getNode("a")?.measured).toEqual({ width: 100, height: 40 });
    expect(flow?.viewportInitialized()).toBe(true);
    app.unmount();
  });
});
