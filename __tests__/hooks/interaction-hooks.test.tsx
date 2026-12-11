import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import type { Computed, Signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { Handle } from "../../src/components/handle";
import { SinFlow } from "../../src/components/sin-flow";
import type { NodeProps } from "../../src/components/types";
import { useConnection, useHandleConnections, useNodeConnections } from "../../src/hooks/use-connection";
import { useKeyPress } from "../../src/hooks/use-key-press";
import { useOnSelectionChange, useOnViewportChange } from "../../src/hooks/use-on-change";
import { createFlowStore } from "../../src/store/flow-store";
import { createSinFlowInstance } from "../../src/store/instance";
import type { Edge } from "../../src/types/edges";
import { Position } from "../../src/types/geometry";
import type { ConnectionState, HandleConnection, NodeConnection } from "../../src/types/interaction";
import type { Node } from "../../src/types/nodes";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout } from "../layout";
import { box, down, drag, mountFlow, move, settle, up } from "../interaction/harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

const press = (type: "keydown" | "keyup", init: KeyboardEventInit, target: EventTarget = document) =>
  target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, ...init }));

describe("useKeyPress", () => {
  function mountKey(run: () => Readonly<Signal<boolean>>): { read: () => boolean; unmount: () => void } {
    let pressed: Readonly<Signal<boolean>> | undefined;
    const Probe = cc(() => {
      pressed = run();
      return null;
    });
    const app = mount(Probe, document.body.appendChild(document.createElement("div")));
    return { read: () => pressed?.value ?? false, unmount: () => app.unmount() };
  }

  test("is true while a key or combination is held, and resets on blur", () => {
    const shift = mountKey(() => useKeyPress(["Shift", "Meta+k"]));
    press("keydown", { key: "Shift" });
    expect(shift.read()).toBe(true);
    press("keyup", { key: "Shift" });
    expect(shift.read()).toBe(false);
    press("keydown", { key: "k", metaKey: true });
    expect(shift.read()).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(shift.read()).toBe(false);
    press("keydown", { key: "x" });
    press("keyup", { key: "x" });
    expect(shift.read()).toBe(false);
    shift.unmount();
    press("keydown", { key: "Shift" });
    expect(shift.read()).toBe(false);
  });

  test("ignores typing in fields unless a modifier is held and allowed", () => {
    const input = document.body.appendChild(document.createElement("input"));
    const s = mountKey(() => useKeyPress(["s", "Control+s"]));
    press("keydown", { key: "s" }, input);
    expect(s.read()).toBe(false);
    press("keydown", { key: "s", ctrlKey: true }, input);
    expect(s.read()).toBe(true);
    s.unmount();
    const strict = mountKey(() => useKeyPress("Control+s", { actInsideInputWithModifier: false }));
    press("keydown", { key: "s", ctrlKey: true }, input);
    expect(strict.read()).toBe(false);
    strict.unmount();
  });

  test("listens on a given target, and never matches a null key or target", () => {
    const area = document.body.appendChild(document.createElement("div"));
    const scoped = mountKey(() => useKeyPress("a", { target: area }));
    press("keydown", { key: "a" });
    expect(scoped.read()).toBe(false);
    press("keydown", { key: "a" }, area);
    expect(scoped.read()).toBe(true);
    const none = mountKey(() => useKeyPress(null));
    const noTarget = mountKey(() => useKeyPress("a", { target: null }));
    press("keydown", { key: "a" });
    expect([none.read(), noTarget.read()]).toEqual([false, false]);
    for (const item of [scoped, none, noTarget]) item.unmount();
  });
});

describe("connection hooks", () => {
  test("useConnection follows the connection being drawn", async () => {
    let state: Computed<ConnectionState> | undefined;
    const Probe = cc(() => {
      state = useConnection();
      return null;
    });
    const host = document.body.appendChild(document.createElement("div"));
    const app = mount(cc(() => <SinFlow defaultNodes={[box("a", 0, 0), box("b", 0, 200)]}><Probe /></SinFlow>), host);
    await settle();
    expect(state?.value).toEqual({ inProgress: false });
    const handle = host.querySelector('.sinflow__node[data-id="a"] .sinflow__handle-source');
    if (!handle) throw new Error("missing handle");
    down(handle, 50, 40);
    move(55, 195);
    expect(state?.value).toMatchObject({ inProgress: true, isValid: true, fromNode: { id: "a" }, toNode: { id: "b" } });
    up(55, 195);
    expect(state?.value).toEqual({ inProgress: false });
    app.unmount();
  });

  test("useHandleConnections and useNodeConnections list the edges at a handle or node, live", async () => {
    const seen: Record<string, () => unknown> = {};
    const Card = cc<NodeProps>((props) => {
      const inbound = useHandleConnections({ type: "target" });
      const outYes = useHandleConnections({ type: "source", id: "yes" });
      const all = useNodeConnections();
      const outgoing = useNodeConnections({ handleType: "source" });
      const noOnly = useNodeConnections({ handleType: "source", handleId: "no" });
      seen[props.id] = () => ({ inbound: inbound.value, outYes: outYes.value, all: all.value, outgoing: outgoing.value, noOnly: noOnly.value });
      return (
        <>
          <Handle type="target" position={Position.Left} />
          <Handle type="source" position={Position.Right} id="yes" />
          <Handle type="source" position={Position.Bottom} id="no" />
        </>
      );
    });
    let byId: { node: Computed<NodeConnection[]>; handle: Computed<HandleConnection[]> } | undefined;
    const Outside = cc(() => {
      byId = { node: useNodeConnections({ id: "split" }), handle: useHandleConnections({ type: "target", nodeId: "end" }) };
      return null;
    });
    const outside = await mountFlow({ defaultNodes: [box("split", 0, 0), box("end", 0, 200)], defaultEdges: [
      { id: "y", source: "split", sourceHandle: "yes", target: "end" },
    ], children: <Outside /> });
    expect(byId?.node.value.map((item) => item.edgeId)).toEqual(["y"]);
    expect(byId?.handle.value.map((item) => item.edgeId)).toEqual(["y"]);
    outside.unmount();
    const edges: Edge[] = [
      { id: "in", source: "start", target: "split" },
      { id: "y", source: "split", sourceHandle: "yes", target: "end" },
      { id: "n", source: "split", sourceHandle: "no", target: "end" },
    ];
    const flow = await mountFlow({
      defaultNodes: [box("start", 0, 0), box("split", 0, 100, { type: "card" }), box("end", 0, 200)],
      defaultEdges: edges,
      nodeTypes: { card: Card },
    });
    const ids = (list: readonly { edgeId: string }[]) => list.map((item) => item.edgeId);
    const split = seen.split?.();
    expect(split).toMatchObject({
      inbound: [{ edgeId: "in", source: "start", target: "split", sourceHandle: null, targetHandle: null }],
      outYes: [{ edgeId: "y", sourceHandle: "yes" }],
    });
    expect(split && typeof split === "object" ? Object.keys(split) : []).toEqual(["inbound", "outYes", "all", "outgoing", "noOnly"]);
    const read = seen.split;
    const value = (key: string): { edgeId: string }[] => {
      const result = read?.();
      return result && typeof result === "object" && key in result ? Reflect.get(result, key) : [];
    };
    expect([ids(value("all")), ids(value("outgoing")), ids(value("noOnly"))]).toEqual([["in", "y", "n"], ["y", "n"], ["n"]]);
    flow.flow.setEdges((current) => current.filter((edge) => edge.id !== "y"));
    expect(ids(value("outYes"))).toEqual([]);
    flow.unmount();
  });

  test("need a node id outside a node", async () => {
    const errors: unknown[] = [];
    const Lost = cc(() => {
      useHandleConnections({ type: "source" });
      return null;
    });
    const app = mount(cc(() => <SinFlow defaultNodes={[]}><Lost /></SinFlow>), document.body.appendChild(document.createElement("div")), {}, {
      errors: { uncaught: (error) => errors.push(error) },
    });
    expect(String(errors[0])).toContain("sinflow: useHandleConnections() needs a node id");
    app.unmount();
  });
});

describe("selection and viewport events", () => {
  test("report selection changes to onSelectionChange and useOnSelectionChange, only when the selection changes", async () => {
    const fromProp: string[] = [];
    const fromHook: string[] = [];
    const Watch = cc(() => {
      useOnSelectionChange({ onChange: ({ nodes, edges }) => fromHook.push([...nodes, ...edges].map((item) => item.id).join(",")) });
      return null;
    });
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
      onSelectionChange: ({ nodes }) => fromProp.push(nodes.map((node) => node.id).join(",")),
      children: <Watch />,
    });
    drag(flow.node("b"), 10, 210, 0, 0);
    await settle();
    drag(flow.node("b"), 10, 210, 5, 0);
    await settle();
    flow.flow.updateEdge("e", { selected: true });
    await settle();
    expect(fromProp).toEqual(["b", "b"]);
    expect(fromHook).toEqual(["b", "b,e"]);
    flow.unmount();
  });

  test("report user viewport moves to useOnViewportChange", async () => {
    const seen: string[] = [];
    const Watch = cc(() => {
      useOnViewportChange({
        onStart: (_, viewport) => seen.push(`start ${viewport.x}`),
        onChange: (_, viewport) => seen.push(`change ${viewport.x}`),
        onEnd: (_, viewport) => seen.push(`end ${viewport.x}`),
      });
      useOnViewportChange({});
      return null;
    });
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0)], children: <Watch /> });
    drag(flow.pane, 400, 400, 30, 0, {}, 1);
    await flow.flow.setViewport({ x: 0, y: 0, zoom: 1 });
    expect(seen).toEqual(["start 0", "change 30", "end 30"]);
    flow.unmount();
  });
});

describe("store extent and delete callbacks", () => {
  test("keeps the viewport inside translateExtent once the pane has a size", () => {
    const store = createFlowStore({ translateExtent: [[0, 0], [1000, 1000]] });
    store.setViewport({ x: 100, y: 100, zoom: 1 });
    expect(store.viewport()).toEqual({ x: 100, y: 100, zoom: 1 });
    store.setPaneSize({ width: 400, height: 300 });
    store.setViewport({ x: 100, y: -900, zoom: 1 });
    expect(store.viewport()).toEqual({ x: 0, y: -700, zoom: 1 });
  });

  test("asks onBeforeDelete, which can cancel or change what is deleted, then reports it", async () => {
    const reported: string[] = [];
    const nodes: Node[] = [box("a", 0, 0), box("b", 0, 200)];
    const edges: Edge[] = [{ id: "e", source: "a", target: "b" }];
    let answer: boolean | { nodes: Node[]; edges: Edge[] } = false;
    const store = createFlowStore({
      defaultNodes: nodes,
      defaultEdges: edges,
      onBeforeDelete: async () => answer,
      onDelete: ({ nodes: gone, edges: lost }) => reported.push(`delete ${gone.length} ${lost.length}`),
      onNodesDelete: (gone) => reported.push(`nodes ${gone.map((node) => node.id)}`),
      onEdgesDelete: (lost) => reported.push(`edges ${lost.map((edge) => edge.id)}`),
    });
    const flow = createSinFlowInstance(store);
    expect(await flow.deleteElements({ nodes: [{ id: "a" }] })).toEqual({ deletedNodes: [], deletedEdges: [] });
    expect(flow.getNodes()).toHaveLength(2);
    answer = { nodes: [], edges };
    expect(await flow.deleteElements({ nodes: [{ id: "a" }] })).toEqual({ deletedNodes: [], deletedEdges: edges });
    expect([flow.getNodes().length, flow.getEdges().length]).toEqual([2, 0]);
    answer = true;
    await flow.deleteElements({ nodes: [{ id: "b" }] });
    expect(reported).toEqual(["edges e", "delete 0 1", "nodes b", "delete 1 0"]);
  });
});
