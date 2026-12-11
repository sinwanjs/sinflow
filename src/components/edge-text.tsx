import { cc, onMounted, type SinwanNode } from "sinwan/component";
import { Show } from "sinwan/control-flow";
import { effect, nextTick, signal } from "sinwan/reactivity";
import type { Dimensions } from "../types/geometry";

/** Props of `EdgeText`: an SVG label centered on `x`/`y`, with an optional rounded background. */
export type EdgeTextProps = {
  x: number;
  y: number;
  label?: string | undefined;
  labelStyle?: string | undefined;
  labelShowBg?: boolean | undefined;
  labelBgStyle?: string | undefined;
  labelBgPadding?: readonly [x: number, y: number] | undefined;
  labelBgBorderRadius?: number | undefined;
  class?: string | undefined;
  children?: SinwanNode;
};

type MeasurableText = Element & { getBBox?: () => DOMRect };

/** The size of a rendered SVG text element, or zero where the browser cannot measure it. Internal: `EdgeText`. */
export function textSize(element: MeasurableText | null): Dimensions {
  if (!element || typeof element.getBBox !== "function") return { width: 0, height: 0 };
  const box = element.getBBox();
  return { width: box.width, height: box.height };
}

/**
 * An SVG label for edges: the text centered on `x`/`y`, and behind it a
 * rounded rectangle sized to the text plus `labelBgPadding` (`[2, 4]` by
 * default), unless `labelShowBg` is false. `BaseEdge` draws its `label` with
 * it; use it directly in custom edges.
 */
export const EdgeText = cc<EdgeTextProps>((props) => {
  const size = signal<Dimensions>({ width: 0, height: 0 });
  let text: MeasurableText | null = null;
  const measure = () => {
    const next = textSize(text);
    if (next.width !== size.peek().width || next.height !== size.peek().height) size.value = next;
  };
  onMounted(measure);
  effect(() => {
    void props.label;
    void props.labelStyle;
    void nextTick().then(measure);
  });
  const padding = () => props.labelBgPadding ?? [2, 4];
  const radius = () => props.labelBgBorderRadius ?? 2;
  return (
    <g class={`sinflow__edge-textwrapper${props.class ? ` ${props.class}` : ""}`} transform={`translate(${props.x} ${props.y})`}>
      <Show when={props.labelShowBg !== false && size.value.width > 0}>
        <rect
          class="sinflow__edge-textbg"
          x={-size.value.width / 2 - padding()[0]}
          y={-size.value.height / 2 - padding()[1]}
          width={size.value.width + 2 * padding()[0]}
          height={size.value.height + 2 * padding()[1]}
          rx={radius()}
          ry={radius()}
          style={props.labelBgStyle}
        />
      </Show>
      <text
        ref={(element: SVGTextElement | null) => {
          text = element;
        }}
        class="sinflow__edge-text"
        text-anchor="middle"
        dominant-baseline="central"
        style={props.labelStyle}
      >
        {props.label}
      </text>
      {props.children}
    </g>
  );
});
