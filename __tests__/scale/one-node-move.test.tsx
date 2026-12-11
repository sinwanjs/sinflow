import { afterEach, beforeEach, expect, test } from "bun:test";
import { flushSync } from "sinwan/reactivity";
import { setupDom, teardownDom } from "../helpers";
import { mountFlow, settle } from "../interaction/harness";
import { standardLayout } from "../layout";
import { grid } from "./grid";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

function owner(target: globalThis.Node): string {
  const element = target instanceof Element ? target : target.parentElement;
  const node = element?.closest(".sinflow__node");
  if (node) return `node:${node.getAttribute("data-id")}`;
  const layer = element?.closest(".sinflow__edge-layer");
  if (layer) return `edge:${layer.querySelector(".sinflow__edge")?.getAttribute("data-id")}`;
  return element?.getAttribute("class") ?? "?";
}

test("moving one of 1,000 nodes changes only that node and its two edges in the DOM", async () => {
  const { nodes, edges } = grid(1000);
  const flow = await mountFlow({ defaultNodes: nodes, defaultEdges: edges });
  await settle();
  expect(flow.pane.querySelectorAll(".sinflow__node").length).toBe(1000);
  expect(flow.pane.querySelectorAll(".sinflow__edge-layer").length).toBe(999);
  const node500 = flow.node("n500");
  const touched = new Set<string>();
  const observer = new MutationObserver((records) => {
    for (const record of records) touched.add(owner(record.target));
  });
  observer.observe(flow.pane, { subtree: true, attributes: true, childList: true, characterData: true });
  flow.store.triggerNodeChanges([{ type: "position", id: "n500", position: { x: 1234, y: 567 } }]);
  flushSync();
  await settle();
  observer.disconnect();
  expect([...touched].sort()).toEqual(["edge:e499", "edge:e500", "node:n500"]);
  expect(flow.node("n500")).toBe(node500);
  flow.unmount();
}, 30_000);
