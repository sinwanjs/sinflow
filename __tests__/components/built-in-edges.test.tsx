import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Edge } from "../../src/types/edges";
import { setupDom, teardownDom } from "../helpers";
import { box, mountFlow, settle } from "../interaction/harness";
import { standardLayout } from "../layout";

beforeEach(() => {
  setupDom();
  standardLayout();
  const prototype: object = Object.getPrototypeOf(document.createElementNS("http://www.w3.org/2000/svg", "text"));
  Object.defineProperty(prototype, "getBBox", { configurable: true, value: () => new DOMRect(0, 0, 30, 10) });
});

afterEach(async () => {
  await teardownDom();
});

const TYPES = ["default", "simplebezier", "straight", "smoothstep", "step"] as const;

const labelled = (type: (typeof TYPES)[number], index: number): Edge => ({
  id: type,
  type,
  source: `s${index}`,
  target: `t${index}`,
  label: `${type} label`,
  labelStyle: "fill:red",
  labelShowBg: true,
  labelBgStyle: "fill:yellow",
  labelBgPadding: [6, 3],
  labelBgBorderRadius: 5,
  markerStart: "start-marker",
  markerEnd: { type: "arrowclosed" },
  interactionWidth: index === 0 ? 0 : 12,
  class: `edge-${type}`,
  style: "stroke:blue",
});

describe("built-in edges in one file", () => {
  test("every type draws its path, hit area, markers and a styled label background, and follows prop changes", async () => {
    const flow = await mountFlow({
      defaultNodes: TYPES.flatMap((_, index) => [box(`s${index}`, 0, index * 100), box(`t${index}`, 300, index * 100 + 40)]),
      defaultEdges: TYPES.map(labelled),
    });
    await settle();
    for (const [index, type] of TYPES.entries()) {
      const edge = flow.edge(type);
      const path = edge.querySelector(".sinflow__edge-path");
      expect(path?.getAttribute("class")).toBe(`sinflow__edge-path edge-${type}`);
      expect(path?.getAttribute("d")?.startsWith("M")).toBe(true);
      expect(path?.getAttribute("marker-start")).toBe("url(#start-marker)");
      expect(path?.getAttribute("marker-end")?.startsWith(`url(#${flow.store.id}__arrowclosed`)).toBe(true);
      expect(path?.getAttribute("style")?.replace(/\s/g, "")).toBe("stroke:blue;");
      const hit = edge.querySelector(".sinflow__edge-interaction");
      expect(hit === null ? null : hit.getAttribute("stroke-width")).toBe(index === 0 ? null : "12");
      expect(edge.querySelector("text")?.textContent).toBe(`${type} label`);
      const background = edge.querySelector("rect");
      expect([background?.getAttribute("width"), background?.getAttribute("height"), background?.getAttribute("rx")]).toEqual(["42", "16", "5"]);
      expect(background?.getAttribute("style")?.replace(/\s/g, "")).toBe("fill:yellow;");
    }
    flow.flow.updateEdge("straight", { label: "renamed", labelStyle: "fill:green", labelBgPadding: [1, 1], labelBgBorderRadius: 0, labelShowBg: false });
    await settle();
    const straight = flow.edge("straight");
    expect(straight.querySelector("text")?.textContent).toBe("renamed");
    expect(straight.querySelector("rect")).toBeNull();
    flow.flow.updateEdge("straight", { label: "" });
    await settle();
    expect(flow.edge("straight").querySelector("text")).toBeNull();
    flow.unmount();
  });
});
