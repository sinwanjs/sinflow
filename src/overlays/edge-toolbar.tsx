import { cc, type SinwanNode } from "sinwan/component";
import { Portal, Show } from "sinwan/control-flow";
import { useStoreApi } from "../hooks/context";
import type { Align } from "../types/overlays";
import { pointTransform } from "./geometry";

/** Props of `EdgeToolbar`: the edge it belongs to and the flow point it sits on (usually the label point). */
export type EdgeToolbarProps = {
  edgeId: string;
  x: number;
  y: number;
  isVisible?: boolean | undefined;
  alignX?: Align | undefined;
  alignY?: Align | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/**
 * A toolbar on a point of an edge (flow coordinates, such as `labelX`/`labelY`
 * from a path helper): it follows the view but keeps its own size. Shown when
 * `isVisible` is true or, by default, while the edge is selected. It renders
 * above the canvas, so pointer input on it never pans or selects. Put it in a
 * custom edge component.
 */
export const EdgeToolbar = cc<EdgeToolbarProps>((props) => {
  const store = useStoreApi();
  const edge = () => store.edges().find((item) => item.id === props.edgeId);
  const active = () => {
    const current = edge();
    if (!current || current.hidden === true) return false;
    return props.isVisible ?? current.selected === true;
  };
  const transform = () => {
    const { x, y, zoom } = store.viewport();
    return pointTransform({ x: props.x * zoom + x, y: props.y * zoom + y }, props.alignX ?? "center", props.alignY ?? "center");
  };
  return (
    <Show when={active() && store.overlayElement() !== null}>
      <Portal mount={store.overlayElement()}>
        <div
          class={`sinflow__edge-toolbar${props.class ? ` ${props.class}` : ""}`}
          style={`transform:${transform()};${props.style ?? ""}`}
          data-id={props.edgeId}
        >
          {props.children}
        </div>
      </Portal>
    </Show>
  );
});
