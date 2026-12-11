import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import type { NodeProps } from "../../src/components/types";
import { Background, backgroundTile } from "../../src/plugins/background";
import { ControlButton, Controls } from "../../src/plugins/controls";
import { flowPerPixel, maskPath, MiniMap, miniMapViewBox, unionRect, visibleRect } from "../../src/plugins/minimap";
import { Panel, panelClass } from "../../src/plugins/panel";
import { ViewportPortal } from "../../src/plugins/viewport-portal";
import type { Node } from "../../src/types/nodes";
import { BackgroundVariant, type MiniMapNodeProps } from "../../src/types/plugins";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout } from "../layout";
import { box, drag, move, mountFlow, pointer, settle, up, wheel } from "../interaction/harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

const nodes = [box("a", 0, 0), box("b", 300, 200)];

const query = (root: ParentNode, selector: string): Element => {
  const found = root.querySelector(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
};

const click = (element: Element, x = 0, y = 0) => {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
};

describe("Panel and ViewportPortal", () => {
  test("place panels by position and keep pointer input off the canvas", async () => {
    expect(panelClass("top-left", undefined)).toBe("sinflow__panel top left");
    expect(panelClass("center-right", "mine")).toBe("sinflow__panel center right mine");
    const flow = await mountFlow({
      defaultNodes: [{ ...box("a", 0, 0), selected: true }],
      children: (
        <>
          <Panel>
            <span class="first">first</span>
          </Panel>
          <Panel position="bottom-center" class="extra" style="color:red">
            second
          </Panel>
        </>
      ),
    });
    const panels = [...flow.pane.querySelectorAll(".sinflow__panel")];
    expect(panels.map((panel) => panel.getAttribute("class"))).toEqual(["sinflow__panel top left", "sinflow__panel bottom center extra"]);
    expect(panels[1]?.getAttribute("style")).toBe("color: red;");
    const inner = query(flow.pane, ".first");
    inner.dispatchEvent(pointer("pointerdown", 5, 5));
    move(80, 80);
    up(80, 80);
    expect(flow.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(flow.flow.getNode("a")?.selected).toBe(true);
    flow.unmount();
  });

  test("draws portal content in flow coordinates", async () => {
    const flow = await mountFlow({
      defaultNodes: nodes,
      defaultViewport: { x: 10, y: 20, zoom: 1.5 },
      children: (
        <ViewportPortal>
          <div class="label">here</div>
        </ViewportPortal>
      ),
    });
    const portal = query(flow.pane, ".sinflow__viewport-portal");
    expect(portal.getAttribute("style")).toBe("transform: translate(10px,20px) scale(1.5);");
    flow.flow.setViewport({ x: -5, y: 0, zoom: 1 });
    await settle();
    expect(portal.getAttribute("style")).toBe("transform: translate(-5px,0px) scale(1);");
    query(portal, ".label").dispatchEvent(pointer("pointerdown", 5, 5));
    move(80, 80);
    up(80, 80);
    expect(flow.flow.getViewport()).toEqual({ x: -5, y: 0, zoom: 1 });
    flow.unmount();
  });
});

describe("Background", () => {
  test("puts a grid point on every multiple of the gap from the flow origin", () => {
    expect(backgroundTile({ x: 0, y: 0, zoom: 1 }, BackgroundVariant.Dots, 20, 1, 0)).toEqual({ x: 10, y: 10, width: 20, height: 20, radius: 0.5, path: "" });
    expect(backgroundTile({ x: 35, y: -7, zoom: 2 }, BackgroundVariant.Dots, [10, 20], 2, [1, 0])).toEqual({
      x: 7,
      y: 13,
      width: 20,
      height: 40,
      radius: 2,
      path: "",
    });
    expect(backgroundTile({ x: 0, y: 0, zoom: 1 }, BackgroundVariant.Lines, 20, 1, 0)).toMatchObject({ radius: 0, path: "M10 0V20M0 10H20" });
    expect(backgroundTile({ x: 0, y: 0, zoom: 1 }, BackgroundVariant.Cross, 20, 6, 0)).toMatchObject({ path: "M10 7V13M7 10H13" });
    expect(backgroundTile({ x: 0, y: 0, zoom: 0.01 }, BackgroundVariant.Dots, 20, 1, 0)).toMatchObject({ width: 1, height: 1 });
  });

  test("renders a pattern that follows the viewport, with its own id and colors", async () => {
    const flow = await mountFlow({
      defaultNodes: nodes,
      children: (
        <>
          <Background />
          <Background id="grid" variant={BackgroundVariant.Lines} gap={40} lineWidth={2} color="#abc" bgColor="#fff" patternClassName="p" class="mine" style="opacity:0.5" />
          <Background variant={BackgroundVariant.Cross} />
        </>
      ),
    });
    const svgs = [...flow.pane.querySelectorAll(".sinflow__background")];
    expect(svgs.map((svg) => svg.getAttribute("class"))).toEqual(["sinflow__background dots", "sinflow__background lines mine", "sinflow__background cross"]);
    const ids = svgs.map((svg) => query(svg, "pattern").getAttribute("id"));
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe(`${flow.store.id}-background-grid`);
    expect(query(svgs[0] ?? flow.pane, "rect").getAttribute("fill")).toBe(`url(#${ids[0]})`);
    expect(query(svgs[0] ?? flow.pane, "circle").getAttribute("r")).toBe("0.5");
    expect(svgs[1]?.getAttribute("style")).toBe("background-color: #fff; --sinflow-background-pattern: #abc; opacity: 0.5;");
    expect(svgs[0]?.getAttribute("style")).toBeNull();
    const lines = query(svgs[1] ?? flow.pane, "pattern");
    expect(lines.getAttribute("class")).toBe("p");
    expect(query(lines, "path").getAttribute("stroke-width")).toBe("2");
    expect(query(query(svgs[2] ?? flow.pane, "pattern"), "path").getAttribute("d")).toBe("M10 7V13M7 10H13");
    flow.flow.setViewport({ x: 15, y: 0, zoom: 2 });
    await settle();
    expect(lines.getAttribute("x")).toBe("55");
    expect(lines.getAttribute("width")).toBe("80");
    flow.unmount();
  });
});

describe("Controls", () => {
  test("zoom, fit and lock the flow, and report each", async () => {
    const log: string[] = [];
    const flow = await mountFlow({
      defaultNodes: [{ ...box("a", 0, 0), selected: true }, box("b", 300, 200)],
      maxZoom: 1.44,
      minZoom: 0.5,
      children: (
        <Controls
          onZoomIn={(event) => log.push(`in ${event.type}`)}
          onZoomOut={() => log.push("out")}
          onFitView={() => log.push("fit")}
          onInteractiveChange={(interactive) => log.push(`interactive ${interactive}`)}
          fitViewOptions={{ padding: 0 }}
        >
          <ControlButton title="Extra" class="extra">
            x
          </ControlButton>
        </Controls>
      ),
    });
    const button = (name: string) => query(flow.pane, `.sinflow__controls-${name}`);
    expect(query(flow.pane, ".sinflow__controls").getAttribute("class")).toBe("sinflow__panel bottom left sinflow__controls vertical");
    button("zoomin").dispatchEvent(pointer("pointerdown", 0, 0));
    up(0, 0);
    click(button("zoomin"));
    await settle();
    expect(flow.flow.getZoom()).toBeCloseTo(1.2, 5);
    expect(flow.flow.getNode("a")?.selected).toBe(true);
    click(button("zoomin"));
    await settle();
    expect(flow.flow.getZoom()).toBe(1.44);
    expect(button("zoomin").hasAttribute("disabled")).toBe(true);
    click(button("zoomout"));
    await settle();
    expect(button("zoomin").hasAttribute("disabled")).toBe(false);
    flow.flow.zoomTo(0.5);
    await settle();
    expect(button("zoomout").hasAttribute("disabled")).toBe(true);
    click(button("fitview"));
    await settle();
    expect(flow.flow.getZoom()).toBeCloseTo(1.44, 5);
    const lock = button("interactive");
    expect(lock.getAttribute("title")).toBe("Toggle Interactivity");
    expect(lock.getAttribute("aria-label")).toBe("Toggle Interactivity");
    expect(lock.getAttribute("aria-pressed")).toBe("false");
    expect(button("zoomin").getAttribute("aria-label")).toBe("Zoom In");
    expect(button("zoomin").hasAttribute("aria-pressed")).toBe(false);
    click(lock);
    await settle();
    expect(flow.store.interactive()).toBe(false);
    expect(lock.getAttribute("aria-pressed")).toBe("true");
    click(lock);
    await settle();
    expect(flow.store.interactive()).toBe(true);
    click(query(flow.pane, ".extra"));
    expect(log).toEqual(["in click", "in click", "out", "fit", "interactive false", "interactive true"]);
    flow.unmount();
  });

  test("hides the groups you turn off and takes position, orientation and labels", async () => {
    const flow = await mountFlow({
      defaultNodes: nodes,
      children: (
        <Controls showZoom={false} showFitView={false} showInteractive={false} position="top-right" orientation="horizontal" ariaLabel="Tools" class="c" style="color:red">
          <ControlButton ariaLabel="Only" disabled>
            o
          </ControlButton>
        </Controls>
      ),
    });
    const controls = query(flow.pane, ".sinflow__controls");
    expect(controls.getAttribute("class")).toBe("sinflow__panel top right sinflow__controls horizontal c");
    expect(controls.getAttribute("style")).toBe("color: red;");
    expect(query(controls, "[role=toolbar]").getAttribute("aria-label")).toBe("Tools");
    const buttons = [...controls.querySelectorAll("button")];
    expect(buttons.map((item) => [item.getAttribute("aria-label"), item.hasAttribute("disabled")])).toEqual([["Only", true]]);
    click(buttons[0] ?? controls);
    flow.unmount();
  });

  test("the lock stops dragging, selecting, connecting and reconnecting, and shows in node props", async () => {
    const seen: Array<[boolean, boolean, boolean]> = [];
    const Card = cc<NodeProps<Node>>((props) => {
      seen.push([props.draggable, props.selectable, props.isConnectable]);
      return <span>{`${props.draggable} ${props.selectable} ${props.isConnectable}`}</span>;
    });
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0), box("b", 0, 200), box("c", 300, 0, { type: "card" })],
      defaultEdges: [{ id: "e", source: "a", target: "b" }],
      nodeTypes: { card: Card },
      onConnect: () => {
        throw new Error("must not connect");
      },
    });
    expect(flow.pane.querySelectorAll(".sinflow__handle.connectable").length).toBe(4);
    expect(flow.pane.querySelectorAll(".sinflow__edge-reconnect").length).toBe(2);
    flow.store.setInteractive(false);
    await settle();
    expect(query(flow.node("c"), "span").textContent).toBe("false false false");
    expect(flow.pane.querySelectorAll(".sinflow__handle.connectable").length).toBe(0);
    expect(flow.pane.querySelectorAll(".sinflow__edge-reconnect").length).toBe(0);
    drag(flow.node("a"), 10, 10, 50, 0);
    drag(flow.handle("a", "source"), 50, 40, 0, 160);
    expect(flow.flow.getNode("a")).toMatchObject({ position: { x: 0, y: 0 } });
    expect(flow.flow.getNode("a")?.selected).toBeUndefined();
    flow.store.setInteractive(true);
    await settle();
    expect(query(flow.node("c"), "span").textContent).toBe("true true true");
    expect(seen[0]).toEqual([true, true, true]);
    flow.unmount();
  });

  test("nodesConnectable and friends reach node props and handles", async () => {
    const flow = await mountFlow({ defaultNodes: nodes, nodesConnectable: false, nodesDraggable: false, elementsSelectable: false });
    expect(flow.pane.querySelectorAll(".sinflow__handle.connectable").length).toBe(0);
    expect(flow.store.nodesDraggable()).toBe(false);
    expect(flow.store.elementsSelectable()).toBe(false);
    flow.unmount();
  });
});

describe("MiniMap helpers", () => {
  test("compute the visible part, the view box, the mask and the scale", () => {
    expect(visibleRect({ x: -100, y: 50, zoom: 2 }, { width: 800, height: 600 })).toEqual({ x: 50, y: -25, width: 400, height: 300 });
    expect(unionRect([])).toBeNull();
    expect(unionRect([{ x: 0, y: 0, width: 10, height: 10 }, { x: -5, y: 20, width: 10, height: 5 }])).toEqual({ x: -5, y: 0, width: 15, height: 25 });
    expect(miniMapViewBox({ x: 0, y: 0, width: 800, height: 600 }, 200, 150, 5)).toEqual({ x: -20, y: -20, width: 840, height: 640 });
    expect(miniMapViewBox({ x: 0, y: 0, width: 400, height: 100 }, 200, 150, 0)).toEqual({ x: 0, y: -100, width: 400, height: 300 });
    expect(miniMapViewBox({ x: 5, y: 5, width: 0, height: 0 }, 200, 150, 0)).toEqual({ x: -95, y: -70, width: 200, height: 150 });
    expect(maskPath({ x: 0, y: 0, width: 10, height: 10 }, { x: 2, y: 2, width: 4, height: 4 })).toBe("M-10,-10h30v30h-30zM2,2h4v4h-4z");
    expect(flowPerPixel({ x: 0, y: 0, width: 840, height: 640 }, { width: 200, height: 150 })).toBeCloseTo(4.2667, 4);
  });
});

describe("MiniMap", () => {
  test("draws visible nodes with their looks, and the mask over what the pane hides", async () => {
    const flow = await mountFlow({
      defaultNodes: [{ ...box("a", 0, 0), selected: true }, box("b", 300, 200, { type: "output" }), box("h", 0, 0, { hidden: true })],
      children: (
        <MiniMap
          nodeColor={(node) => (node.type === "output" ? "red" : "blue")}
          nodeStrokeColor="black"
          nodeClassName={(node) => `kind-${node.type ?? "default"}`}
          nodeBorderRadius={2}
          nodeStrokeWidth={1}
          maskColor="gray"
          maskStrokeColor="white"
          maskStrokeWidth={3}
          bgColor="#eee"
          class="mm"
          style="opacity:0.9"
          ariaLabel="Overview"
        />
      ),
    });
    const panel = query(flow.pane, ".sinflow__minimap");
    expect(panel.getAttribute("class")).toBe("sinflow__panel bottom right sinflow__minimap mm");
    expect(panel.getAttribute("style")).toBe("background-color: #eee; opacity: 0.9;");
    const svg = query(panel, "svg");
    expect(svg.getAttribute("viewBox")).toBe("-20 -20 840 640");
    expect(svg.getAttribute("aria-label")).toBe("Overview");
    expect(svg.getAttribute("class")).toBe("sinflow__minimap-svg");
    const rects = [...svg.querySelectorAll(".sinflow__minimap-node")];
    expect(rects.map((rect) => [rect.getAttribute("data-id"), rect.getAttribute("class"), rect.getAttribute("style")])).toEqual([
      ["a", "sinflow__minimap-node selected kind-default", "fill: blue; stroke: black; stroke-width: 1;"],
      ["b", "sinflow__minimap-node kind-output", "fill: red; stroke: black; stroke-width: 1;"],
    ]);
    expect(rects[1]?.getAttribute("x")).toBe("300");
    expect(rects[1]?.getAttribute("rx")).toBe("2");
    const mask = query(svg, ".sinflow__minimap-mask");
    expect(mask.getAttribute("style")).toBe("fill: gray; stroke: white; stroke-width: 3;");
    flow.flow.updateNode("b", { position: { x: 340, y: 200 } });
    await settle();
    expect(svg.querySelector('[data-id="b"]')?.getAttribute("x")).toBe("340");
    flow.unmount();
  });

  test("uses a custom node component and the default looks", async () => {
    const received: MiniMapNodeProps[] = [];
    const Dot = cc<MiniMapNodeProps>((props) => {
      received.push({ ...props });
      return <circle class="dot" cx={props.x} cy={props.y} r={4} />;
    });
    const flow = await mountFlow({ defaultNodes: nodes, children: <MiniMap nodeComponent={Dot} position="top-left" width={100} height={100} /> });
    expect(flow.pane.querySelectorAll(".dot").length).toBe(2);
    expect(received[0]).toMatchObject({ id: "a", x: 0, y: 0, width: 100, height: 40, borderRadius: 5, className: "", strokeWidth: 2, shapeRendering: "crispEdges", selected: false });
    expect(received[0]?.color).toBeUndefined();
    expect(received[0]?.onClick).toBeUndefined();
    const svg = query(flow.pane, ".sinflow__minimap-svg");
    expect([svg.getAttribute("width"), svg.getAttribute("height")]).toEqual(["100", "100"]);
    expect(query(flow.pane, ".sinflow__minimap-mask").getAttribute("style")).toBeNull();
    flow.unmount();
  });

  test("reports clicks as flow positions and node clicks as nodes, but not after a pan", async () => {
    const clicks: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      children: (
        <MiniMap<Node>
          pannable
          onClick={(_, position) => clicks.push(`${position.x.toFixed(1)},${position.y.toFixed(1)}`)}
          onNodeClick={(_, node) => clicks.push(`node ${node.id}`)}
        />
      ),
    });
    const svg = query(flow.pane, ".sinflow__minimap-svg");
    click(svg, 150, 75);
    const nodeRect = query(svg, '[data-id="b"]');
    nodeRect.dispatchEvent(pointer("pointerdown", 100, 75));
    up(100, 75);
    click(nodeRect, 100, 75);
    expect(clicks).toEqual(["613.3,300.0", "node b", "400.0,300.0"]);
    svg.dispatchEvent(pointer("pointerdown", 100, 75));
    move(110, 75);
    up(110, 75);
    click(nodeRect, 110, 75);
    expect(clicks.length).toBe(3);
    flow.unmount();
  });

  test("pans the flow when dragged, reports the move, and follows inversePan", async () => {
    const moves: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      onMoveStart: () => moves.push("start"),
      onMove: (_, viewport) => moves.push(`move ${viewport.x.toFixed(2)}`),
      onMoveEnd: () => moves.push("end"),
      children: <MiniMap pannable />,
    });
    const svg = query(flow.pane, ".sinflow__minimap-svg");
    expect(svg.getAttribute("class")).toBe("sinflow__minimap-svg pannable");
    svg.dispatchEvent(pointer("pointerdown", 100, 75));
    move(100, 75);
    move(200, 200, { pointerId: 2 });
    move(110, 75);
    up(300, 300, { pointerId: 2 });
    window.dispatchEvent(pointer("pointercancel", 110, 75));
    move(150, 75);
    expect(flow.flow.getViewport().x).toBeCloseTo(-42.667, 3);
    expect(moves).toEqual(["start", "move -42.67", "end"]);
    svg.dispatchEvent(pointer("pointerdown", 100, 75));
    up(100, 75);
    expect(moves.length).toBe(3);
    svg.dispatchEvent(pointer("pointerdown", 100, 75, { button: 2 }));
    move(150, 75);
    up(150, 75);
    expect(flow.flow.getViewport().x).toBeCloseTo(-42.667, 3);
    flow.unmount();
    const inverse = await mountFlow({ defaultNodes: nodes, children: <MiniMap pannable inversePan /> });
    drag(query(inverse.pane, ".sinflow__minimap-svg"), 100, 75, 10, 0);
    expect(inverse.flow.getViewport().x).toBeCloseTo(42.667, 3);
    inverse.unmount();
    const still = await mountFlow({ defaultNodes: nodes, children: <MiniMap /> });
    drag(query(still.pane, ".sinflow__minimap-svg"), 100, 75, 10, 0);
    expect(still.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    still.unmount();
  });

  test("zooms the flow on wheel when zoomable, and leaves the canvas wheel alone", async () => {
    const moves: string[] = [];
    const flow = await mountFlow({
      defaultNodes: nodes,
      onMoveStart: () => moves.push("start"),
      onMoveEnd: () => moves.push("end"),
      children: <MiniMap zoomable zoomStep={2} />,
    });
    const svg = query(flow.pane, ".sinflow__minimap-svg");
    expect(svg.getAttribute("class")).toBe("sinflow__minimap-svg nowheel");
    const event = wheel(svg, { deltaY: -100 });
    wheel(svg, { deltaY: 1, deltaMode: 1 });
    wheel(svg, { deltaY: -1, deltaMode: 2 });
    expect(event.defaultPrevented).toBe(true);
    expect(flow.flow.getZoom()).toBe(2);
    expect(moves).toEqual(["start"]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(moves).toEqual(["start", "end"]);
    wheel(svg, { deltaY: 100 });
    flow.unmount();
    const plain = await mountFlow({ defaultNodes: nodes, children: <MiniMap /> });
    const passthrough = wheel(query(plain.pane, ".sinflow__minimap-svg"), { deltaY: -100, clientX: 400, clientY: 300 });
    expect(passthrough.defaultPrevented).toBe(true);
    expect(plain.flow.getZoom()).toBeCloseTo(2 ** 0.2, 5);
    plain.unmount();
  });

  test("hides the mask until the pane has a size", async () => {
    const flow = await mountFlow({ defaultNodes: nodes, children: <MiniMap /> });
    expect(flow.pane.querySelector(".sinflow__minimap-mask")).not.toBeNull();
    flow.store.setPaneSize({ width: 0, height: 0 });
    await settle();
    expect(flow.pane.querySelector(".sinflow__minimap-mask")).toBeNull();
    flow.unmount();
  });
});
