import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { SinFlow } from "../../src/components/sin-flow";
import { applyDomAttributes } from "../../src/components/dom-attributes";
import { arrowStep } from "../../src/interaction/keys";
import { MiniMap } from "../../src/plugins/minimap";
import { DEFAULT_ARIA_LABEL_CONFIG, withAriaLabelDefaults } from "../../src/store/aria-labels";
import type { Node } from "../../src/types/nodes";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout, stubLayout } from "../layout";
import { box, down, mountFlow, settle, up } from "./harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

type KeyInit = { shiftKey?: boolean; metaKey?: boolean };

function press(target: Element, key: string, init: KeyInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

const selectedIds = (nodes: readonly Node[]) => nodes.filter((node) => node.selected).map((node) => node.id);

describe("helpers", () => {
  test("arrowStep names each arrow and ignores other keys", () => {
    expect(arrowStep("ArrowUp")).toEqual({ direction: "up", x: 0, y: -1 });
    expect(arrowStep("ArrowDown")).toEqual({ direction: "down", x: 0, y: 1 });
    expect(arrowStep("ArrowLeft")).toEqual({ direction: "left", x: -1, y: 0 });
    expect(arrowStep("ArrowRight")).toEqual({ direction: "right", x: 1, y: 0 });
    expect(arrowStep("a")).toBeNull();
  });

  test("withAriaLabelDefaults keeps a default for every key left out or undefined", () => {
    const config = withAriaLabelDefaults({ "minimap.ariaLabel": "Übersicht", "handle.ariaLabel": undefined });
    expect(config["minimap.ariaLabel"]).toBe("Übersicht");
    expect(config["handle.ariaLabel"]).toBe("Handle");
    expect(withAriaLabelDefaults(undefined)).toEqual(DEFAULT_ARIA_LABEL_CONFIG);
    expect(DEFAULT_ARIA_LABEL_CONFIG["node.a11yDescription.ariaLiveMessage"]({ direction: "left", x: 1, y: -2 })).toBe(
      "Moved selected node left. New position, x: 1, y: -2",
    );
  });

  test("applyDomAttributes sets, replaces and removes attributes and skips the renderer's own", () => {
    const element = document.createElement("div");
    element.setAttribute("class", "mine");
    let applied = applyDomAttributes(element, { "aria-roledescription": "card", "data-step": 2, hidden: true, class: "x", "Data-Id": "y", skip: undefined }, new Set());
    expect([element.getAttribute("aria-roledescription"), element.getAttribute("data-step"), element.getAttribute("hidden"), element.getAttribute("class")]).toEqual([
      "card",
      "2",
      "true",
      "mine",
    ]);
    expect(element.hasAttribute("skip")).toBe(false);
    applied = applyDomAttributes(element, { "data-step": 3 }, applied);
    expect([element.getAttribute("data-step"), element.hasAttribute("aria-roledescription"), element.hasAttribute("hidden")]).toEqual(["3", false, false]);
    expect(applyDomAttributes(element, undefined, applied).size).toBe(0);
    expect(element.hasAttribute("data-step")).toBe(false);
  });
});

describe("focusable nodes and edges", () => {
  test("carry tabindex, role, descriptions, labels and domAttributes, live", async () => {
    const flow = await mountFlow({
      defaultNodes: [
        box("a", 0, 0, { ariaLabel: "Start" }),
        box("b", 200, 0, { focusable: false, ariaRole: "listitem" }),
        box("c", 400, 0),
      ],
      defaultEdges: [
        { id: "ab", source: "a", target: "b" },
        { id: "bc", source: "b", target: "c", focusable: false, ariaLabel: "Link", ariaRole: "presentation", domAttributes: { "data-kind": "link" } },
      ],
    });
    const a = flow.node("a");
    expect([a.getAttribute("tabindex"), a.getAttribute("role"), a.getAttribute("aria-roledescription"), a.getAttribute("aria-label")]).toEqual(["0", "group", "node", "Start"]);
    expect(a.getAttribute("aria-describedby")).toBe(`${flow.store.id}-node-desc`);
    const b = flow.node("b");
    expect([b.hasAttribute("tabindex"), b.getAttribute("role"), b.hasAttribute("aria-describedby"), b.hasAttribute("aria-label")]).toEqual([false, "listitem", false, false]);
    expect(flow.node("c").getAttribute("role")).toBe("group");
    const ab = flow.edge("ab");
    expect([ab.getAttribute("tabindex"), ab.getAttribute("role"), ab.getAttribute("aria-roledescription"), ab.getAttribute("aria-label")]).toEqual([
      "0",
      "group",
      "edge",
      "Edge from a to b",
    ]);
    expect(ab.getAttribute("aria-describedby")).toBe(`${flow.store.id}-edge-desc`);
    const bc = flow.edge("bc");
    expect([bc.hasAttribute("tabindex"), bc.getAttribute("role"), bc.getAttribute("aria-label"), bc.getAttribute("data-kind")]).toEqual([false, "presentation", "Link", "link"]);

    flow.flow.updateNode("c", { domAttributes: { "data-testid": "first" } });
    await settle();
    expect(flow.node("c").getAttribute("data-testid")).toBe("first");
    flow.flow.updateNode("c", { domAttributes: { "aria-roledescription": "step" } });
    await settle();
    expect([flow.node("c").hasAttribute("data-testid"), flow.node("c").getAttribute("aria-roledescription")]).toEqual([false, "step"]);
    flow.flow.updateEdge("bc", { domAttributes: undefined });
    flow.flow.updateEdge("ab", { domAttributes: { tabindex: -1 } });
    await settle();
    expect([flow.edge("bc").hasAttribute("data-kind"), flow.edge("ab").getAttribute("tabindex")]).toEqual([false, "-1"]);
    flow.flow.updateEdge("ab", { domAttributes: {} });
    await settle();
    expect(flow.edge("ab").getAttribute("tabindex")).toBe("0");
    flow.unmount();
  });

  test("nodesFocusable and edgesFocusable set the default, a node's focusable wins", async () => {
    const flow = await mountFlow({
      nodesFocusable: false,
      edgesFocusable: false,
      defaultNodes: [box("a", 0, 0), box("b", 200, 0, { focusable: true })],
      defaultEdges: [{ id: "ab", source: "a", target: "b" }, { id: "ba", source: "b", target: "a", focusable: true }],
    });
    expect([flow.node("a").hasAttribute("tabindex"), flow.node("a").hasAttribute("role"), flow.node("b").getAttribute("tabindex")]).toEqual([false, false, "0"]);
    expect([flow.edge("ab").hasAttribute("tabindex"), flow.edge("ab").getAttribute("role"), flow.edge("ba").getAttribute("tabindex")]).toEqual([false, "img", "0"]);
    flow.unmount();
  });

  test("the flow describes nodes and edges in the configured words, live with disableKeyboardA11y", async () => {
    const disabled = signal(false);
    const host = document.createElement("div");
    document.body.append(host);
    const app = mount(
      cc(() => (
        <SinFlow
          disableKeyboardA11y={disabled.value}
          ariaLabelConfig={{ "edge.a11yDescription.default": "Kante", "minimap.ariaLabel": "Karte", "handle.ariaLabel": "Griff" }}
          defaultNodes={[box("a", 0, 0)]}
        >
          <MiniMap />
        </SinFlow>
      )),
      host,
    );
    await settle();
    const text = (suffix: string) => host.querySelector(`[id$="-${suffix}"]`)?.textContent?.trim();
    expect(text("node-desc")).toBe(DEFAULT_ARIA_LABEL_CONFIG["node.a11yDescription.default"]);
    expect(text("edge-desc")).toBe("Kante");
    expect(host.querySelector(".sinflow__minimap-svg")?.getAttribute("aria-label")).toBe("Karte");
    expect(host.querySelector(".sinflow__handle")?.getAttribute("aria-label")).toBe("Griff");
    expect(host.querySelector("[aria-live]")?.getAttribute("aria-live")).toBe("assertive");
    disabled.value = true;
    await settle();
    expect(text("node-desc")).toBe(DEFAULT_ARIA_LABEL_CONFIG["node.a11yDescription.keyboardDisabled"]);
    app.unmount();
  });
});

describe("keyboard selection", () => {
  test("Enter and Space select the focused node alone, Escape deselects it, the multi key toggles", async () => {
    const flow = await mountFlow({
      multiSelectionKeyCode: "Meta",
      defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 200, 0), box("c", 400, 0, { selectable: false })],
    });
    const enter = press(flow.node("b"), "Enter");
    await settle();
    expect(enter.defaultPrevented).toBe(true);
    expect(selectedIds(flow.flow.getNodes())).toEqual(["b"]);
    press(flow.node("b"), " ");
    await settle();
    expect(selectedIds(flow.flow.getNodes())).toEqual(["b"]);
    press(flow.node("a"), " ", { metaKey: true });
    await settle();
    expect(selectedIds(flow.flow.getNodes())).toEqual(["a", "b"]);
    press(flow.node("a"), "Enter", { metaKey: true });
    await settle();
    expect(selectedIds(flow.flow.getNodes())).toEqual(["b"]);
    press(flow.node("b"), "Escape");
    press(flow.node("a"), "Escape");
    await settle();
    expect(selectedIds(flow.flow.getNodes())).toEqual([]);
    const ignored = press(flow.node("c"), "Enter");
    await settle();
    expect([ignored.defaultPrevented, selectedIds(flow.flow.getNodes())]).toEqual([false, []]);
    press(flow.node("a").querySelector(".sinflow__handle") ?? flow.pane, "Enter");
    press(flow.node("a"), "x");
    await settle();
    expect(selectedIds(flow.flow.getNodes())).toEqual([]);
    flow.unmount();
  });

  test("edges answer the same keys; nothing answers while disableKeyboardA11y or locked", async () => {
    const flow = await mountFlow({
      multiSelectionKeyCode: "Meta",
      defaultNodes: [box("a", 0, 0), box("b", 200, 0, { selected: true })],
      defaultEdges: [{ id: "ab", source: "a", target: "b" }, { id: "ba", source: "b", target: "a", selectable: false }],
    });
    const edgeSelected = () => flow.flow.getEdges().filter((edge) => edge.selected).map((edge) => edge.id);
    press(flow.edge("ab"), "Enter");
    await settle();
    expect([edgeSelected(), selectedIds(flow.flow.getNodes())]).toEqual([["ab"], []]);
    press(flow.edge("ab"), " ");
    press(flow.edge("ab"), "Enter", { metaKey: true });
    await settle();
    expect(edgeSelected()).toEqual([]);
    press(flow.edge("ab"), " ", { metaKey: true });
    await settle();
    expect(edgeSelected()).toEqual(["ab"]);
    press(flow.edge("ab"), "Escape");
    press(flow.edge("ab"), "Escape");
    press(flow.edge("ba"), "Enter");
    press(flow.edge("ab"), "ArrowLeft");
    await settle();
    expect(edgeSelected()).toEqual([]);
    const enable = flow.store.bind({ disableKeyboardA11y: true });
    await settle();
    press(flow.edge("ab"), "Enter");
    press(flow.node("a"), "Enter");
    await settle();
    expect([edgeSelected(), selectedIds(flow.flow.getNodes())]).toEqual([[], []]);
    enable();
    flow.store.setInteractive(false);
    await settle();
    press(flow.node("a"), "Enter");
    await settle();
    expect(selectedIds(flow.flow.getNodes())).toEqual([]);
    flow.unmount();
  });
});

describe("keyboard moves", () => {
  test("arrows move every selected node by 5, Shift by 20, and the move is announced", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("a", 0, 0, { selected: true }), box("b", 200, 0, { selected: true }), box("c", 400, 0), box("d", 600, 0, { selected: true, draggable: false })],
    });
    const event = press(flow.node("a"), "ArrowRight");
    await settle();
    expect(event.defaultPrevented).toBe(true);
    expect(flow.flow.getNodes().map((node) => node.position)).toEqual([
      { x: 5, y: 0 },
      { x: 205, y: 0 },
      { x: 400, y: 0 },
      { x: 600, y: 0 },
    ]);
    expect(flow.pane.querySelector("[aria-live]")?.textContent?.trim()).toBe("Moved selected node right. New position, x: 5, y: 0");
    press(flow.node("b"), "ArrowUp", { shiftKey: true });
    press(flow.node("a"), "ArrowLeft");
    press(flow.node("a"), "ArrowDown");
    await settle();
    expect(flow.flow.getNode("a")?.position).toEqual({ x: 0, y: -15 });
    expect(flow.store.ariaLiveMessage()).toBe("Moved selected node down. New position, x: 0, y: -15");
    const unselected = press(flow.node("c"), "ArrowRight");
    const fixed = press(flow.node("d"), "ArrowRight");
    await settle();
    expect([unselected.defaultPrevented, fixed.defaultPrevented, flow.flow.getNode("c")?.position.x]).toEqual([false, false, 400]);
    flow.unmount();
  });

  test("moves snap to the grid, stay in their extent, move children with their parent and use the configured message", async () => {
    stubLayout({
      size: (element) => {
        if (element.classList.contains("sinflow__node")) return element.dataset.id === "p" ? { width: 300, height: 200 } : { width: 100, height: 40 };
        if (element.classList.contains("sinflow")) return { width: 800, height: 600 };
        return null;
      },
      box: () => null,
    });
    const flow = await mountFlow({
      snapToGrid: true,
      snapGrid: [20, 10],
      ariaLabelConfig: { "node.a11yDescription.ariaLiveMessage": ({ direction, x, y }) => `${direction} ${x} ${y}` },
      defaultNodes: [
        box("p", 3, 0, { selected: true }),
        box("child", 10, 10, { parentId: "p", selected: true, extent: "parent" }),
        box("free", 500, 0),
      ],
    });
    press(flow.node("p"), "ArrowRight");
    await settle();
    expect([flow.flow.getNode("p")?.position, flow.flow.getNode("child")?.position]).toEqual([{ x: 20, y: 0 }, { x: 10, y: 10 }]);
    press(flow.node("child"), "ArrowDown", { shiftKey: true });
    await settle();
    expect(flow.store.ariaLiveMessage()).toBe("down 10 10");
    flow.flow.setNodes((nodes) => nodes.map((node) => ({ ...node, selected: node.id === "child" })));
    await settle();
    for (let step = 0; step < 30; step += 1) press(flow.node("child"), "ArrowRight", { shiftKey: true });
    await settle();
    expect(flow.flow.getNode("child")?.position).toEqual({ x: 200, y: 10 });
    expect(flow.store.ariaLiveMessage()).toBe("right 200 10");
    flow.unmount();
  });

  test("a move of nodes that left the store announces nothing", async () => {
    const flow = await mountFlow({ defaultNodes: [box("a", 0, 0, { selected: true })] });
    const element = flow.node("a");
    flow.store.syncNodes([]);
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    flow.pane.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(flow.store.ariaLiveMessage()).toBe("");
    flow.unmount();
  });
});

describe("autoPanOnNodeFocus", () => {
  test("centers a node focused from the keyboard when it is not fully in view", async () => {
    const flow = await mountFlow({
      defaultNodes: [box("near", 10, 10), box("far", 2000, 1000)],
    });
    const focus = (id: string) => flow.node(id).dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    focus("near");
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    focus("far");
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: -1650, y: -720, zoom: 1 });
    await flow.flow.setViewport({ x: 0, y: 0, zoom: 1 });
    down(flow.node("near"), 20, 20);
    up(20, 20);
    focus("far");
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    flow.store.bind({ autoPanOnNodeFocus: false });
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    focus("far");
    flow.pane.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    flow.store.syncNodes([]);
    flow.pane.querySelector(".plugin")?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    flow.unmount();
  });
});
