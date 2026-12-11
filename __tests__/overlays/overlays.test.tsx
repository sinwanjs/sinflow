import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { computed, signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { BaseEdge } from "../../src/components/base-edge";
import { EdgeText, textSize } from "../../src/components/edge-text";
import { getStraightPath } from "../../src/core/straight";
import type { EdgeProps, NodeProps } from "../../src/components/types";
import { SinFlowProvider } from "../../src/hooks/provider";
import { EdgeLabelRenderer } from "../../src/overlays/edge-label-renderer";
import { EdgeToolbar } from "../../src/overlays/edge-toolbar";
import { NodeResizeControl, NodeResizer, resizeChanges } from "../../src/overlays/node-resizer";
import { NodeToolbar } from "../../src/overlays/node-toolbar";
import type { NodeChange } from "../../src/types/changes";
import { Position } from "../../src/types/geometry";
import type { Node } from "../../src/types/nodes";
import type { ResizeParams } from "../../src/types/overlays";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout } from "../layout";
import { box, down, drag, move, mountFlow, pointer, settle, up } from "../interaction/harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

const query = (root: ParentNode, selector: string): Element => {
  const found = root.querySelector(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
};

const Tooled = cc<NodeProps<Node>>((props) => (
  <>
    <span>{props.id}</span>
    <NodeToolbar>
      <button class={`tool-${props.id}`}>edit</button>
    </NodeToolbar>
  </>
));

describe("NodeToolbar", () => {
  test("shows above the only selected node, follows the view, and keeps input off the canvas", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { type: "tooled" }), box("b", 300, 0, { type: "tooled" })],
      nodeTypes: { tooled: Tooled },
    });
    expect(flow.pane.querySelector(".sinflow__node-toolbar")).toBeNull();
    flow.flow.updateNode("a", { selected: true });
    await settle();
    const toolbar = query(flow.pane, ".sinflow__overlay .sinflow__node-toolbar");
    expect(toolbar.getAttribute("data-id")).toBe("a");
    expect(toolbar.getAttribute("style")).toBe("transform: translate(50px,-10px) translate(-50%,-100%);");
    flow.flow.setViewport({ x: 10, y: 20, zoom: 2 });
    await settle();
    expect(toolbar.getAttribute("style")).toBe("transform: translate(110px,10px) translate(-50%,-100%);");
    query(toolbar, "button").dispatchEvent(pointer("pointerdown", 5, 5));
    move(80, 80);
    up(80, 80);
    expect(flow.flow.getViewport()).toEqual({ x: 10, y: 20, zoom: 2 });
    expect(flow.flow.getNode("a")?.selected).toBe(true);
    flow.flow.updateNode("b", { selected: true });
    await settle();
    expect(flow.pane.querySelector(".sinflow__node-toolbar")).toBeNull();
    flow.unmount();
  });

  test("takes nodeId, visibility, side, offset, alignment and looks", async () => {
    const shown = signal(true);
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 300, 100), box("h", 0, 0, { hidden: true })],
      children: (
        <>
          <NodeToolbar nodeId={["a", "b"]} isVisible={shown.value} position={Position.Bottom} offset={4} align="start" class="group" style="color:red">
            both
          </NodeToolbar>
          <NodeToolbar nodeId="h" isVisible>
            hidden
          </NodeToolbar>
          <NodeToolbar nodeId="missing" isVisible>
            missing
          </NodeToolbar>
          <NodeToolbar>no node</NodeToolbar>
        </>
      ),
    });
    const toolbars = [...flow.pane.querySelectorAll(".sinflow__node-toolbar")];
    expect(toolbars.map((toolbar) => toolbar.textContent)).toEqual(["both"]);
    expect(toolbars[0]?.getAttribute("class")).toBe("sinflow__node-toolbar group");
    expect(toolbars[0]?.getAttribute("data-id")).toBe("a b");
    expect(toolbars[0]?.getAttribute("style")).toBe("transform: translate(0px,144px) translate(-0%,0); color: red;");
    shown.value = false;
    await settle();
    expect(flow.pane.querySelector(".sinflow__node-toolbar")).toBeNull();
    flow.unmount();
  });

  test("renders nothing until a canvas provides the overlay layer", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const app = mount(
      cc(() => (
        <SinFlowProvider defaultNodes={[{ ...box("a", 0, 0), selected: true }]}>
          <NodeToolbar nodeId="a">tools</NodeToolbar>
          <EdgeLabelRenderer>
            <div>label</div>
          </EdgeLabelRenderer>
        </SinFlowProvider>
      )),
      host,
    );
    await settle();
    expect(host.textContent).toBe("");
    app.unmount();
  });
});

describe("EdgeToolbar and EdgeLabelRenderer", () => {
  const Labeled = cc<EdgeProps>((props) => (
    <g>
      <EdgeToolbar edgeId={props.id} x={50} y={100} alignX="end" alignY="start">
        <button>cut</button>
      </EdgeToolbar>
      <EdgeLabelRenderer>
        <div class="html-label" style="transform:translate(-50%,-50%) translate(50px,100px)">
          {props.id}
        </div>
      </EdgeLabelRenderer>
    </g>
  ));

  test("draw HTML labels in flow coordinates and a toolbar while the edge is selected", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b", type: "labeled" }],
      edgeTypes: { labeled: Labeled },
    });
    const label = query(flow.pane, ".sinflow__viewport .sinflow__edge-labels .html-label");
    expect(label.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    expect(label.textContent).toBe("e");
    expect(flow.pane.querySelector(".sinflow__edge-toolbar")).toBeNull();
    flow.flow.updateEdge("e", { selected: true });
    flow.flow.setViewport({ x: 10, y: 0, zoom: 2 });
    await settle();
    const toolbar = query(flow.pane, ".sinflow__overlay .sinflow__edge-toolbar");
    expect(toolbar.getAttribute("data-id")).toBe("e");
    expect(toolbar.getAttribute("style")).toBe("transform: translate(110px,200px) translate(-100%,-0%);");
    flow.flow.updateEdge("e", { hidden: true });
    await settle();
    expect(flow.pane.querySelector(".sinflow__edge-toolbar")).toBeNull();
    flow.unmount();
  });

  test("follow their nodes when the edge keeps its path live", async () => {
    const Live = cc<EdgeProps>((props) => {
      const edge = computed(() => getStraightPath(props));
      return (
        <>
          <BaseEdge path={edge.value[0]} />
          <EdgeLabelRenderer>
            <div class="live" style={`transform:translate(${edge.value[1]}px,${edge.value[2]}px)`} />
          </EdgeLabelRenderer>
        </>
      );
    });
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b", type: "live" }],
      edgeTypes: { live: Live },
    });
    const label = query(flow.pane, ".live");
    const path = query(flow.edge("e"), ".sinflow__edge-path");
    expect(label.getAttribute("style")).toBe("transform: translate(50px,120px);");
    const before = path.getAttribute("d");
    flow.flow.updateNode("b", { position: { x: 100, y: 200 } });
    await settle();
    expect(label.getAttribute("style")).toBe("transform: translate(100px,120px);");
    expect(path.getAttribute("d")).not.toBe(before);
    flow.unmount();
  });

  test("follow isVisible, and render nothing for a missing edge", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0)],
      children: (
        <>
          <EdgeToolbar edgeId="missing" x={0} y={0} isVisible>
            gone
          </EdgeToolbar>
        </>
      ),
    });
    expect(flow.pane.querySelector(".sinflow__edge-toolbar")).toBeNull();
    flow.unmount();
    const shown = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200)],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
      children: (
        <EdgeToolbar edgeId="e" x={1} y={2} isVisible class="t" style="color:red">
          shown
        </EdgeToolbar>
      ),
    });
    const toolbar = query(shown.pane, ".sinflow__edge-toolbar");
    expect(toolbar.getAttribute("class")).toBe("sinflow__edge-toolbar t");
    expect(toolbar.getAttribute("style")).toBe("transform: translate(1px,2px) translate(-50%,-50%); color: red;");
    shown.unmount();
  });

  test("clear the layers from a provider's store when the canvas unmounts", async () => {
    const flow = await mountFlow({ defaultNodes: [] });
    expect(flow.store.overlayElement()).not.toBeNull();
    expect(flow.store.edgeLabelElement()).not.toBeNull();
    flow.unmount();
    expect(flow.store.overlayElement()).toBeNull();
    expect(flow.store.edgeLabelElement()).toBeNull();
  });
});

describe("EdgeText", () => {
  const stubBox = (width: number, height: number) => {
    const prototype: object = Object.getPrototypeOf(document.createElementNS("http://www.w3.org/2000/svg", "text"));
    Object.defineProperty(prototype, "getBBox", { configurable: true, value: () => new DOMRect(0, 0, width, height) });
  };

  test("measures text where the browser can", () => {
    expect(textSize(null)).toEqual({ width: 0, height: 0 });
    expect(textSize(document.createElement("span"))).toEqual({ width: 0, height: 0 });
    stubBox(30, 10);
    expect(textSize(document.createElementNS("http://www.w3.org/2000/svg", "text"))).toEqual({ width: 30, height: 10 });
  });

  test("draws a background sized to the label, measured again when it changes", async () => {
    stubBox(30, 10);
    const label = signal("go");
    const host = document.body.appendChild(document.createElement("div"));
    const app = mount(
      cc(() => (
        <svg>
          <EdgeText x={50} y={20} label={label.value} labelStyle="fill:red" labelBgStyle="fill:blue" labelBgPadding={[4, 2]} labelBgBorderRadius={3} class="mine">
            <circle r={1} />
          </EdgeText>
          <EdgeText x={0} y={0} label="plain" labelShowBg={false} />
        </svg>
      )),
      host,
    );
    await settle();
    const wrappers = [...host.querySelectorAll(".sinflow__edge-textwrapper")];
    expect(wrappers[0]?.getAttribute("class")).toBe("sinflow__edge-textwrapper mine");
    expect(wrappers[0]?.getAttribute("transform")).toBe("translate(50 20)");
    const background = query(wrappers[0] ?? host, ".sinflow__edge-textbg");
    expect(["x", "y", "width", "height", "rx"].map((name) => background.getAttribute(name))).toEqual(["-19", "-7", "38", "14", "3"]);
    expect(background.getAttribute("style")).toBe("fill: blue;");
    expect(query(wrappers[0] ?? host, "text").getAttribute("style")).toBe("fill: red;");
    expect(wrappers[0]?.querySelector("circle")).not.toBeNull();
    expect(wrappers[1]?.querySelector(".sinflow__edge-textbg")).toBeNull();
    stubBox(50, 12);
    label.value = "longer";
    await settle();
    await settle();
    expect(background.getAttribute("width")).toBe("58");
    label.value = "same size";
    await settle();
    await settle();
    expect(background.getAttribute("width")).toBe("58");
    app.unmount();
  });
});

describe("NodeResizer", () => {
  const Sized = cc<NodeProps<Node>>((props) => (
    <>
      <span>{props.id}</span>
      <NodeResizer minWidth={50} minHeight={20} color="red" handleClassName="h" lineClassName="l" handleStyle="opacity:1" lineStyle="opacity:0.5" />
    </>
  ));

  test("resizes from any side or corner and reports dimension changes only", async () => {
    const changes: NodeChange[][] = [];
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { type: "sized" })],
      nodeTypes: { sized: Sized },
      onNodesChange: (next) => changes.push(next),
      nodesDraggable: false,
    });
    const controls = [...flow.node("a").querySelectorAll(".sinflow__resize-control")];
    expect(controls.map((control) => control.getAttribute("data-position"))).toEqual([
      "top",
      "right",
      "bottom",
      "left",
      "top-left",
      "top-right",
      "bottom-left",
      "bottom-right",
    ]);
    expect(controls[0]?.getAttribute("class")).toBe("sinflow__resize-control nopan nodrag line top l");
    expect(controls[0]?.getAttribute("style")).toBe("--sinflow-resize-scale: 1; --sinflow-resize-color: red; opacity: 0.5;");
    expect(controls[7]?.getAttribute("class")).toBe("sinflow__resize-control nopan nodrag handle bottom right h");
    const corner = query(flow.node("a"), '[data-position="bottom-right"]');
    changes.length = 0;
    drag(corner, 100, 40, 20, 10);
    expect(changes).toEqual([
      [{ type: "dimensions", id: "a", dimensions: { width: 110, height: 45 }, resizing: true, setAttributes: true }],
      [{ type: "dimensions", id: "a", dimensions: { width: 120, height: 50 }, resizing: true, setAttributes: true }],
      [{ type: "dimensions", id: "a", resizing: false }],
    ]);
    expect(flow.flow.getNode("a")).toMatchObject({ width: 120, height: 50, resizing: false, position: { x: 0, y: 0 } });
    changes.length = 0;
    drag(query(flow.node("a"), '[data-position="left"]'), 0, 20, 500, 0);
    expect(flow.flow.getNode("a")).toMatchObject({ width: 50, position: { x: 70, y: 0 } });
    expect(changes[0]?.[0]).toEqual({ type: "position", id: "a", position: { x: 70, y: 0 } });
    flow.unmount();
  });

  test("follows the callbacks, the zoom and the aspect ratio", async () => {
    const log: string[] = [];
    const Control = cc<NodeProps<Node>>(() => (
      <NodeResizeControl
        keepAspectRatio
        shouldResize={(_, params) => params.width < 160}
        onResizeStart={(_, params) => log.push(`start ${params.width}`)}
        onResize={(_, params) => log.push(`resize ${params.width}x${params.height} ${params.direction.join(",")}`)}
        onResizeEnd={(_, params) => log.push(`end ${params.width}`)}
      >
        <i class="grip" />
      </NodeResizeControl>
    ));
    const flow = await mountFlow({
      defaultNodes: [box("c", 10, 10, { type: "control" })],
      nodeTypes: { control: Control },
      defaultViewport: { x: 0, y: 0, zoom: 2 },
    });
    const control = query(flow.node("c"), ".sinflow__resize-control");
    expect(control.getAttribute("style")).toBe("--sinflow-resize-scale: 0.5;");
    expect(control.querySelector(".grip")).not.toBeNull();
    down(control, 0, 0);
    move(0, 0);
    move(0, 0, { pointerId: 2 });
    move(40, 0);
    move(200, 0);
    up(0, 0, { pointerId: 2 });
    up(200, 0);
    expect(log).toEqual(["start 100", "resize 120x48 1,1", "end 120"]);
    down(control, 0, 0, { button: 2 });
    move(40, 0);
    up(40, 0);
    expect(log.length).toBe(3);
    flow.unmount();
  });

  test("stays inside its parent, follows resizeDirection and nodeId, and stops on unmount", async () => {
    const show = signal(true);
    const flow = await mountFlow({
      defaultNodes: [box("p", 0, 0, { width: 150, height: 100 }), box("c", 10, 10, { parentId: "p", extent: "parent" }), box("free", 300, 0)],
      children: (
        <>
          <NodeResizeControl nodeId="c" position="bottom-right" class="c-corner" />
          <NodeResizeControl nodeId="free" variant="line" class="free-line" />
          <NodeResizeControl nodeId="free" resizeDirection="vertical" class="free-vertical" autoScale={false} />
          {show.value ? <NodeResizeControl nodeId="free" class="free-corner" /> : null}
          <NodeResizeControl class="orphan" />
        </>
      ),
    });
    drag(query(flow.pane, ".c-corner"), 0, 0, 500, 500);
    expect(flow.flow.getNode("c")).toMatchObject({ width: 90, height: 30 });
    const line = query(flow.pane, ".free-line");
    expect(line.getAttribute("data-position")).toBe("right");
    drag(line, 0, 0, 80, 30);
    expect(flow.flow.getNode("free")).toMatchObject({ width: 180, height: 40 });
    const vertical = query(flow.pane, ".free-vertical");
    expect(vertical.getAttribute("style")).toBe("--sinflow-resize-scale: 1;");
    drag(vertical, 0, 0, 80, 30);
    expect(flow.flow.getNode("free")).toMatchObject({ width: 180, height: 70 });
    down(query(flow.pane, ".free-corner"), 0, 0);
    down(query(flow.pane, ".free-corner"), 0, 0);
    show.value = false;
    await settle();
    move(50, 50);
    up(50, 50);
    expect(flow.flow.getNode("free")).toMatchObject({ width: 180, height: 70, resizing: false });
    down(query(flow.pane, ".orphan"), 0, 0);
    up(0, 0);
    flow.unmount();
  });

  test("appears when isVisible turns true, as when it follows the node's selection", async () => {
    const Card = cc<NodeProps<Node>>((props) => (
      <div>
        <NodeResizer isVisible={props.selected} />
      </div>
    ));
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0, { type: "card" })], nodeTypes: { card: Card } });
    expect(flow.node("a").querySelectorAll(".sinflow__resize-control").length).toBe(0);
    flow.flow.updateNode("a", { selected: true });
    await settle();
    expect(flow.node("a").querySelectorAll(".sinflow__resize-control").length).toBe(8);
    flow.unmount();
  });

  test("hides with isVisible false and builds changes for each step", async () => {
    const Hidden = cc<NodeProps<Node>>(() => <NodeResizer isVisible={false} />);
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0, { type: "hidden" })], nodeTypes: { hidden: Hidden } });
    expect(flow.node("a").querySelector(".sinflow__resize-control")).toBeNull();
    flow.unmount();
    const startBox: ResizeParams = { x: 0, y: 0, width: 10, height: 10 };
    expect(resizeChanges("a", startBox, { ...startBox, x: 2, width: 8 }, false)).toEqual([
      { type: "position", id: "a", position: { x: 2, y: 0 } },
      { type: "dimensions", id: "a", dimensions: { width: 8, height: 10 }, resizing: false, setAttributes: true },
    ]);
  });
});
