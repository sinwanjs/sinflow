import { cc, type SinwanNode } from "sinwan/component";
import { Portal, Show } from "sinwan/control-flow";
import { useStoreApi } from "../hooks/context";

/** Props of `EdgeLabelRenderer`: the HTML to draw in the edge label layer. */
export type EdgeLabelRendererProps = {
  children?: SinwanNode;
};

/**
 * Draws HTML edge labels from inside a custom edge component (which is SVG):
 * its children go into a layer above the edges and below the nodes, in flow
 * coordinates. Place each label with `position: absolute` and
 * `transform: translate(-50%, -50%) translate(<labelX>px, <labelY>px)`.
 * Labels let pointer input through; give an interactive one
 * `pointer-events: all` and the `nopan` class.
 */
export const EdgeLabelRenderer = cc<EdgeLabelRendererProps>((props) => {
  const store = useStoreApi();
  return (
    <Show when={store.edgeLabelElement() !== null}>
      <Portal mount={store.edgeLabelElement()}>{props.children}</Portal>
    </Show>
  );
});
