import { cc } from "sinwan/component";
import { Dynamic, For, Show } from "sinwan/control-flow";
import { computed, effect, untrack, type Computed } from "sinwan/reactivity";
import { findHandle, getEdgePosition, type EdgePosition } from "../core/edge-position";
import { collectMarkers, getMarkerId, type MarkerDefinition } from "../core/markers";
import { useStoreApi } from "../hooks/context";
import type { Entry } from "../store/collection";
import type { FlowStore } from "../store/flow-store";
import { isEdgeVisible, sameItemsOr } from "../store/visibility";
import { edgeZIndex } from "../store/z-index";
import type { ConnectionLineType, Edge, EdgeMarker } from "../types/edges";
import type { HandleType } from "../types/nodes";
import { ConnectionLine } from "./connection-line";
import { BezierEdge } from "./builtin-edges";
import { applyDomAttributes } from "./dom-attributes";
import { resolveEdgeType } from "./resolve";
import type { OnError, SinFlowErrorCode } from "./types";

type EdgeRendererProps = {
  edgeTypes: object | undefined;
  onError: OnError;
  edgesReconnectable: boolean | undefined;
  reconnectRadius: number | undefined;
  connectionLineType: ConnectionLineType | undefined;
  connectionLineComponent: unknown;
  connectionLineStyle: string | undefined;
};

type EdgeWrapperProps = Pick<EdgeRendererProps, "edgeTypes" | "onError" | "edgesReconnectable" | "reconnectRadius"> & {
  entry: Entry<Edge>;
};

/** True when the `end` of `edge` can be dragged to another handle: the flow allows it and the edge does not opt out. Internal. */
export function canReconnect(edge: Edge, end: HandleType, flowAllows: boolean | undefined): boolean {
  if (flowAllows === false || edge.reconnectable === false) return false;
  return edge.reconnectable === undefined || edge.reconnectable === true || edge.reconnectable === end;
}

type EdgeProblem = { code: SinFlowErrorCode; message: string };

/**
 * Why an edge cannot be drawn, when it is a mistake rather than a wait: an
 * end node that does not exist, or a handle id that is not among the node's
 * measured handles. Unmeasured handles are not a problem. Internal: the edge
 * wrapper's error report.
 */
export function edgeProblem(store: FlowStore, edge: Edge): EdgeProblem | null {
  const source = store.internalNode(edge.source);
  const target = store.internalNode(edge.target);
  const missing = !source ? edge.source : !target ? edge.target : null;
  if (missing !== null || !source || !target) {
    return { code: "edge-node-missing", message: `edge "${edge.id}" points to node "${missing}", which does not exist` };
  }
  const ends = [
    { node: source, type: "source" as const, id: edge.sourceHandle },
    { node: target, type: "target" as const, id: edge.targetHandle },
  ];
  for (const end of ends) {
    const handles = end.node.handles();
    if (handles.length > 0 && end.id && !findHandle(handles, end.type, end.id)) {
      return {
        code: "edge-handle-missing",
        message: `edge "${edge.id}" uses ${end.type} handle "${end.id}", which node "${end.node.id}" does not have`,
      };
    }
  }
  return null;
}

/** Where to draw an edge, or `null` while it cannot be drawn (missing or hidden ends, unmeasured handles). Internal: the edge wrapper. */
export function visibleEdgePosition(store: FlowStore, edge: Edge): EdgePosition | null {
  const source = store.internalNode(edge.source);
  const target = store.internalNode(edge.target);
  if (edge.hidden || !source || !target || source.node().hidden || target.node().hidden) return null;
  return getEdgePosition(
    { rect: source.rect(), handles: source.handles() },
    { rect: target.rect(), handles: target.handles() },
    edge.sourceHandle,
    edge.targetHandle,
  );
}

/** The classes of an edge's `<g>`: kind, state and the edge's own `class`. Internal: the edge wrapper. */
export function edgeClass(edge: Edge): string {
  const state = `${edge.selected ? " selected" : ""}${edge.animated ? " animated" : ""}`;
  return `sinflow__edge sinflow__edge-${edge.type ?? "default"}${state}`;
}

function markerUrl(marker: EdgeMarker | string | undefined, flowId: string): string | undefined {
  const id = getMarkerId(marker, flowId);
  return id === undefined ? undefined : `url(#${id})`;
}

const MarkerSymbol = cc<{ definition: MarkerDefinition }>((props) => (
  <marker
    id={props.definition.id}
    class="sinflow__marker"
    viewBox="-10 -10 20 20"
    refX="0"
    refY="0"
    markerWidth={props.definition.marker.width ?? 12.5}
    markerHeight={props.definition.marker.height ?? 12.5}
    markerUnits={props.definition.marker.markerUnits ?? "strokeWidth"}
    orient={props.definition.marker.orient ?? "auto-start-reverse"}
  >
    <polyline
      points="-5,-4 0,0 -5,4"
      stroke-linecap="round"
      stroke-linejoin="round"
      style={`stroke:${props.definition.marker.color ?? "var(--sinflow-edge-stroke)"};stroke-width:${props.definition.marker.strokeWidth ?? 1}`}
      fill={props.definition.marker.type === "arrowclosed" ? (props.definition.marker.color ?? "var(--sinflow-edge-stroke)") : "none"}
    />
  </marker>
));

const EdgeWrapper = cc<EdgeWrapperProps>((props) => {
  const store = useStoreApi();
  const edge = () => props.entry.value.value;
  const position = computed(() => visibleEdgePosition(store, edge()));
  const typeKey = computed(() => edge().type ?? "default");
  const resolved = computed(() => resolveEdgeType(props.edgeTypes, typeKey.value));
  let reported = "";
  effect(() => {
    const problem: EdgeProblem | null =
      edgeProblem(store, edge()) ??
      (resolved.value === null
        ? { code: "edge-type-missing", message: `edge type "${typeKey.value}" is not in edgeTypes; drawing edge "${edge().id}" as "default"` }
        : null);
    const key = problem ? `${problem.code}:${problem.message}` : "";
    if (problem && key !== reported) untrack(() => props.onError(problem.code, problem.message));
    reported = key;
  });

  let group: SVGGElement | null = null;
  let attributes: ReadonlySet<string> = new Set();
  const focusable = () => edge().focusable ?? store.edgesFocusable();
  const syncAttributes = () => {
    if (!group) return;
    const own = untrack(edge).domAttributes;
    attributes = applyDomAttributes(group, own, attributes);
    if (Object.keys(own ?? {}).some((name) => name.toLowerCase() === "tabindex")) return;
    if (untrack(focusable)) group.setAttribute("tabindex", "0");
    else group.removeAttribute("tabindex");
  };
  effect(() => {
    void edge().domAttributes;
    void focusable();
    untrack(syncAttributes);
  });

  const z = computed(() => {
    const end = (id: string) => {
      const internal = store.internalNode(id);
      return internal ? { z: internal.z(), inSubFlow: internal.node().parentId !== undefined } : undefined;
    };
    return edgeZIndex(edge(), end(edge().source), end(edge().target), store.zIndexSettings());
  });

  return (
    <Show when={position.value !== null}>
      <svg class="sinflow__edge-layer" style={`z-index:${z.value}`}>
        <g
          ref={(element: SVGGElement | null) => {
            group = element;
            attributes = new Set();
            syncAttributes();
          }}
          class={edgeClass(edge())}
          data-id={edge().id}
          role={edge().ariaRole ?? (focusable() ? "group" : "img")}
          aria-roledescription="edge"
          aria-label={edge().ariaLabel ?? `Edge from ${edge().source} to ${edge().target}`}
          aria-describedby={focusable() ? `${store.id}-edge-desc` : undefined}
        >
          <Dynamic
            component={resolved.value ?? BezierEdge}
            id={edge().id}
            type={edge().type}
            source={edge().source}
            target={edge().target}
            sourceHandleId={edge().sourceHandle ?? null}
            targetHandleId={edge().targetHandle ?? null}
            sourceX={position.value?.sourceX ?? 0}
            sourceY={position.value?.sourceY ?? 0}
            targetX={position.value?.targetX ?? 0}
            targetY={position.value?.targetY ?? 0}
            sourcePosition={position.value?.sourcePosition ?? "bottom"}
            targetPosition={position.value?.targetPosition ?? "top"}
            data={edge().data}
            selected={edge().selected === true}
            animated={edge().animated === true}
            selectable={edge().selectable !== false}
            deletable={edge().deletable !== false}
            label={edge().label}
            labelStyle={edge().labelStyle}
            labelShowBg={edge().labelShowBg}
            labelBgStyle={edge().labelBgStyle}
            labelBgPadding={edge().labelBgPadding}
            labelBgBorderRadius={edge().labelBgBorderRadius}
            markerStart={markerUrl(edge().markerStart, store.id)}
            markerEnd={markerUrl(edge().markerEnd, store.id)}
            interactionWidth={edge().interactionWidth}
            class={edge().class}
            style={edge().style}
          />
          <Show when={canReconnect(edge(), "source", props.edgesReconnectable !== false && store.interactive())}>
            <circle
              class="sinflow__edge-reconnect"
              data-end="source"
              cx={position.value?.sourceX ?? 0}
              cy={position.value?.sourceY ?? 0}
              r={props.reconnectRadius ?? 10}
            />
          </Show>
          <Show when={canReconnect(edge(), "target", props.edgesReconnectable !== false && store.interactive())}>
            <circle
              class="sinflow__edge-reconnect"
              data-end="target"
              cx={position.value?.targetX ?? 0}
              cy={position.value?.targetY ?? 0}
              r={props.reconnectRadius ?? 10}
            />
          </Show>
        </g>
      </svg>
    </Show>
  );
});

/**
 * Draws the marker definitions, then every edge, keyed by id, each in its own
 * SVG layer carrying its z-index (so a sub flow's edges can rise above their
 * parent), then the connection line; all under nodes of the same z. Internal:
 * part of `SinFlow`.
 */
export const EdgeRenderer = cc<EdgeRendererProps>((props) => {
  const store = useStoreApi();
  const known = new Map<string, MarkerDefinition>();
  const markers = computed(() =>
    collectMarkers(store.edges(), store.id).map((definition) => {
      const existing = known.get(definition.id);
      if (existing) return existing;
      known.set(definition.id, definition);
      return definition;
    }),
  );
  const visibility = new WeakMap<Entry<Edge>, Computed<boolean>>();
  const visible = (entry: Entry<Edge>) => {
    const known = visibility.get(entry);
    if (known) return known.value;
    const created = computed(() => {
      const source = store.internalNode(entry.value.value.source);
      const target = store.internalNode(entry.value.value.target);
      return !source || !target || isEdgeVisible(source.rect(), target.rect(), store.renderArea());
    });
    visibility.set(entry, created);
    return created.value;
  };
  let last: readonly Entry<Edge>[] | undefined;
  const drawn = computed(() => {
    const all = store.edgeEntries();
    last = store.renderArea() === null ? all : sameItemsOr(last, all.filter(visible));
    return last;
  });
  return (
    <>
      <svg class="sinflow__edges">
        <defs>
          <For each={markers.value} by={(definition) => definition.id}>
            {(definition) => <MarkerSymbol definition={definition} />}
          </For>
        </defs>
      </svg>
      <For each={drawn.value} by={(entry) => entry.id}>
        {(entry) => (
          <EdgeWrapper
            entry={entry}
            edgeTypes={props.edgeTypes}
            onError={props.onError}
            edgesReconnectable={props.edgesReconnectable}
            reconnectRadius={props.reconnectRadius}
          />
        )}
      </For>
      <svg class="sinflow__edges sinflow__connection-layer">
        <ConnectionLine type={props.connectionLineType} component={props.connectionLineComponent} style={props.connectionLineStyle} />
      </svg>
    </>
  );
});
