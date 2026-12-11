import { cc, type SinwanNode } from "sinwan/component";
import { useStoreApi } from "../hooks/context";

/** Props of `ViewportPortal`: content positioned in flow coordinates. */
export type ViewportPortalProps = {
  children?: SinwanNode;
};

/**
 * Draws its children in flow coordinates: they pan and zoom with the nodes
 * and sit above them. Position each child with `position: absolute` and a
 * `transform: translate(x, y)` in flow units. Pointer input on it never
 * reaches the canvas. Put it inside `SinFlow`.
 */
export const ViewportPortal = cc<ViewportPortalProps>((props) => {
  const store = useStoreApi();
  return (
    <div
      class="sinflow__viewport-portal"
      style={`transform:translate(${store.viewport().x}px,${store.viewport().y}px) scale(${store.viewport().zoom})`}
    >
      {props.children}
    </div>
  );
});
