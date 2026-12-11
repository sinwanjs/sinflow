import { cc } from "sinwan/component";
import { computed } from "sinwan/reactivity";
import { getBezierPath, getSimpleBezierPath } from "../core/bezier";
import { getSmoothStepPath } from "../core/smooth-step";
import { getStraightPath } from "../core/straight";
import type { EdgePathResult } from "../types/edges";
import { BaseEdge } from "./base-edge";
import type { EdgeComponent, EdgeProps } from "./types";

/** An edge component that draws the path `getPath` returns for its props. Internal: builds the built-in edges. */
export function createPathEdge(getPath: (props: EdgeProps) => EdgePathResult): EdgeComponent {
  return cc<EdgeProps>((props) => {
    const result = computed(() => getPath(props));
    return (
      <BaseEdge
        path={result.value[0]}
        labelX={result.value[1]}
        labelY={result.value[2]}
        label={props.label}
        labelStyle={props.labelStyle}
        labelShowBg={props.labelShowBg}
        labelBgStyle={props.labelBgStyle}
        labelBgPadding={props.labelBgPadding}
        labelBgBorderRadius={props.labelBgBorderRadius}
        markerStart={props.markerStart}
        markerEnd={props.markerEnd}
        interactionWidth={props.interactionWidth}
        class={props.class}
        style={props.style}
      />
    );
  });
}

/** Edge type `"default"`: `getBezierPath`. Internal. */
export const BezierEdge = createPathEdge((props) => getBezierPath(props));

/** Edge type `"simplebezier"`: `getSimpleBezierPath`. Internal. */
export const SimpleBezierEdge = createPathEdge((props) => getSimpleBezierPath(props));

/** Edge type `"straight"`: `getStraightPath`. Internal. */
export const StraightEdge = createPathEdge((props) => getStraightPath(props));

/** Edge type `"smoothstep"`: `getSmoothStepPath`. Internal. */
export const SmoothStepEdge = createPathEdge((props) => getSmoothStepPath(props));

/** Edge type `"step"`: `getSmoothStepPath` with square corners. Internal. */
export const StepEdge = createPathEdge((props) => getSmoothStepPath({ ...props, borderRadius: 0 }));

/** The edge types every flow knows. Internal: used when `edgeTypes` has no component for a type. */
export const BUILTIN_EDGE_TYPES: Readonly<Record<string, EdgeComponent>> = {
  default: BezierEdge,
  simplebezier: SimpleBezierEdge,
  straight: StraightEdge,
  smoothstep: SmoothStepEdge,
  step: StepEdge,
};
