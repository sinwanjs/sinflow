/** Where along a side a toolbar sits: at its start, its middle or its end. */
export type Align = "start" | "center" | "end";

/** A node's box while it is resized: `x`/`y` are its position (relative to its parent, if any), in flow units. */
export type ResizeParams = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** `ResizeParams` with the direction the control moves each axis: `-1` (left or top edge), `0` (unchanged) or `1` (right or bottom edge). */
export type ResizeParamsWithDirection = ResizeParams & {
  direction: readonly [x: -1 | 0 | 1, y: -1 | 0 | 1];
};

/** How a resize control looks: a corner square (`handle`) or a whole side (`line`). */
export const ResizeControlVariant = {
  Line: "line",
  Handle: "handle",
} as const;

/** One of the `ResizeControlVariant` values. */
export type ResizeControlVariant = (typeof ResizeControlVariant)[keyof typeof ResizeControlVariant];

/** A side of a node, where a line control sits. */
export type ControlLinePosition = "top" | "bottom" | "left" | "right";

/** Where a resize control sits: a side, or a corner (`"top-left"`, …). */
export type ControlPosition = ControlLinePosition | "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** Which axes a control resizes: both by default, or only one. */
export type ResizeControlDirection = "horizontal" | "vertical";

/** Called before each resize step; return `false` to skip it. */
export type ShouldResize = (event: PointerEvent, params: ResizeParamsWithDirection) => boolean;

/** Called when a resize starts, with the node's box before it. */
export type OnResizeStart = (event: PointerEvent, params: ResizeParams) => void;

/** Called on every resize step, with the new box. */
export type OnResize = (event: PointerEvent, params: ResizeParamsWithDirection) => void;

/** Called when the pointer is released, with the final box. */
export type OnResizeEnd = (event: PointerEvent, params: ResizeParams) => void;
