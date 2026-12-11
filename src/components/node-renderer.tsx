import { cc, onMounted, onUnmounted, provide } from "sinwan/component";
import { Dynamic, For, Show } from "sinwan/control-flow";
import { computed, effect, untrack, type Computed } from "sinwan/reactivity";
import { parentProblem } from "../core/bounds";
import { useStoreApi } from "../hooks/context";
import { Position } from "../types/geometry";
import type { Handle, HandleType, Node } from "../types/nodes";
import type { InternalNode } from "../types/store";
import { DefaultNode } from "./builtin-nodes";
import { applyDomAttributes } from "./dom-attributes";
import { NODE_ID_KEY } from "./node-id";
import { isNodeVisible, sameItemsOr } from "../store/visibility";
import { resolveNodeType } from "./resolve";
import type { OnError } from "./types";

type NodeRendererProps = { nodeTypes: object | undefined; onError: OnError };

type NodeWrapperProps = NodeRendererProps & { internal: InternalNode };

const POSITIONS: readonly string[] = Object.values(Position);

function isPosition(value: string | undefined): value is Position {
  return value !== undefined && POSITIONS.includes(value);
}

function isHandleType(value: string | undefined): value is HandleType {
  return value === "source" || value === "target";
}

/**
 * The handles inside a node element, relative to its top-left corner in flow
 * units (screen pixels divided by `zoom`). Only handles of this node count,
 * so a flow nested in a node does not add its handles. Internal: the node
 * wrapper's measurement.
 */
export function measureHandles(element: HTMLElement, nodeId: string, zoom: number): Handle[] {
  const box = element.getBoundingClientRect();
  return [...element.querySelectorAll<HTMLElement>(".sinflow__handle")].flatMap((handle) => {
    const { handletype, handlepos, handleid, nodeid } = handle.dataset;
    if (nodeid !== nodeId || !isHandleType(handletype) || !isPosition(handlepos)) return [];
    const rect = handle.getBoundingClientRect();
    return [
      {
        id: handleid ? handleid : null,
        nodeId,
        type: handletype,
        position: handlepos,
        x: (rect.left - box.left) / zoom,
        y: (rect.top - box.top) / zoom,
        width: rect.width / zoom,
        height: rect.height / zoom,
      },
    ];
  });
}

/** The wrapper's inline style: placement, the drawn z-index (`InternalNode.z`) and the node's own size and style. Internal: the node wrapper. */
export function nodeStyle(node: Node, x: number, y: number, z: number): string {
  const width = node.width === undefined ? "" : `width:${node.width}px;`;
  const height = node.height === undefined ? "" : `height:${node.height}px;`;
  return `transform:translate(${x}px,${y}px);z-index:${z};${width}${height}${node.style ?? ""}`;
}

/** The wrapper's classes: kind, selection and the node's own `class`. Internal: the node wrapper. */
export function nodeClass(node: Node): string {
  const selected = node.selected ? " selected" : "";
  const own = node.class ? ` ${node.class}` : "";
  return `sinflow__node sinflow__node-${node.type ?? "default"}${selected}${own}`;
}

const NodeWrapper = cc<NodeWrapperProps>((props) => {
  const store = useStoreApi();
  const id = props.internal.id;
  provide(NODE_ID_KEY, id);
  const node = () => props.internal.node();
  const rect = () => props.internal.rect();
  let element: HTMLElement | null = null;

  const measure = () => {
    if (!element || !element.isConnected) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (width === 0 || height === 0) return;
    const { measured } = untrack(node);
    if (measured?.width !== width || measured?.height !== height) {
      store.triggerNodeChanges([{ type: "dimensions", id, dimensions: { width, height } }]);
    }
    store.setNodeHandles(id, measureHandles(element, id, untrack(store.viewport).zoom));
  };

  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  let attributes: ReadonlySet<string> = new Set();
  const syncAttributes = () => {
    if (element) attributes = applyDomAttributes(element, untrack(node).domAttributes, attributes);
  };
  effect(() => {
    void node().domAttributes;
    untrack(syncAttributes);
  });
  const setElement = (next: HTMLElement | null) => {
    if (element) observer?.unobserve(element);
    element = next;
    attributes = new Set();
    if (element) observer?.observe(element);
    syncAttributes();
  };
  const focusable = () => node().focusable ?? store.nodesFocusable();
  const unregister = store.registerNodeInternals(id, measure);
  onMounted(measure);
  onUnmounted(() => {
    unregister();
    observer?.disconnect();
  });

  const typeKey = computed(() => node().type ?? "default");
  const resolved = computed(() => resolveNodeType(props.nodeTypes, typeKey.value));
  let reported = "";
  effect(() => {
    const missing = resolved.value === null ? typeKey.value : "";
    if (missing !== "" && missing !== reported) {
      untrack(() => props.onError("node-type-missing", `node type "${missing}" is not in nodeTypes; drawing node "${id}" as "default"`));
    }
    reported = missing;
  });
  let parentReported = false;
  effect(() => {
    const problem = parentProblem(node(), store.lookup);
    const parentId = node().parentId;
    if (problem && !parentReported) {
      const reason = problem === "missing" ? "does not exist" : "makes a parent cycle";
      untrack(() => props.onError("node-parent-missing", `parent "${parentId}" of node "${id}" ${reason}; drawing it as a top-level node`));
    }
    parentReported = problem !== null;
  });

  return (
    <Show when={!node().hidden}>
      <div
        ref={setElement}
        class={nodeClass(node())}
        style={nodeStyle(node(), rect().x, rect().y, props.internal.z())}
        data-id={id}
        tabIndex={focusable() ? 0 : undefined}
        role={node().ariaRole ?? (focusable() ? "group" : undefined)}
        aria-roledescription="node"
        aria-label={node().ariaLabel}
        aria-describedby={focusable() ? `${store.id}-node-desc` : undefined}
      >
        <Dynamic
          component={resolved.value ?? DefaultNode}
          id={id}
          type={node().type}
          data={node().data}
          selected={node().selected === true}
          dragging={node().dragging === true}
          draggable={store.nodesDraggable() && node().draggable !== false}
          selectable={store.elementsSelectable() && node().selectable !== false}
          deletable={node().deletable !== false}
          isConnectable={store.nodesConnectable() && node().connectable !== false}
          positionAbsoluteX={rect().x}
          positionAbsoluteY={rect().y}
          width={rect().width}
          height={rect().height}
          zIndex={props.internal.z()}
          parentId={node().parentId}
          dragHandle={node().dragHandle}
          sourcePosition={node().sourcePosition}
          targetPosition={node().targetPosition}
        />
      </div>
    </Show>
  );
});

/**
 * Draws every node, keyed by id, so a node's row and component stay mounted
 * while it changes; with `onlyRenderVisibleElements`, only the nodes in view
 * (`isNodeVisible`). Internal: part of `SinFlow`.
 */
export const NodeRenderer = cc<NodeRendererProps>((props) => {
  const store = useStoreApi();
  const visibility = new WeakMap<InternalNode, Computed<boolean>>();
  const visible = (internal: InternalNode) => {
    const known = visibility.get(internal);
    if (known) return known.value;
    const created = computed(() => isNodeVisible(internal.node(), internal.rect(), store.renderArea()));
    visibility.set(internal, created);
    return created.value;
  };
  let last: readonly InternalNode[] | undefined;
  const drawn = computed(() => {
    const all = store.internalNodes();
    last = store.renderArea() === null ? all : sameItemsOr(last, all.filter(visible));
    return last;
  });
  return (
    <div class="sinflow__nodes">
      <For each={drawn.value} by={(internal) => internal.id}>
        {(internal) => <NodeWrapper internal={internal} nodeTypes={props.nodeTypes} onError={props.onError} />}
      </For>
    </div>
  );
});
