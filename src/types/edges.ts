import type { DomAttributes } from "./a11y";
import type { HandleType } from "./nodes";

/** The shape every edge's `data` must have: a plain record. */
export type EdgeData = Record<string, unknown>;

/** Built-in arrowheads for `markerStart` and `markerEnd`. */
export const MarkerType = {
  Arrow: "arrow",
  ArrowClosed: "arrowclosed",
} as const;

/** One of the `MarkerType` values. */
export type MarkerType = (typeof MarkerType)[keyof typeof MarkerType];

/** An arrowhead drawn at one end of an edge. */
export type EdgeMarker = {
  type: MarkerType;
  color?: string;
  width?: number;
  height?: number;
  markerUnits?: "strokeWidth" | "userSpaceOnUse";
  orient?: string;
  strokeWidth?: number;
};

/** The path shapes of the built-in edges and of the line drawn while connecting. */
export const ConnectionLineType = {
  Bezier: "default",
  Straight: "straight",
  Step: "step",
  SmoothStep: "smoothstep",
  SimpleBezier: "simplebezier",
} as const;

/** One of the `ConnectionLineType` values. */
export type ConnectionLineType = (typeof ConnectionLineType)[keyof typeof ConnectionLineType];

/** The two ends of a new edge: a node and handle to start from, and a node and handle to end at. */
export type Connection = {
  source: string;
  target: string;
  sourceHandle: string | null;
  targetHandle: string | null;
};

/**
 * An edge of the graph, from `source` to `target`. `D` is the shape of its
 * `data`, `T` the key of its edge type.
 */
export type Edge<D extends EdgeData = EdgeData, T extends string = string> = {
  id: string;
  source: string;
  target: string;
  type?: T;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  data?: D;
  label?: string;
  labelStyle?: string;
  labelShowBg?: boolean;
  labelBgStyle?: string;
  labelBgPadding?: readonly [x: number, y: number];
  labelBgBorderRadius?: number;
  animated?: boolean;
  hidden?: boolean;
  deletable?: boolean;
  selectable?: boolean;
  selected?: boolean;
  focusable?: boolean;
  reconnectable?: boolean | HandleType;
  markerStart?: EdgeMarker | string;
  markerEnd?: EdgeMarker | string;
  zIndex?: number;
  interactionWidth?: number;
  ariaLabel?: string;
  ariaRole?: string;
  domAttributes?: DomAttributes;
  class?: string;
  style?: string;
};

/** What every edge path helper returns: the SVG path, where to put a label, and the label's distance from the source. */
export type EdgePathResult = readonly [path: string, labelX: number, labelY: number, offsetX: number, offsetY: number];
