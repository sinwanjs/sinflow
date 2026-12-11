import { inject, onDispose, onMounted, onUnmounted, provide, type SinwanNode } from "sinwan/component";
import { Show } from "sinwan/control-flow";
import { effect, signal, untrack } from "sinwan/reactivity";
import { attachInteractions, type InteractionProps } from "../interaction/controller";
import { selectedElements, selectionKey } from "../interaction/selection";
import { SINFLOW_STORE_KEY } from "../hooks/context";
import { createFlowStore, type FlowStore, type FlowStoreOptions } from "../store/flow-store";
import { createSinFlowInstance } from "../store/instance";
import type { AriaLabelConfig } from "../types/a11y";
import type { ColorMode, ZIndexMode } from "../types/display";
import type { ConnectionLineType, Edge } from "../types/edges";
import type { CoordinateExtent, NodeOrigin, Viewport } from "../types/geometry";
import type { OnBeforeDelete, OnDelete, OnEdgesDelete, OnMove, OnNodesDelete, OnSelectionChangeFunc } from "../types/interaction";
import type { Node } from "../types/nodes";
import type { DefaultEdgeOptions, FitViewOptions, OnEdgesChange, OnNodesChange } from "../types/store";
import { resolveColorMode, watchPrefersDark } from "./color-mode";
import { EdgeRenderer } from "./edge-renderer";
import { NodeRenderer } from "./node-renderer";
import type { ConnectionLineComponent, EdgeTypes, NodeTypes, OnError, OnInit } from "./types";

/**
 * Props of `SinFlow`. Pass `nodes` (and `onNodesChange`) to control the
 * nodes, or `defaultNodes` to let the flow own them; the same for edges.
 */
export type SinFlowProps<N extends Node = Node, E extends Edge = Edge> = InteractionProps<N, E> & {
  nodes?: readonly N[] | undefined;
  edges?: readonly E[] | undefined;
  defaultNodes?: readonly N[] | undefined;
  defaultEdges?: readonly E[] | undefined;
  onNodesChange?: OnNodesChange<N> | undefined;
  onEdgesChange?: OnEdgesChange<E> | undefined;
  nodeTypes?: NodeTypes<N> | undefined;
  edgeTypes?: EdgeTypes<E> | undefined;
  nodeOrigin?: NodeOrigin | undefined;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  defaultViewport?: Viewport | undefined;
  defaultEdgeOptions?: DefaultEdgeOptions | undefined;
  fitView?: boolean | undefined;
  fitViewOptions?: FitViewOptions | undefined;
  onInit?: OnInit<N, E> | undefined;
  onError?: OnError | undefined;
  onSelectionChange?: OnSelectionChangeFunc<N, E> | undefined;
  onMoveStart?: OnMove | undefined;
  onMove?: OnMove | undefined;
  onMoveEnd?: OnMove | undefined;
  onBeforeDelete?: OnBeforeDelete<N, E> | undefined;
  onDelete?: OnDelete<N, E> | undefined;
  onNodesDelete?: OnNodesDelete<N> | undefined;
  onEdgesDelete?: OnEdgesDelete<E> | undefined;
  translateExtent?: CoordinateExtent | undefined;
  connectionLineType?: ConnectionLineType | undefined;
  connectionLineComponent?: ConnectionLineComponent<N> | undefined;
  connectionLineStyle?: string | undefined;
  reconnectRadius?: number | undefined;
  colorMode?: ColorMode | undefined;
  zIndexMode?: ZIndexMode | undefined;
  elevateNodesOnSelect?: boolean | undefined;
  elevateEdgesOnSelect?: boolean | undefined;
  nodesFocusable?: boolean | undefined;
  edgesFocusable?: boolean | undefined;
  disableKeyboardA11y?: boolean | undefined;
  autoPanOnNodeFocus?: boolean | undefined;
  ariaLabelConfig?: Partial<AriaLabelConfig> | undefined;
  onlyRenderVisibleElements?: boolean | undefined;
  id?: string | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

function warn(code: string, message: string): void {
  console.warn(`[sinflow] ${code}: ${message}`);
}

/** True when every visible node has a measured width and height. Internal: `SinFlow`'s `fitView` and `useNodesInitialized`. */
export function nodesMeasured(nodes: readonly Node[], includeHidden: boolean): boolean {
  const counted = nodes.filter((node) => includeHidden || !node.hidden);
  return counted.length > 0 && counted.every((node) => Boolean(node.measured?.width) && Boolean(node.measured?.height));
}

/**
 * The flow canvas: draws edges under nodes inside a pan-and-zoom viewport,
 * measures the pane and every node, and provides its store to its children
 * (plugins, toolbars, custom nodes). Inside a `SinFlowProvider` it uses the
 * provider's store; otherwise it creates its own. Give it a size: it fills
 * its parent.
 */
export function SinFlow<N extends Node = Node, E extends Edge = Edge>(props: SinFlowProps<N, E>) {
  const options: FlowStoreOptions<N, E> = {
    get defaultNodes() {
      return props.nodes ?? props.defaultNodes;
    },
    get defaultEdges() {
      return props.edges ?? props.defaultEdges;
    },
    get controlledNodes() {
      return props.nodes !== undefined;
    },
    get controlledEdges() {
      return props.edges !== undefined;
    },
    get onNodesChange() {
      return props.onNodesChange;
    },
    get onEdgesChange() {
      return props.onEdgesChange;
    },
    get nodeOrigin() {
      return props.nodeOrigin;
    },
    get minZoom() {
      return props.minZoom;
    },
    get maxZoom() {
      return props.maxZoom;
    },
    get defaultViewport() {
      return props.defaultViewport;
    },
    get defaultEdgeOptions() {
      return props.defaultEdgeOptions;
    },
    get translateExtent() {
      return props.translateExtent;
    },
    get nodesDraggable() {
      return props.nodesDraggable;
    },
    get nodesConnectable() {
      return props.nodesConnectable;
    },
    get elementsSelectable() {
      return props.elementsSelectable;
    },
    get zIndexMode() {
      return props.zIndexMode;
    },
    get elevateNodesOnSelect() {
      return props.elevateNodesOnSelect;
    },
    get elevateEdgesOnSelect() {
      return props.elevateEdgesOnSelect;
    },
    get nodesFocusable() {
      return props.nodesFocusable;
    },
    get edgesFocusable() {
      return props.edgesFocusable;
    },
    get disableKeyboardA11y() {
      return props.disableKeyboardA11y;
    },
    get autoPanOnNodeFocus() {
      return props.autoPanOnNodeFocus;
    },
    get ariaLabelConfig() {
      return props.ariaLabelConfig;
    },
    get onlyRenderVisibleElements() {
      return props.onlyRenderVisibleElements;
    },
    get onBeforeDelete() {
      return props.onBeforeDelete;
    },
    get onDelete() {
      return props.onDelete;
    },
    get onNodesDelete() {
      return props.onNodesDelete;
    },
    get onEdgesDelete() {
      return props.onEdgesDelete;
    },
  };
  const parent = inject<FlowStore<N, E> | undefined>(SINFLOW_STORE_KEY, undefined);
  const store: FlowStore<N, E> = parent ?? createFlowStore<N, E>(options);
  if (parent) onDispose(parent.bind(options));
  provide(SINFLOW_STORE_KEY, store);
  const instance = createSinFlowInstance(store);
  const report: OnError = (code, message) => (props.onError ?? warn)(code, message);

  effect(() => {
    const nodes = props.nodes;
    if (nodes !== undefined) untrack(() => store.syncNodes(nodes));
  });
  effect(() => {
    const edges = props.edges;
    if (edges !== undefined) untrack(() => store.syncEdges(edges));
  });

  let fitted = false;
  effect(() => {
    if (fitted || !props.fitView) return;
    if (store.paneSize().width === 0 || !nodesMeasured(store.nodes(), false)) return;
    fitted = true;
    untrack(() => instance.fitView(props.fitViewOptions));
  });

  onDispose(
    store.addViewportListener({
      onStart: (event, viewport) => props.onMoveStart?.(event, viewport),
      onChange: (event, viewport) => props.onMove?.(event, viewport),
      onEnd: (event, viewport) => props.onMoveEnd?.(event, viewport),
    }),
  );
  onDispose(store.addSelectionListener((selection) => props.onSelectionChange?.(selection)));
  let selected = "";
  let firstSelection = true;
  effect(() => {
    const key = selectionKey(store.nodes(), store.edges());
    if (key === selected && !firstSelection) return;
    const changed = !firstSelection;
    firstSelection = false;
    selected = key;
    if (changed) untrack(() => store.emitSelectionChange(selectedElements(store.peekNodes(), store.peekEdges())));
  });

  let pane: HTMLElement | null = null;
  let labels: HTMLElement | null = null;
  let overlay: HTMLElement | null = null;
  let detach: (() => void) | null = null;
  const measurePane = () => {
    if (pane) store.setPaneSize({ width: pane.clientWidth, height: pane.clientHeight });
  };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measurePane);
  const prefersDark = signal(false);
  let unwatchScheme: (() => void) | null = null;
  onMounted(() => {
    unwatchScheme = watchPrefersDark((dark) => {
      prefersDark.value = dark;
    });
    store.setPaneElement(pane);
    measurePane();
    if (pane) {
      observer?.observe(pane);
      detach = attachInteractions(pane, store, props);
    }
    props.onInit?.(instance);
  });
  onUnmounted(() => {
    unwatchScheme?.();
    detach?.();
    observer?.disconnect();
    if (store.paneElement() === pane) store.setPaneElement(null);
    if (untrack(store.edgeLabelElement) === labels) store.setEdgeLabelElement(null);
    if (untrack(store.overlayElement) === overlay) store.setOverlayElement(null);
  });

  return (
    <div
      ref={(element: HTMLElement | null) => {
        pane = element;
      }}
      id={props.id}
      class={`sinflow ${resolveColorMode(props.colorMode, prefersDark.value)}${props.class ? ` ${props.class}` : ""}`}
      style={props.style}
      data-flow={store.id}
    >
      <div
        class="sinflow__viewport"
        style={`transform:translate(${store.viewport().x}px,${store.viewport().y}px) scale(${store.viewport().zoom})`}
      >
        <EdgeRenderer
          edgeTypes={props.edgeTypes}
          onError={report}
          edgesReconnectable={props.edgesReconnectable}
          reconnectRadius={props.reconnectRadius}
          connectionLineType={props.connectionLineType}
          connectionLineComponent={props.connectionLineComponent}
          connectionLineStyle={props.connectionLineStyle}
        />
        <div
          class="sinflow__edge-labels"
          ref={(element: HTMLElement | null) => {
            labels = element;
            store.setEdgeLabelElement(element);
          }}
        />
        <NodeRenderer nodeTypes={props.nodeTypes} onError={report} />
      </div>
      <div
        class="sinflow__overlay"
        ref={(element: HTMLElement | null) => {
          overlay = element;
          store.setOverlayElement(element);
        }}
      />
      <div id={`${store.id}-node-desc`} class="sinflow__a11y">
        {store.keyboardA11y() ? store.ariaLabelConfig()["node.a11yDescription.default"] : store.ariaLabelConfig()["node.a11yDescription.keyboardDisabled"]}
      </div>
      <div id={`${store.id}-edge-desc`} class="sinflow__a11y">
        {store.ariaLabelConfig()["edge.a11yDescription.default"]}
      </div>
      <div class="sinflow__a11y" aria-live="assertive" aria-atomic="true">
        {store.ariaLiveMessage()}
      </div>
      <Show when={store.selectionRect() !== null}>
        <div
          class="sinflow__selection"
          style={`transform:translate(${store.selectionRect()?.x ?? 0}px,${store.selectionRect()?.y ?? 0}px);width:${store.selectionRect()?.width ?? 0}px;height:${store.selectionRect()?.height ?? 0}px`}
        />
      </Show>
      {props.children}
    </div>
  );
}
