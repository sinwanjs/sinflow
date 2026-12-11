import { cc, type SinwanNode } from "sinwan/component";
import type { PanelPosition } from "../types/plugins";

/** Props of `Panel`: where it sits (`top-left` by default), its content and looks. */
export type PanelProps = {
  position?: PanelPosition | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/** The class list of a panel: `sinflow__panel`, the two words of its position, then `extra`. Internal: `Panel`. */
export function panelClass(position: PanelPosition, extra: string | undefined): string {
  return `sinflow__panel ${position.replace("-", " ")}${extra ? ` ${extra}` : ""}`;
}

/**
 * Content pinned over the canvas at one of eight positions; it does not pan
 * or zoom with the flow, and pointer input on it never reaches the canvas.
 * Put it inside `SinFlow`.
 */
export const Panel = cc<PanelProps>((props) => (
  <div class={panelClass(props.position ?? "top-left", props.class)} style={props.style}>
    {props.children}
  </div>
));
