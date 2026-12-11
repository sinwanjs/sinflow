/** A point in flow coordinates. */
export type XYPosition = { x: number; y: number };

/** A width and a height, in flow units. */
export type Dimensions = { width: number; height: number };

/** An axis-aligned rectangle: its top-left corner and its size. */
export type Rect = XYPosition & Dimensions;

/** The pan and zoom of a flow: a flow point `p` is drawn at `p * zoom + (x, y)` on screen. */
export type Viewport = { x: number; y: number; zoom: number };

/** Two corners, `[[minX, minY], [maxX, maxY]]`, that bound node positions or panning. */
export type CoordinateExtent = readonly [readonly [number, number], readonly [number, number]];

/** Grid spacing `[x, y]` that dragged nodes snap to. */
export type SnapGrid = readonly [number, number];

/** The point of a node its `position` refers to: `[0, 0]` top-left, `[0.5, 0.5]` center, `[1, 1]` bottom-right. */
export type NodeOrigin = readonly [number, number];

/** The four sides of a node a handle can sit on. */
export const Position = {
  Left: "left",
  Top: "top",
  Right: "right",
  Bottom: "bottom",
} as const;

/** One of the `Position` values: `"left"`, `"top"`, `"right"` or `"bottom"`. */
export type Position = (typeof Position)[keyof typeof Position];
