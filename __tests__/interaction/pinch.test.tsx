import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { setupDom, teardownDom } from "../helpers";
import { standardLayout } from "../layout";
import { box, mountFlow, settle } from "./harness";

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

function touch(type: string, x: number, y: number, pointerId: number): PointerEvent {
  return new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId, pointerType: "touch", button: 0 });
}

const touchDown = (target: Element, x: number, y: number, id: number) => target.dispatchEvent(touch("pointerdown", x, y, id));
const touchMove = (x: number, y: number, id: number) => window.dispatchEvent(touch("pointermove", x, y, id));
const touchUp = (x: number, y: number, id: number, type = "pointerup") => window.dispatchEvent(touch(type, x, y, id));

function moves(log: string[]) {
  return {
    onMoveStart: () => log.push("start"),
    onMove: () => log.push("move"),
    onMoveEnd: () => log.push("end"),
  };
}

describe("touch pinch zoom", () => {
  test("two fingers zoom around their midpoint and pan with it; lifting one ends the pinch", async () => {
    const log: string[] = [];
    const flow = await mountFlow({ ...moves(log), maxZoom: 4, defaultNodes: [box("a", 0, 0)] });
    touchDown(flow.pane, 350, 300, 1);
    touchDown(flow.pane, 450, 300, 2);
    touchMove(300, 300, 1);
    touchMove(500, 300, 2);
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: -400, y: -300, zoom: 2 });
    touchMove(310, 300, 1);
    touchMove(510, 300, 2);
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: -390, y: -300, zoom: 2 });
    touchUp(510, 300, 2);
    touchMove(0, 0, 1);
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: -390, y: -300, zoom: 2 });
    expect(log).toEqual(["start", "move", "move", "move", "move", "end"]);
    touchUp(0, 0, 1);
    touchMove(0, 0, 1);
    expect(log.length).toBe(6);
    flow.unmount();
  });

  test("a second finger takes over a one-finger pan without a pane click, and zoom stays in its limits", async () => {
    const log: string[] = [];
    const flow = await mountFlow({ ...moves(log), defaultNodes: [box("a", 0, 0, { selected: true })] });
    touchDown(flow.pane, 400, 300, 1);
    touchMove(420, 300, 1);
    await settle();
    expect(flow.flow.getViewport()).toEqual({ x: 20, y: 0, zoom: 1 });
    touchDown(flow.pane, 420, 300, 2);
    touchDown(flow.pane, 600, 300, 3);
    touchMove(420, 400, 2);
    touchMove(420, 900, 2);
    await settle();
    expect(flow.flow.getViewport().zoom).toBe(2);
    touchUp(420, 900, 2, "pointercancel");
    touchUp(420, 300, 1);
    touchUp(600, 300, 3);
    await settle();
    expect(log).toEqual(["start", "move", "end", "start", "move", "move", "end"]);
    expect(flow.flow.getNode("a")?.selected).toBe(true);
    flow.unmount();
  });

  test("no pinch during a node drag, with zoomOnPinch off, or without movement", async () => {
    const log: string[] = [];
    const flow = await mountFlow({ ...moves(log), defaultNodes: [box("a", 0, 0)] });
    touchDown(flow.node("a"), 10, 10, 1);
    touchDown(flow.pane, 400, 300, 2);
    touchMove(500, 300, 2);
    touchMove(30, 10, 1);
    touchUp(30, 10, 1);
    touchUp(500, 300, 2);
    await settle();
    expect(flow.flow.getViewport().zoom).toBe(1);
    expect(flow.flow.getNode("a")?.position).toEqual({ x: 20, y: 0 });
    touchDown(flow.pane, 300, 300, 4);
    touchDown(flow.pane, 400, 300, 5);
    touchUp(400, 300, 5);
    touchUp(300, 300, 4);
    expect(log).toEqual([]);
    flow.unmount();

    const off = await mountFlow({ zoomOnPinch: false, defaultNodes: [] });
    touchDown(off.pane, 300, 300, 1);
    touchDown(off.pane, 400, 300, 2);
    touchMove(500, 300, 2);
    await settle();
    expect(off.flow.getViewport().zoom).toBe(1);
    touchUp(500, 300, 2);
    touchUp(300, 300, 1);
    off.unmount();
  });

  test("unmounting during a pinch stops listening", async () => {
    const flow = await mountFlow({ defaultNodes: [] });
    touchDown(flow.pane, 300, 300, 1);
    touchDown(flow.pane, 400, 300, 2);
    flow.unmount();
    touchMove(600, 300, 2);
    expect(flow.store.viewport().zoom).toBe(1);
  });
});
