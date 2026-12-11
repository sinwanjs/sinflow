import { describe, expect, test } from "bun:test";
import { limitToParent, pointTransform, rectToScreen, resizeAxes, resizeBox, toolbarTransform } from "../../src/overlays/geometry";
import { Position } from "../../src/types/geometry";

const limits = { minWidth: 10, minHeight: 10, maxWidth: 1000, maxHeight: 1000 };
const start = { x: 0, y: 0, width: 100, height: 50 };

describe("toolbar placement", () => {
  test("puts a toolbar outside each side, aligned along it", () => {
    expect(rectToScreen({ x: 10, y: 20, width: 100, height: 40 }, { x: 5, y: -5, zoom: 2 })).toEqual({ x: 25, y: 35, width: 200, height: 80 });
    const rect = { x: 0, y: 0, width: 100, height: 40 };
    expect(toolbarTransform(rect, Position.Top, 10, "center")).toBe("translate(50px,-10px) translate(-50%,-100%)");
    expect(toolbarTransform(rect, Position.Bottom, 10, "start")).toBe("translate(0px,50px) translate(-0%,0)");
    expect(toolbarTransform(rect, Position.Left, 5, "end")).toBe("translate(-5px,40px) translate(-100%,-100%)");
    expect(toolbarTransform(rect, Position.Right, 5, "center")).toBe("translate(105px,20px) translate(0,-50%)");
    expect(pointTransform({ x: 3, y: 4 }, "start", "end")).toBe("translate(3px,4px) translate(-0%,-100%)");
  });
});

describe("resizing", () => {
  test("finds the axes a control moves, limited by its direction", () => {
    expect(resizeAxes("top-left", undefined)).toEqual([-1, -1]);
    expect(resizeAxes("bottom-right", undefined)).toEqual([1, 1]);
    expect(resizeAxes("top", undefined)).toEqual([0, -1]);
    expect(resizeAxes("right", undefined)).toEqual([1, 0]);
    expect(resizeAxes("bottom-left", "horizontal")).toEqual([-1, 0]);
    expect(resizeAxes("top-right", "vertical")).toEqual([0, -1]);
  });

  test("keeps the box inside its parent", () => {
    const box = { x: 20, y: 30, width: 50, height: 40 };
    expect(limitToParent(box, [1, 1], limits, { width: 200, height: 100 })).toEqual({ ...limits, maxWidth: 180, maxHeight: 70 });
    expect(limitToParent(box, [-1, -1], limits, { width: 200, height: 100 })).toEqual({ ...limits, maxWidth: 70, maxHeight: 70 });
    expect(limitToParent(box, [0, 0], { ...limits, maxWidth: 50, maxHeight: 20 }, { width: 200, height: 100 })).toEqual({ ...limits, maxWidth: 50, maxHeight: 20 });
  });

  test("moves the edges of its axes and clamps the size", () => {
    expect(resizeBox(start, { x: 20, y: 10 }, [1, 1], limits, false)).toEqual({ x: 0, y: 0, width: 120, height: 60 });
    expect(resizeBox(start, { x: 20, y: 10 }, [-1, -1], limits, false)).toEqual({ x: 20, y: 10, width: 80, height: 40 });
    expect(resizeBox(start, { x: 500, y: 500 }, [-1, 0], limits, false)).toEqual({ x: 90, y: 0, width: 10, height: 50 });
    expect(resizeBox(start, { x: 5000, y: 0 }, [1, 0], limits, false)).toEqual({ x: 0, y: 0, width: 1000, height: 50 });
    expect(resizeBox(start, { x: 0, y: 0 }, [1, 1], { ...limits, minWidth: 200, maxWidth: 150 }, false).width).toBe(200);
  });

  test("keeps the aspect ratio, led by the axis that changed more", () => {
    expect(resizeBox(start, { x: 100, y: 0 }, [1, 1], limits, true)).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(resizeBox(start, { x: 0, y: 50 }, [1, 1], limits, true)).toEqual({ x: 0, y: 0, width: 200, height: 100 });
    expect(resizeBox(start, { x: 50, y: 0 }, [-1, 0], limits, true)).toEqual({ x: 50, y: 0, width: 50, height: 25 });
    expect(resizeBox(start, { x: 0, y: -25 }, [0, -1], limits, true)).toEqual({ x: 0, y: -25, width: 150, height: 75 });
    expect(resizeBox(start, { x: -500, y: 0 }, [1, 0], { ...limits, minHeight: 20 }, true)).toEqual({ x: 0, y: 0, width: 40, height: 20 });
    expect(resizeBox({ x: 0, y: 0, width: 0, height: 0 }, { x: 30, y: 0 }, [1, 0], limits, true)).toEqual({ x: 0, y: 0, width: 30, height: 30 });
  });
});
