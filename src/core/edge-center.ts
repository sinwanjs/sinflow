/**
 * The midpoint between two points and half the distance between them on each axis.
 * Internal: used by `getStraightPath` and `getSmoothStepPath`.
 */
export function getEdgeCenter(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
): [centerX: number, centerY: number, offsetX: number, offsetY: number] {
  const offsetX = Math.abs(targetX - sourceX) / 2;
  const offsetY = Math.abs(targetY - sourceY) / 2;
  return [Math.min(sourceX, targetX) + offsetX, Math.min(sourceY, targetY) + offsetY, offsetX, offsetY];
}
