import { cc, provide, type SinwanNode } from "sinwan/component";
import { createFlowStore } from "../store/flow-store";
import type { Edge } from "../types/edges";
import type { NodeOrigin, Viewport } from "../types/geometry";
import type { Node } from "../types/nodes";
import type { DefaultEdgeOptions } from "../types/store";
import { SINFLOW_STORE_KEY } from "./context";

/** Props of `SinFlowProvider`: the starting graph and viewport, and store settings read live. */
export type SinFlowProviderProps = {
  defaultNodes?: readonly Node[];
  defaultEdges?: readonly Edge[];
  nodeOrigin?: NodeOrigin;
  minZoom?: number;
  maxZoom?: number;
  defaultViewport?: Viewport;
  defaultEdgeOptions?: DefaultEdgeOptions;
  children?: SinwanNode;
};

/**
 * Creates a flow store and provides it to its children, so components
 * outside the canvas (a toolbar, a side panel) can use the hooks. The store
 * owns its nodes and edges (uncontrolled), starting from `defaultNodes` and
 * `defaultEdges`.
 */
export const SinFlowProvider = cc<SinFlowProviderProps>((props) => {
  provide(SINFLOW_STORE_KEY, createFlowStore<Node, Edge>(props));
  return <>{props.children}</>;
});
