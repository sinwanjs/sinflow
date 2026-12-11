import { cc } from "sinwan/component";
import { Show } from "sinwan/control-flow";
import { EdgeText } from "./edge-text";

/**
 * Props of `BaseEdge`: the SVG `path`, an optional `label` at
 * `labelX`/`labelY` (drawn with `EdgeText` and its `label*` looks), marker `url(#…)` values, and `interactionWidth` (20) for
 * the invisible wider path that makes thin edges easy to hit.
 */
export type BaseEdgeProps = {
  path: string;
  id?: string | undefined;
  label?: string | undefined;
  labelStyle?: string | undefined;
  labelShowBg?: boolean | undefined;
  labelBgStyle?: string | undefined;
  labelBgPadding?: readonly [x: number, y: number] | undefined;
  labelBgBorderRadius?: number | undefined;
  labelX?: number | undefined;
  labelY?: number | undefined;
  markerStart?: string | undefined;
  markerEnd?: string | undefined;
  interactionWidth?: number | undefined;
  class?: string | undefined;
  style?: string | undefined;
};

/** Draws an edge from a path: the visible path, a wide invisible one for pointer hits, and the label. Use it in custom edges. */
export const BaseEdge = cc<BaseEdgeProps>((props) => (
  <>
    <path
      id={props.id}
      d={props.path}
      fill="none"
      class={`sinflow__edge-path${props.class ? ` ${props.class}` : ""}`}
      style={props.style}
      marker-start={props.markerStart}
      marker-end={props.markerEnd}
    />
    <Show when={(props.interactionWidth ?? 20) > 0}>
      <path
        d={props.path}
        fill="none"
        stroke-opacity="0"
        stroke-width={props.interactionWidth ?? 20}
        class="sinflow__edge-interaction"
      />
    </Show>
    <Show when={props.label !== undefined && props.label !== ""}>
      <EdgeText
        x={props.labelX ?? 0}
        y={props.labelY ?? 0}
        label={props.label}
        labelStyle={props.labelStyle}
        labelShowBg={props.labelShowBg}
        labelBgStyle={props.labelBgStyle}
        labelBgPadding={props.labelBgPadding}
        labelBgBorderRadius={props.labelBgBorderRadius}
        class="sinflow__edge-label"
      />
    </Show>
  </>
));
