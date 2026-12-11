import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { mount } from "sinwan/renderer";
import { connectionPath } from "../../src/components/connection-line";
import { connectingClass, Handle } from "../../src/components/handle";
import { Position } from "../../src/types/geometry";
import type { ConnectionLineComponentProps, NodeProps } from "../../src/components/types";
import { ConnectionLineType, type Connection, type Edge } from "../../src/types/edges";
import { ConnectionMode, type ConnectionInProgress } from "../../src/types/interaction";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout } from "../layout";
import { box, down, key, mountFlow, move, settle, up } from "./harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

const nodes = [box("a", 0, 0), box("b", 0, 200), box("c", 300, 200)];

describe("connecting", () => {
  test("draws a line from the handle, snaps to a target within the radius, and connects on release", async () => {
    const connected: Connection[] = [];
    const log: string[] = [];
    let last: ConnectionInProgress | null = null;
    const flow = await mountFlow({
      defaultNodes: nodes,
      onConnect: (connection) => connected.push(connection),
      onConnectStart: (_, params) => log.push(`start ${params.nodeId} ${params.handleType} ${params.handleId}`),
      onConnectEnd: (_, state) => {
        last = state;
        log.push("end");
      },
    });
    down(flow.handle("a", "source"), 50, 40);
    expect(flow.pane.getAttribute("data-gesture")).toBe("connecting");
    move(120, 120);
    await settle();
    expect(flow.handle("a", "source").classList.contains("connectingfrom")).toBe(true);
    expect(flow.handle("b", "target").classList.contains("connectingto")).toBe(false);
    const line = flow.pane.querySelector(".sinflow__connection-path");
    expect(line?.getAttribute("class")).toBe("sinflow__connection-path");
    expect(line?.getAttribute("d")?.startsWith("M50,44")).toBe(true);
    move(55, 195);
    await settle();
    expect(flow.pane.querySelector(".sinflow__connection-path")?.getAttribute("class")).toBe("sinflow__connection-path valid");
    expect(flow.handle("b", "target").getAttribute("class")).toContain("connectingto valid");
    up(55, 195);
    await settle();
    expect(flow.pane.hasAttribute("data-gesture")).toBe(false);
    expect(flow.pane.querySelector(".connectingfrom, .connectingto")).toBeNull();
    expect(flow.pane.querySelector(".sinflow__connection")).toBeNull();
    expect(connected).toEqual([{ source: "a", sourceHandle: null, target: "b", targetHandle: null }]);
    expect(log).toEqual(["start a source null", "end"]);
    expect(last).toMatchObject({ inProgress: true, isValid: true, toHandle: { nodeId: "b", type: "target" } });
    flow.unmount();
  });

  test("re-checks the target where the pointer is released", async () => {
    const connected: Connection[] = [];
    const flow = await mountFlow({ defaultNodes: nodes, onConnect: (connection) => connected.push(connection) });
    down(flow.handle("a", "source"), 50, 40);
    move(55, 195);
    up(400, 400);
    await settle();
    expect(connected).toEqual([]);
    flow.unmount();
  });

  test("marks targets isValidConnection rejects, and does not connect them", async () => {
    const connected: Connection[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      isValidConnection: (connection) => connection.target !== "b",
      onConnect: (connection) => connected.push(connection),
    });
    down(flow.handle("a", "source"), 50, 40);
    move(52, 198);
    await settle();
    expect(flow.pane.querySelector(".sinflow__connection-path")?.getAttribute("class")).toBe("sinflow__connection-path invalid");
    expect(flow.handle("b", "target").getAttribute("class")).toContain("connectingto invalid");
    up(52, 198);
    down(flow.handle("a", "source"), 50, 40);
    move(350, 198);
    up(350, 198);
    expect(connected).toEqual([{ source: "a", sourceHandle: null, target: "c", targetHandle: null }]);
    flow.unmount();
  });

  test("connects backwards from a target handle, and source to source in loose mode", async () => {
    const connected: Connection[] = [];
    const flow = await mountFlow({ defaultNodes: nodes, connectionMode: ConnectionMode.Loose, onConnect: (connection) => connected.push(connection) });
    down(flow.handle("b", "target"), 50, 200);
    move(50, 42);
    up(50, 42);
    down(flow.handle("b", "source"), 50, 240);
    move(350, 240);
    up(350, 240);
    expect(connected).toEqual([
      { source: "a", sourceHandle: null, target: "b", targetHandle: null },
      { source: "b", sourceHandle: null, target: "c", targetHandle: null },
    ]);
    flow.unmount();
  });

  test("starts nothing from unconnectable handles, nodes or flows, or unmeasured handles", async () => {
    const started: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { connectable: false }), box("b", 0, 200)],
      onConnectStart: (_, params) => started.push(params.nodeId),
    });
    down(flow.handle("a", "source"), 50, 40);
    up(50, 40);
    flow.handle("b", "source").classList.remove("connectable");
    down(flow.handle("b", "source"), 50, 240);
    up(50, 240);
    flow.handle("b", "source").classList.add("connectable");
    flow.handle("b", "source").setAttribute("data-handleid", "unknown");
    down(flow.handle("b", "source"), 50, 240);
    up(50, 240);
    expect(started).toEqual([]);
    expect(flow.pane.querySelector(".sinflow__connection")).toBeNull();
    flow.unmount();
    const off = await mountFlow({ defaultNodes: nodes, nodesConnectable: false, onConnectStart: (_, params) => started.push(params.nodeId) });
    down(off.handle("a", "source"), 50, 40);
    up(50, 40);
    expect(started).toEqual([]);
    off.unmount();
  });

  test("hands a custom connection line every prop, at a custom radius", async () => {
    const captured: { props: ConnectionLineComponentProps | null } = { props: null };
    const Line = cc<ConnectionLineComponentProps>((props) => {
      captured.props = props;
      return <path class="custom-line" d={`M${props.fromX},${props.fromY} L${props.toX},${props.toY}`} />;
    });
    const flow = await mountFlow({
      defaultNodes: nodes,
      connectionLineComponent: Line,
      connectionLineType: ConnectionLineType.Straight,
      connectionLineStyle: "stroke:red",
      connectionRadius: 5,
    });
    down(flow.handle("a", "source"), 50, 40);
    move(60, 190);
    await settle();
    expect(flow.pane.querySelector(".custom-line")?.getAttribute("d")).toBe("M50,44 L60,190");
    move(50, 199);
    await settle();
    expect(flow.pane.querySelector(".custom-line")?.getAttribute("d")).toBe("M50,44 L50,196");
    const props = captured.props;
    expect(props).not.toBeNull();
    if (props) {
      expect([props.connectionLineType, props.connectionStatus, props.fromPosition, props.toPosition, props.style]).toEqual([
        "straight",
        "valid",
        "bottom",
        "top",
        "stroke:red",
      ]);
      expect([props.fromNode.id, props.fromHandle.type, props.toNode?.id, props.toHandle?.type, props.pointer]).toEqual([
        "a",
        "source",
        "b",
        "target",
        { x: 50, y: 199 },
      ]);
    }
    up(50, 199);
    flow.unmount();
  });

  test("draws the default line for every connection line type, pointing away from the handle", () => {
    const base = { fromX: 0, fromY: 0, toX: 100, toY: 100, fromPosition: "right", toPosition: "left" } as const;
    const props = (connectionLineType: ConnectionLineType): ConnectionLineComponentProps => {
      const node = { id: "n", node: () => box("n", 0, 0), rect: () => ({ x: 0, y: 0, width: 0, height: 0 }), handles: () => [], z: () => 0 };
      const handle = { id: null, nodeId: "n", type: "source", position: "right", x: 0, y: 0, width: 0, height: 0 } as const;
      return { ...base, connectionLineType, connectionStatus: null, fromNode: node, fromHandle: handle, toNode: null, toHandle: null, pointer: { x: 100, y: 100 }, style: undefined };
    };
    expect(connectionPath(props(ConnectionLineType.Bezier))[0]).toBe("M0,0 C50,0 50,100 100,100");
    expect(connectionPath(props(ConnectionLineType.Straight))[0]).toBe("M0,0 L100,100");
    expect(connectionPath(props(ConnectionLineType.SimpleBezier))[0]).toBe("M0,0 C50,0 50,100 100,100");
    expect(connectionPath(props(ConnectionLineType.Step))[0]).toBe("M0 0L20 0L50 0L50 100L80 100L100 100");
    expect(connectionPath(props(ConnectionLineType.SmoothStep))[0]).toContain("Q");
  });

  test("points the free end away from every side of the start handle", async () => {
    const sides = ["left", "top", "right", "bottom"] as const;
    const card = cc<NodeProps>(() => (
      <>
        {sides.map((side) => (
          <div class={`sinflow__handle sinflow__handle-${side} connectable`} data-handletype="source" data-handlepos={side} data-handleid={side} data-nodeid="n" />
        ))}
      </>
    ));
    const flow = await mountFlow({ defaultNodes: [box("n", 0, 0, { type: "card" })], nodeTypes: { card } });
    const seen: string[] = [];
    for (const side of sides) {
      const handle = flow.pane.querySelector(`[data-handleid="${side}"]`);
      if (!handle) throw new Error("missing handle");
      down(handle, 50, 20);
      move(500, 500);
      const state = flow.store.connection();
      seen.push(state.inProgress ? `${state.fromPosition}>${state.toPosition}` : "none");
      up(500, 500);
    }
    expect(seen).toEqual(["left>right", "top>bottom", "right>left", "bottom>top"]);
    flow.unmount();
  });
});

describe("reconnecting", () => {
  const edges: Edge[] = [
    { id: "ab", source: "a", target: "b" },
    { id: "only-source", source: "a", target: "b", reconnectable: "source" },
    { id: "fixed", source: "a", target: "b", reconnectable: false },
  ];

  test("drags an edge end to another handle, keeping the other end", async () => {
    const reconnected: Array<[string, Connection]> = [];
    const log: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      defaultEdges: edges,
      onReconnect: (edge, connection) => reconnected.push([edge.id, connection]),
      onReconnectStart: (_, edge, end) => log.push(`start ${edge.id} ${end}`),
      onReconnectEnd: (_, edge, end, state) => log.push(`end ${edge.id} ${end} ${state.isValid}`),
    });
    expect(flow.edge("only-source").querySelectorAll(".sinflow__edge-reconnect")).toHaveLength(1);
    expect(flow.edge("fixed").querySelectorAll(".sinflow__edge-reconnect")).toHaveLength(0);
    down(flow.anchor("ab", "target"), 50, 200);
    move(350, 199);
    up(350, 199);
    down(flow.anchor("ab", "source"), 50, 44);
    move(350, 241);
    up(350, 241);
    down(flow.anchor("ab", "source"), 50, 44);
    move(600, 600);
    up(600, 600);
    expect(reconnected).toEqual([
      ["ab", { source: "a", sourceHandle: null, target: "c", targetHandle: null }],
      ["ab", { source: "c", sourceHandle: null, target: "b", targetHandle: null }],
    ]);
    expect(log).toEqual(["start ab target", "end ab target true", "start ab source", "end ab source true", "start ab source", "end ab source null"]);
    flow.unmount();
  });

  test("refuses ends that may not move, flows that forbid it, and edges whose fixed end is gone", async () => {
    const started: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      defaultEdges: [...edges, { id: "to-missing-handle", source: "a", sourceHandle: "nope", target: "b" }],
      onReconnectStart: (_, edge, end) => started.push(`${edge.id} ${end}`),
    });
    const anchor = flow.anchor("only-source", "source");
    anchor.setAttribute("data-end", "target");
    down(anchor, 50, 200);
    up(50, 200);
    anchor.setAttribute("data-end", "source");
    const missingHandle = flow.anchor("ab", "target");
    missingHandle.closest(".sinflow__edge")?.setAttribute("data-id", "to-missing-handle");
    down(missingHandle, 50, 200);
    up(50, 200);
    missingHandle.closest(".sinflow__edge")?.setAttribute("data-id", "gone");
    down(missingHandle, 50, 200);
    up(50, 200);
    flow.flow.setEdges((current) => [...current, { id: "dangling", source: "ghost", target: "b" }]);
    missingHandle.closest(".sinflow__edge")?.setAttribute("data-id", "dangling");
    down(missingHandle, 50, 200);
    up(50, 200);
    expect(started).toEqual([]);
    flow.unmount();
    const off = await mountFlow({ defaultNodes: nodes, defaultEdges: edges, edgesReconnectable: false, reconnectRadius: 4 });
    expect(off.pane.querySelectorAll(".sinflow__edge-reconnect")).toHaveLength(0);
    off.unmount();
  });
});

describe("handle states", () => {
  const handle = (nodeId: string, type: "source" | "target", id: string | null = null) => ({ id, nodeId, type, position: Position.Top, x: 0, y: 0, width: 8, height: 8 });

  test("names the handle a connection starts from and the one it snapped to", () => {
    const base = { from: { x: 0, y: 0 }, fromPosition: Position.Bottom, to: { x: 0, y: 0 }, toPosition: Position.Top, pointer: { x: 0, y: 0 } };
    const fromNode = { id: "a", node: () => box("a", 0, 0), rect: () => ({ x: 0, y: 0, width: 1, height: 1 }), handles: () => [], z: () => 0 };
    const state = (isValid: boolean | null): ConnectionInProgress => ({
      ...base,
      inProgress: true,
      isValid,
      fromHandle: handle("a", "source"),
      fromNode,
      toHandle: handle("b", "target", "in"),
      toNode: fromNode,
    });
    expect(connectingClass({ inProgress: false }, null, "a", "source", null)).toBe("");
    expect(connectingClass(state(null), null, null, "source", null)).toBe("");
    expect(connectingClass(state(null), null, "a", "source", null)).toBe(" connectingfrom");
    expect(connectingClass(state(null), null, "b", "target", "in")).toBe(" connectingto");
    expect(connectingClass(state(true), null, "b", "target", "in")).toBe(" connectingto valid");
    expect(connectingClass(state(false), null, "b", "target", "in")).toBe(" connectingto invalid");
    expect(connectingClass(state(true), null, "b", "target", null)).toBe("");
    expect(connectingClass({ ...state(null), toHandle: null }, null, "b", "target", "in")).toBe("");
    expect(connectingClass({ inProgress: false }, handle("a", "source"), "a", "source", null)).toBe(" connectingfrom");
    expect(connectingClass({ inProgress: false }, handle("a", "source"), "b", "target", null)).toBe("");
  });

  test("renders without a flow around it", () => {
    const app = mount(cc(() => <Handle type="source" position={Position.Right} />), document.body);
    expect(document.querySelector(".sinflow__handle")?.getAttribute("class")).toBe("sinflow__handle sinflow__handle-right sinflow__handle-source connectable");
    app.unmount();
  });
});

describe("connect on click", () => {
  const click = (target: Element, x: number, y: number) => {
    down(target, x, y);
    up(x, y);
  };

  test("connects the handle clicked first to the handle clicked second", async () => {
    const connected: Connection[] = [];
    const log: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      onConnect: (connection) => connected.push(connection),
      onClickConnectStart: (_, params) => log.push(`start ${params.nodeId} ${params.handleType}`),
      onClickConnectEnd: (_, state) => log.push(`end ${state.isValid} ${state.toNode?.id}`),
    });
    click(flow.handle("a", "source"), 50, 40);
    await settle();
    expect(connected).toEqual([]);
    expect(flow.handle("a", "source").classList.contains("connectingfrom")).toBe(true);
    click(flow.handle("b", "target"), 50, 200);
    await settle();
    expect(connected).toEqual([{ source: "a", sourceHandle: null, target: "b", targetHandle: null }]);
    expect(log).toEqual(["start a source", "end true b"]);
    expect(flow.pane.querySelector(".connectingfrom")).toBeNull();
    click(flow.handle("c", "target"), 350, 200);
    click(flow.handle("a", "source"), 50, 40);
    expect(connected[1]).toEqual({ source: "a", sourceHandle: null, target: "c", targetHandle: null });
    flow.unmount();
  });

  test("does not connect a pair the mode or isValidConnection rejects", async () => {
    const connected: Connection[] = [];
    const valid: Array<boolean | null> = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      isValidConnection: (connection) => connection.target !== "c",
      onConnect: (connection) => connected.push(connection),
      onClickConnectEnd: (_, state) => valid.push(state.isValid),
    });
    click(flow.handle("a", "source"), 50, 40);
    click(flow.handle("b", "source"), 50, 240);
    click(flow.handle("a", "source"), 50, 40);
    click(flow.handle("c", "target"), 350, 200);
    click(flow.handle("a", "source"), 50, 40);
    click(flow.handle("a", "source"), 50, 40);
    expect(connected).toEqual([]);
    expect(valid).toEqual([false, false, false]);
    flow.unmount();
    const loose = await mountFlow({ defaultNodes: nodes, connectionMode: ConnectionMode.Loose, onConnect: (connection) => connected.push(connection) });
    click(loose.handle("a", "source"), 50, 40);
    click(loose.handle("b", "source"), 50, 240);
    expect(connected).toEqual([{ source: "a", sourceHandle: null, target: "b", targetHandle: null }]);
    loose.unmount();
  });

  test("is cancelled by a pane click, Escape, a dragged connection, or the start node going away", async () => {
    const connected: Connection[] = [];
    const flow = await mountFlow({ defaultNodes: nodes, onConnect: (connection) => connected.push(connection) });
    const pending = () => flow.pane.querySelector(".connectingfrom") !== null;
    click(flow.handle("a", "source"), 50, 40);
    await settle();
    expect(pending()).toBe(true);
    click(flow.pane, 500, 500);
    await settle();
    expect(pending()).toBe(false);
    click(flow.handle("a", "source"), 50, 40);
    key("keydown", "Escape");
    await settle();
    expect(pending()).toBe(false);
    click(flow.handle("a", "source"), 50, 40);
    down(flow.handle("c", "target"), 350, 200);
    move(400, 400);
    up(400, 400);
    await settle();
    expect(pending()).toBe(false);
    click(flow.handle("a", "source"), 50, 40);
    await flow.flow.deleteElements({ nodes: [{ id: "a" }] });
    click(flow.handle("b", "target"), 50, 200);
    expect(connected).toEqual([]);
    flow.unmount();
  });

  test("is off with connectOnClick false, and a plain click never connects to a nearby handle", async () => {
    const connected: Connection[] = [];
    const flow = await mountFlow({ defaultNodes: nodes, connectOnClick: false, onConnect: (connection) => connected.push(connection) });
    click(flow.handle("a", "source"), 50, 40);
    await settle();
    expect(flow.pane.querySelector(".connectingfrom")).toBeNull();
    click(flow.handle("b", "target"), 50, 200);
    expect(connected).toEqual([]);
    flow.unmount();
    const close = await mountFlow({ defaultNodes: [box("a", 0, 0), box("d", 0, 50)], connectOnClick: false, onConnect: (connection) => connected.push(connection) });
    click(close.handle("a", "source"), 50, 40);
    expect(connected).toEqual([]);
    down(close.handle("a", "source"), 50, 40);
    move(50, 48);
    up(50, 48);
    expect(connected).toEqual([{ source: "a", sourceHandle: null, target: "d", targetHandle: null }]);
    close.unmount();
  });
});
