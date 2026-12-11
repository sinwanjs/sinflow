import { cc, inject, type SinwanNode } from "sinwan/component";
import { SINFLOW_STORE_KEY } from "../hooks/context";
import type { FlowStore } from "../store/flow-store";
import type { Position } from "../types/geometry";
import type { ConnectionState } from "../types/interaction";
import type { Handle as HandleBox, HandleType } from "../types/nodes";
import { useNodeId } from "./node-id";

/** Props of `Handle`: its kind and side, an `id` when a node has several of one kind, and looks. */
export type HandleProps = {
  type: HandleType;
  position: Position;
  id?: string | undefined;
  isConnectable?: boolean | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/** A measured handle (the type of the same name in `sinflow/types`), so `Handle` names both the component and the type. */
export type Handle = HandleBox;

/**
 * The state classes of a handle while a connection is made: `connectingfrom`
 * on the handle a drag or a click-to-connect started from, `connectingto` on
 * the handle a drag snapped to, plus `valid` or `invalid` once
 * `isValidConnection` decided. Internal: `Handle`.
 */
export function connectingClass(
  connection: ConnectionState,
  clickStart: HandleBox | null,
  nodeId: string | null,
  type: HandleType,
  id: string | null,
): string {
  if (nodeId === null) return "";
  const same = (handle: HandleBox | null) => handle !== null && handle.nodeId === nodeId && handle.type === type && handle.id === id;
  if (same(clickStart)) return " connectingfrom";
  if (!connection.inProgress) return "";
  if (same(connection.fromHandle)) return " connectingfrom";
  if (!same(connection.toHandle)) return "";
  return connection.isValid === true ? " connectingto valid" : connection.isValid === false ? " connectingto invalid" : " connectingto";
}

/**
 * A connection point inside a node component. The node wrapper finds it by
 * its class and data attributes when measuring, so edges attach to it; give
 * an `id` when the node has more than one handle of a `type`.
 */
export const Handle = cc<HandleProps>((props) => {
  const nodeId = useNodeId();
  const store = inject<FlowStore | undefined>(SINFLOW_STORE_KEY, undefined);
  const state = () => (store ? connectingClass(store.connection(), store.clickConnectStart(), nodeId, props.type, props.id ?? null) : "");
  return (
    <div
      class={`sinflow__handle sinflow__handle-${props.position} sinflow__handle-${props.type}${props.isConnectable === false || (store !== undefined && !store.nodesConnectable()) ? "" : " connectable"}${state()}${props.class ? ` ${props.class}` : ""}`}
      style={props.style}
      data-handletype={props.type}
      data-handlepos={props.position}
      data-handleid={props.id ?? ""}
      data-nodeid={nodeId ?? ""}
      aria-label={store?.ariaLabelConfig()["handle.ariaLabel"]}
    >
      {props.children}
    </div>
  );
});
