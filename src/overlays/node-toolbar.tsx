import { cc, type SinwanNode } from "sinwan/component";
import { Portal, Show } from "sinwan/control-flow";
import { useNodeId } from "../components/node-id";
import { useStoreApi } from "../hooks/context";
import { unionRect } from "../plugins/minimap";
import { Position, type Rect } from "../types/geometry";
import type { Align } from "../types/overlays";
import { rectToScreen, toolbarTransform } from "./geometry";

/** Props of `NodeToolbar`. Without `nodeId` it belongs to the node it is rendered in. */
export type NodeToolbarProps = {
  nodeId?: string | readonly string[] | undefined;
  isVisible?: boolean | undefined;
  position?: Position | undefined;
  offset?: number | undefined;
  align?: Align | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/**
 * A toolbar next to one node, or around several: it follows the node as it
 * moves and the view as it pans and zooms, but keeps its own size. Shown when
 * `isVisible` is true or, by default, while its node is the only selected
 * one. It renders above the canvas, so pointer input on it never drags or
 * selects. Put it in a node component, or anywhere in `SinFlow` with `nodeId`.
 */
export const NodeToolbar = cc<NodeToolbarProps>((props) => {
  const store = useStoreApi();
  const ownId = useNodeId();
  const ids = (): readonly string[] => {
    const given = props.nodeId ?? ownId;
    if (given === null) return [];
    return typeof given === "string" ? [given] : given;
  };
  const boxes = (): Rect[] =>
    ids().flatMap((id) => {
      const internal = store.internalNode(id);
      return internal && internal.node().hidden !== true ? [internal.rect()] : [];
    });
  const active = () => {
    if (boxes().length === 0) return false;
    if (props.isVisible !== undefined) return props.isVisible;
    const selected = store.nodes().filter((node) => node.selected === true);
    return selected.length === 1 && ids().length === 1 && selected[0]?.id === ids()[0];
  };
  const transform = () => {
    const bounds = unionRect(boxes()) ?? { x: 0, y: 0, width: 0, height: 0 };
    return toolbarTransform(rectToScreen(bounds, store.viewport()), props.position ?? Position.Top, props.offset ?? 10, props.align ?? "center");
  };
  return (
    <Show when={active() && store.overlayElement() !== null}>
      <Portal mount={store.overlayElement()}>
        <div
          class={`sinflow__node-toolbar${props.class ? ` ${props.class}` : ""}`}
          style={`transform:${transform()};${props.style ?? ""}`}
          data-id={ids().join(" ")}
        >
          {props.children}
        </div>
      </Portal>
    </Show>
  );
});
