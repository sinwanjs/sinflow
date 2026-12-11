import type { Edge, EdgeMarker } from "../types/edges";

/** A marker to draw in the flow's `<defs>`, under its element id. */
export type MarkerDefinition = { id: string; marker: EdgeMarker };

function slug(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

/**
 * The element id of an edge's marker: a string marker is the id of your own
 * `<marker>` and is used as is; an `EdgeMarker` gets an id from its fields,
 * prefixed with the flow's id, so equal markers share one definition and
 * flows on one page do not collide. Internal: used by the edge renderer.
 */
export function getMarkerId(marker: EdgeMarker | string | undefined, flowId: string): string | undefined {
  if (marker === undefined || marker === "") return undefined;
  if (typeof marker === "string") return marker;
  const parts = [
    marker.type,
    marker.color,
    marker.width,
    marker.height,
    marker.markerUnits,
    marker.orient,
    marker.strokeWidth,
  ].map((part) => (part === undefined ? "" : String(part)));
  return slug(`${flowId}__${parts.join("-")}`);
}

/** Every distinct `EdgeMarker` used by `edges`, once each, in first-use order. Internal: used by the edge renderer. */
export function collectMarkers(edges: readonly Edge[], flowId: string): MarkerDefinition[] {
  const found = new Map<string, EdgeMarker>();
  for (const edge of edges) {
    for (const marker of [edge.markerStart, edge.markerEnd]) {
      if (marker === undefined || typeof marker === "string") continue;
      const id = getMarkerId(marker, flowId);
      if (id !== undefined && !found.has(id)) found.set(id, marker);
    }
  }
  return [...found].map(([id, marker]) => ({ id, marker }));
}
