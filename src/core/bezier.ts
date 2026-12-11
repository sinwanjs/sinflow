import type { EdgePathResult } from "../types/edges";
import { Position, type XYPosition } from "../types/geometry";

/** Ends of a bezier edge. Sides default to `Bottom` (source) and `Top` (target); `curvature` to `0.25`. */
export type GetBezierPathParams = {
  sourceX: number;
  sourceY: number;
  sourcePosition?: Position;
  targetX: number;
  targetY: number;
  targetPosition?: Position;
  curvature?: number;
};

/** Ends of a simple bezier edge. Sides default to `Bottom` (source) and `Top` (target). */
export type GetSimpleBezierPathParams = Omit<GetBezierPathParams, "curvature">;

function controlOffset(distance: number, curvature: number): number {
  return distance >= 0 ? 0.5 * distance : curvature * 25 * Math.sqrt(-distance);
}

function curvedControl(side: Position, x1: number, y1: number, x2: number, y2: number, curvature: number): XYPosition {
  switch (side) {
    case Position.Left:
      return { x: x1 - controlOffset(x1 - x2, curvature), y: y1 };
    case Position.Right:
      return { x: x1 + controlOffset(x2 - x1, curvature), y: y1 };
    case Position.Top:
      return { x: x1, y: y1 - controlOffset(y1 - y2, curvature) };
    case Position.Bottom:
      return { x: x1, y: y1 + controlOffset(y2 - y1, curvature) };
  }
}

function halfwayControl(side: Position, x1: number, y1: number, x2: number, y2: number): XYPosition {
  return side === Position.Left || side === Position.Right ? { x: (x1 + x2) / 2, y: y1 } : { x: x1, y: (y1 + y2) / 2 };
}

function cubicResult(
  sourceX: number,
  sourceY: number,
  sourceControl: XYPosition,
  targetControl: XYPosition,
  targetX: number,
  targetY: number,
): EdgePathResult {
  const labelX = sourceX * 0.125 + sourceControl.x * 0.375 + targetControl.x * 0.375 + targetX * 0.125;
  const labelY = sourceY * 0.125 + sourceControl.y * 0.375 + targetControl.y * 0.375 + targetY * 0.125;
  const path = `M${sourceX},${sourceY} C${sourceControl.x},${sourceControl.y} ${targetControl.x},${targetControl.y} ${targetX},${targetY}`;
  return [path, labelX, labelY, Math.abs(labelX - sourceX), Math.abs(labelY - sourceY)];
}

/**
 * A cubic bezier from source to target that leaves and enters each handle
 * along its side. When the target lies behind the source's side, `curvature`
 * sets how wide the curve swings out. The label sits at the curve's midpoint.
 */
export function getBezierPath({
  sourceX,
  sourceY,
  sourcePosition = Position.Bottom,
  targetX,
  targetY,
  targetPosition = Position.Top,
  curvature = 0.25,
}: GetBezierPathParams): EdgePathResult {
  const sourceControl = curvedControl(sourcePosition, sourceX, sourceY, targetX, targetY, curvature);
  const targetControl = curvedControl(targetPosition, targetX, targetY, sourceX, sourceY, curvature);
  return cubicResult(sourceX, sourceY, sourceControl, targetControl, targetX, targetY);
}

/**
 * A cubic bezier whose control points sit halfway between the ends, on each
 * handle's axis. Flatter than `getBezierPath`, with no swing behind a handle.
 */
export function getSimpleBezierPath({
  sourceX,
  sourceY,
  sourcePosition = Position.Bottom,
  targetX,
  targetY,
  targetPosition = Position.Top,
}: GetSimpleBezierPathParams): EdgePathResult {
  const sourceControl = halfwayControl(sourcePosition, sourceX, sourceY, targetX, targetY);
  const targetControl = halfwayControl(targetPosition, targetX, targetY, sourceX, sourceY);
  return cubicResult(sourceX, sourceY, sourceControl, targetControl, targetX, targetY);
}
