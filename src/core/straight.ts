import type { EdgePathResult } from "../types/edges";
import { getEdgeCenter } from "./edge-center";

/** Ends of a straight edge. */
export type GetStraightPathParams = {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
};

/** A straight line from source to target, with the label at its midpoint. */
export function getStraightPath({ sourceX, sourceY, targetX, targetY }: GetStraightPathParams): EdgePathResult {
  const [labelX, labelY, offsetX, offsetY] = getEdgeCenter(sourceX, sourceY, targetX, targetY);
  return [`M${sourceX},${sourceY} L${targetX},${targetY}`, labelX, labelY, offsetX, offsetY];
}
