/** The pattern `Background` draws: a dot at every grid point, full grid lines, or a small cross at every grid point. */
export const BackgroundVariant = {
  Lines: "lines",
  Dots: "dots",
  Cross: "cross",
} as const;

/** One of the `BackgroundVariant` values. */
export type BackgroundVariant = (typeof BackgroundVariant)[keyof typeof BackgroundVariant];

/** Where a `Panel` (and the plugins built on it) sits over the canvas. */
export type PanelPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "center-left"
  | "center-right";

/**
 * What a custom `MiniMap` node component receives: the node's box in flow
 * coordinates and the looks the minimap computed for it. Draw it as SVG.
 */
export type MiniMapNodeProps = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius: number;
  className: string;
  color: string | undefined;
  strokeColor: string | undefined;
  strokeWidth: number;
  shapeRendering: "auto" | "optimizeSpeed" | "crispEdges" | "geometricPrecision";
  selected: boolean;
  style: string | undefined;
  onClick: ((event: MouseEvent, id: string) => void) | undefined;
};
