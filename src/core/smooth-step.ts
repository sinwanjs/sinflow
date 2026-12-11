import type { EdgePathResult } from "../types/edges";
import { Position, type XYPosition } from "../types/geometry";
import { getEdgeCenter } from "./edge-center";

/**
 * Ends of a step edge. Sides default to `Bottom` (source) and `Top` (target).
 * `offset` (20) is how far the path runs straight out of each handle,
 * `borderRadius` (5) rounds the corners (0 for square steps), `stepPosition`
 * (0.5) places the middle step between the handles, and `centerX`/`centerY`
 * pin it to a coordinate instead.
 */
export type GetSmoothStepPathParams = {
  sourceX: number;
  sourceY: number;
  sourcePosition?: Position;
  targetX: number;
  targetY: number;
  targetPosition?: Position;
  borderRadius?: number;
  offset?: number;
  stepPosition?: number;
  centerX?: number;
  centerY?: number;
};

type Axis = "x" | "y";

type Route = { points: XYPosition[]; label: XYPosition };

const DIRECTIONS: Readonly<Record<Position, XYPosition>> = {
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
};

function other(axis: Axis): Axis {
  return axis === "x" ? "y" : "x";
}

function distance(a: XYPosition, b: XYPosition): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function same(a: XYPosition, b: XYPosition): boolean {
  return a.x === b.x && a.y === b.y;
}

function midpoint(a: XYPosition, b: XYPosition): XYPosition {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function along(direction: XYPosition, from: XYPosition, to: XYPosition): number {
  return (to.x - from.x) * direction.x + (to.y - from.y) * direction.y;
}

function split(axis: Axis, value: number, sourceGap: XYPosition, targetGap: XYPosition): Route {
  if (axis === "x") {
    return {
      points: [{ x: value, y: sourceGap.y }, { x: value, y: targetGap.y }],
      label: { x: value, y: (sourceGap.y + targetGap.y) / 2 },
    };
  }
  return {
    points: [{ x: sourceGap.x, y: value }, { x: targetGap.x, y: value }],
    label: { x: (sourceGap.x + targetGap.x) / 2, y: value },
  };
}

function facingRoute(
  axis: Axis,
  sourceDir: XYPosition,
  sourceGap: XYPosition,
  targetGap: XYPosition,
  stepPosition: number,
  offset: number,
  center: (axis: Axis) => number | undefined,
): Route {
  if (along(sourceDir, sourceGap, targetGap) >= 0) {
    const value = center(axis) ?? sourceGap[axis] + (targetGap[axis] - sourceGap[axis]) * stepPosition;
    return split(axis, value, sourceGap, targetGap);
  }
  const across = other(axis);
  const middle = (sourceGap[across] + targetGap[across]) / 2;
  const clear = sourceGap[across] === targetGap[across] ? middle + offset : middle;
  return split(across, center(across) ?? clear, sourceGap, targetGap);
}

function cornerRoute(
  axis: Axis,
  sourceDir: XYPosition,
  targetDir: XYPosition,
  sourceGap: XYPosition,
  targetGap: XYPosition,
  offset: number,
): Route {
  const entering = { x: -targetDir.x, y: -targetDir.y };
  const across = other(axis);
  const doublesBack = along(sourceDir, sourceGap, targetGap) < 0 || along(entering, sourceGap, targetGap) < 0;
  if (doublesBack && sourceGap[across] === targetGap[across]) {
    const side = targetDir[across] === 0 ? offset : targetDir[across] * offset;
    return split(across, targetGap[across] + side, sourceGap, targetGap);
  }
  if (doublesBack && sourceGap[axis] === targetGap[axis]) {
    return split(axis, sourceGap[axis] + sourceDir[axis] * offset, sourceGap, targetGap);
  }
  const fits = (corner: XYPosition) =>
    along(sourceDir, sourceGap, corner) >= 0 && along(entering, corner, targetGap) >= 0;
  const straightOn = axis === "x" ? { x: targetGap.x, y: sourceGap.y } : { x: sourceGap.x, y: targetGap.y };
  const turnFirst = axis === "x" ? { x: sourceGap.x, y: targetGap.y } : { x: targetGap.x, y: sourceGap.y };
  const corner = fits(straightOn) ? straightOn : turnFirst;
  const longerFirst = distance(sourceGap, corner) >= distance(corner, targetGap);
  return { points: [corner], label: longerFirst ? midpoint(sourceGap, corner) : midpoint(corner, targetGap) };
}

function withoutRepeats(start: XYPosition, middle: readonly XYPosition[], end: XYPosition): XYPosition[] {
  const kept: XYPosition[] = [];
  let previous = start;
  for (const point of middle) {
    if (same(point, previous)) continue;
    kept.push(point);
    previous = point;
  }
  if (same(previous, end)) kept.pop();
  return kept;
}

function bend(a: XYPosition, b: XYPosition, c: XYPosition, radius: number): string {
  if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) return `L${b.x} ${b.y}`;
  const size = Math.min(distance(a, b) / 2, distance(b, c) / 2, radius);
  if (size <= 0) return `L${b.x} ${b.y}`;
  if (a.y === b.y) {
    const xDir = a.x < c.x ? -1 : 1;
    const yDir = a.y < c.y ? 1 : -1;
    return `L${b.x + size * xDir} ${b.y}Q${b.x} ${b.y} ${b.x} ${b.y + size * yDir}`;
  }
  const xDir = a.x < c.x ? 1 : -1;
  const yDir = a.y < c.y ? -1 : 1;
  return `L${b.x} ${b.y + size * yDir}Q${b.x} ${b.y} ${b.x + size * xDir} ${b.y}`;
}

function toPath(start: XYPosition, middle: readonly XYPosition[], end: XYPosition, radius: number): string {
  let path = `M${start.x} ${start.y}`;
  let previous = start;
  middle.forEach((point, index) => {
    path += bend(previous, point, middle[index + 1] ?? end, radius);
    previous = point;
  });
  return `${path}L${end.x} ${end.y}`;
}

/**
 * An orthogonal path from source to target with rounded corners. It leaves
 * and enters each handle along its side, runs `offset` straight out, then
 * steps once between handles that face each other, or turns one corner
 * otherwise, choosing the corner that never doubles back. When the two
 * stepped-out points share a row or column and a direct line would run back
 * over itself, the path detours `offset` to the side instead. A zero-length
 * edge with both handles on the same side still goes out and back.
 */
export function getSmoothStepPath({
  sourceX,
  sourceY,
  sourcePosition = Position.Bottom,
  targetX,
  targetY,
  targetPosition = Position.Top,
  borderRadius = 5,
  offset = 20,
  stepPosition = 0.5,
  centerX,
  centerY,
}: GetSmoothStepPathParams): EdgePathResult {
  const source = { x: sourceX, y: sourceY };
  const target = { x: targetX, y: targetY };
  const sourceDir = DIRECTIONS[sourcePosition];
  const targetDir = DIRECTIONS[targetPosition];
  const sourceGap = { x: sourceX + sourceDir.x * offset, y: sourceY + sourceDir.y * offset };
  const targetGap = { x: targetX + targetDir.x * offset, y: targetY + targetDir.y * offset };
  const axis: Axis = sourceDir.x !== 0 ? "x" : "y";
  const center = (which: Axis) => (which === "x" ? centerX : centerY);
  const route =
    sourceDir[axis] === -targetDir[axis]
      ? facingRoute(axis, sourceDir, sourceGap, targetGap, stepPosition, offset, center)
      : cornerRoute(axis, sourceDir, targetDir, sourceGap, targetGap, offset);
  const middle = withoutRepeats(source, [sourceGap, ...route.points, targetGap], target);
  const [, , offsetX, offsetY] = getEdgeCenter(sourceX, sourceY, targetX, targetY);
  return [toPath(source, middle, target, borderRadius), route.label.x, route.label.y, offsetX, offsetY];
}
