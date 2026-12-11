import { describe, expect, test } from "bun:test";
import { getBezierPath, getSimpleBezierPath } from "../../src/core/bezier";
import { getEdgeCenter } from "../../src/core/edge-center";
import { getSmoothStepPath } from "../../src/core/smooth-step";
import { getStraightPath } from "../../src/core/straight";
import { Position, type XYPosition } from "../../src/types/geometry";

const SIDES = [Position.Left, Position.Top, Position.Right, Position.Bottom] as const;

const DIRECTION: Record<Position, XYPosition> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};

function linePoints(path: string): XYPosition[] {
  const commands = path.match(/[ML][^ML]+/g) ?? [];
  expect(commands.join("")).toBe(path);
  return commands.map((command) => {
    const [x = Number.NaN, y = Number.NaN] = command.slice(1).trim().split(/[ ,]+/).map(Number);
    return { x, y };
  });
}

function sign(value: number): number {
  return value === 0 ? 0 : Math.sign(value);
}

function segments(points: readonly XYPosition[]): XYPosition[] {
  const result: XYPosition[] = [];
  points.forEach((point, index) => {
    const next = points[index + 1];
    if (!next) return;
    const step = { x: sign(next.x - point.x), y: sign(next.y - point.y) };
    if (step.x !== 0 || step.y !== 0) result.push(step);
  });
  return result;
}

describe("getEdgeCenter", () => {
  test("returns the midpoint and half distances in either direction", () => {
    expect(getEdgeCenter(0, 0, 100, 50)).toEqual([50, 25, 50, 25]);
    expect(getEdgeCenter(100, 50, 0, 0)).toEqual([50, 25, 50, 25]);
  });
});

describe("getStraightPath", () => {
  test("draws a line with the label at the midpoint", () => {
    expect(getStraightPath({ sourceX: 0, sourceY: 0, targetX: 100, targetY: 50 })).toEqual([
      "M0,0 L100,50",
      50,
      25,
      50,
      25,
    ]);
  });
});

describe("getBezierPath", () => {
  test("defaults to a bottom source and a top target", () => {
    expect(getBezierPath({ sourceX: 0, sourceY: 0, targetX: 100, targetY: 200 })).toEqual([
      "M0,0 C0,100 100,100 100,200",
      50,
      100,
      50,
      100,
    ]);
  });

  test("leaves and enters horizontally for right and left handles", () => {
    const [path, labelX, labelY] = getBezierPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: 100,
      targetY: 0,
      targetPosition: Position.Left,
    });
    expect(path).toBe("M0,0 C50,0 50,0 100,0");
    expect([labelX, labelY]).toEqual([50, 0]);
  });

  test("swings out by curvature when the target is behind the handle", () => {
    const [path] = getBezierPath({ sourceX: 0, sourceY: 200, targetX: 0, targetY: 0, curvature: 0.5 });
    const swing = 0.5 * 25 * Math.sqrt(200);
    expect(path).toBe(`M0,200 C0,${200 + swing} 0,${-swing} 0,0`);
  });

  test("swings out on the left and top sides too", () => {
    const [path] = getBezierPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Left,
      targetX: 100,
      targetY: 100,
      targetPosition: Position.Top,
    });
    const swing = 0.25 * 25 * Math.sqrt(100);
    expect(path).toBe(`M0,0 C${-swing},0 100,50 100,100`);
  });
});

describe("getSimpleBezierPath", () => {
  test("puts control points halfway on each handle's axis", () => {
    expect(
      getSimpleBezierPath({
        sourceX: 0,
        sourceY: 0,
        sourcePosition: Position.Right,
        targetX: 100,
        targetY: 50,
        targetPosition: Position.Left,
      }),
    ).toEqual(["M0,0 C50,0 50,50 100,50", 50, 25, 50, 25]);
  });

  test("defaults to vertical control points", () => {
    const [path] = getSimpleBezierPath({ sourceX: 0, sourceY: 0, targetX: 100, targetY: 200 });
    expect(path).toBe("M0,0 C0,100 100,100 100,200");
  });
});

describe("getSmoothStepPath", () => {
  test("steps once between facing handles", () => {
    expect(
      getSmoothStepPath({
        sourceX: 0,
        sourceY: 0,
        sourcePosition: Position.Right,
        targetX: 200,
        targetY: 100,
        targetPosition: Position.Left,
        borderRadius: 0,
      }),
    ).toEqual(["M0 0L20 0L100 0L100 100L180 100L200 100", 100, 50, 100, 50]);
  });

  test("loops around when the target is behind a facing source", () => {
    const [path, labelX, labelY] = getSmoothStepPath({
      sourceX: 200,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: 0,
      targetY: 100,
      targetPosition: Position.Left,
      borderRadius: 0,
    });
    expect(path).toBe("M200 0L220 0L220 50L-20 50L-20 100L0 100");
    expect([labelX, labelY]).toEqual([100, 50]);
  });

  test("keeps a level loop-around off its own line", () => {
    const [path] = getSmoothStepPath({
      sourceX: 200,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: 0,
      targetY: 0,
      targetPosition: Position.Left,
      borderRadius: 0,
    });
    expect(path).toBe("M200 0L220 0L220 20L-20 20L-20 0L0 0");
  });

  test("turns one corner for perpendicular handles and labels the longer leg", () => {
    expect(
      getSmoothStepPath({
        sourceX: 0,
        sourceY: 0,
        sourcePosition: Position.Right,
        targetX: 200,
        targetY: 100,
        targetPosition: Position.Top,
        borderRadius: 0,
      }),
    ).toEqual(["M0 0L20 0L200 0L200 80L200 100", 110, 0, 100, 50]);
  });

  test("labels the second leg when it is the longer one", () => {
    const [, labelX, labelY] = getSmoothStepPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: 30,
      targetY: 300,
      targetPosition: Position.Top,
      borderRadius: 0,
    });
    expect([labelX, labelY]).toEqual([30, 140]);
  });

  test("turns first when going straight on would double back", () => {
    const [path] = getSmoothStepPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: -5,
      targetY: 50,
      targetPosition: Position.Right,
      borderRadius: 0,
    });
    expect(path).toBe("M0 0L20 0L20 50L15 50L-5 50");
  });

  test("detours around a level target on the same side", () => {
    const [path] = getSmoothStepPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: 200,
      targetY: 0,
      targetPosition: Position.Right,
      borderRadius: 0,
    });
    expect(path).toBe("M0 0L20 0L20 20L220 20L220 0L200 0");
  });

  test("places the step with stepPosition or pins it with centerX and centerY", () => {
    const base = {
      sourceX: 0,
      sourceY: 0,
      targetX: 200,
      targetY: 100,
      borderRadius: 0,
    };
    const horizontal = { ...base, sourcePosition: Position.Right, targetPosition: Position.Left };
    expect(getSmoothStepPath({ ...horizontal, stepPosition: 0.25 })[0]).toBe("M0 0L20 0L60 0L60 100L180 100L200 100");
    expect(getSmoothStepPath({ ...horizontal, centerX: 150 })[0]).toBe("M0 0L20 0L150 0L150 100L180 100L200 100");
    expect(getSmoothStepPath({ ...base, centerY: 70 })[0]).toBe("M0 0L0 20L0 70L200 70L200 80L200 100");
    expect(
      getSmoothStepPath({ ...horizontal, sourceX: 300, centerY: -40 })[0],
    ).toBe("M300 0L320 0L320 -40L180 -40L180 100L200 100");
  });

  test("rounds corners with borderRadius, never more than half a leg", () => {
    const [path] = getSmoothStepPath({ sourceX: 0, sourceY: 0, targetX: 100, targetY: 200 });
    expect(path).toBe("M0 0L0 20L0 95Q0 100 5 100L95 100Q100 100 100 105L100 180L100 200");
    const [tight] = getSmoothStepPath({ sourceX: 0, sourceY: 0, targetX: 4, targetY: 200, borderRadius: 50 });
    expect(tight).toBe("M0 0L0 20L0 98Q0 100 2 100L2 100Q4 100 4 102L4 180L4 200");
  });

  test("rounds corners turning left and upward", () => {
    const [path] = getSmoothStepPath({
      sourceX: 100,
      sourceY: 200,
      sourcePosition: Position.Top,
      targetX: 0,
      targetY: 0,
      targetPosition: Position.Bottom,
    });
    expect(path).toBe("M100 200L100 180L100 105Q100 100 95 100L5 100Q0 100 0 95L0 20L0 0");
  });

  test("detours when the stepped-out points share the source's axis", () => {
    const [path] = getSmoothStepPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Left,
      targetX: -20,
      targetY: -5,
      targetPosition: Position.Top,
      borderRadius: 0,
    });
    expect(path).toBe("M0 0L-20 0L-40 0L-40 -25L-20 -25L-20 -5");
  });

  test("goes out and back for a zero-length edge with both handles on one side", () => {
    const [path] = getSmoothStepPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Left,
      targetX: 0,
      targetY: 0,
      targetPosition: Position.Left,
      borderRadius: 0,
    });
    expect(path).toBe("M0 0L-20 0L0 0");
  });

  test("drops repeated points when offset is 0", () => {
    expect(
      getSmoothStepPath({
        sourceX: 0,
        sourceY: 0,
        sourcePosition: Position.Right,
        targetX: 200,
        targetY: 0,
        targetPosition: Position.Left,
        offset: 0,
      })[0],
    ).toBe("M0 0L100 0L200 0");
  });

  test("for every pair of sides, runs orthogonally, leaves and enters along the sides, and never doubles back", () => {
    const spots = [-200, -20, -5, 0, 5, 20, 200];
    let checked = 0;
    for (const sourcePosition of SIDES) {
      for (const targetPosition of SIDES) {
        for (const targetX of spots) {
          for (const targetY of spots) {
            if (targetX === 0 && targetY === 0 && sourcePosition === targetPosition) continue;
            const [path] = getSmoothStepPath({
              sourceX: 0,
              sourceY: 0,
              sourcePosition,
              targetX,
              targetY,
              targetPosition,
              borderRadius: 0,
            });
            const points = linePoints(path);
            expect(points[0]).toEqual({ x: 0, y: 0 });
            expect(points.at(-1)).toEqual({ x: targetX, y: targetY });
            const steps = segments(points);
            for (const step of steps) expect(Math.abs(step.x) + Math.abs(step.y)).toBe(1);
            expect(steps[0]).toEqual(DIRECTION[sourcePosition]);
            const entering = DIRECTION[targetPosition];
            expect(steps.at(-1)).toEqual({ x: -entering.x || 0, y: -entering.y || 0 });
            steps.forEach((step, index) => {
              const next = steps[index + 1];
              if (next) expect(step.x === -next.x && step.y === -next.y).toBe(false);
            });
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBe(16 * spots.length * spots.length - SIDES.length);
  });
});
