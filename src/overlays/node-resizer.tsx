import { cc, onUnmounted, type SinwanNode } from "sinwan/component";
import { Show } from "sinwan/control-flow";
import { untrack } from "sinwan/reactivity";
import { useNodeId } from "../components/node-id";
import { useStoreApi } from "../hooks/context";
import type { NodeChange } from "../types/changes";
import type {
  ControlLinePosition,
  ControlPosition,
  OnResize,
  OnResizeEnd,
  OnResizeStart,
  ResizeControlDirection,
  ResizeParams,
  ShouldResize,
} from "../types/overlays";
import { ResizeControlVariant } from "../types/overlays";
import { limitToParent, resizeAxes, resizeBox, type ResizeLimits } from "./geometry";

/** The resize options `NodeResizer` and `NodeResizeControl` share. Sizes are in flow units. */
export type ResizeOptions = {
  nodeId?: string | undefined;
  color?: string | undefined;
  minWidth?: number | undefined;
  minHeight?: number | undefined;
  maxWidth?: number | undefined;
  maxHeight?: number | undefined;
  keepAspectRatio?: boolean | undefined;
  autoScale?: boolean | undefined;
  shouldResize?: ShouldResize | undefined;
  onResizeStart?: OnResizeStart | undefined;
  onResize?: OnResize | undefined;
  onResizeEnd?: OnResizeEnd | undefined;
};

/** Props of `NodeResizeControl`: one control, a corner or side square (`handle`) or a whole side (`line`). */
export type NodeResizeControlProps = ResizeOptions & {
  position?: ControlPosition | undefined;
  variant?: ResizeControlVariant | undefined;
  resizeDirection?: ResizeControlDirection | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/** Props of `NodeResizer`: the four side lines and four corner handles, and their looks. */
export type NodeResizerProps = ResizeOptions & {
  isVisible?: boolean | undefined;
  handleClassName?: string | undefined;
  handleStyle?: string | undefined;
  lineClassName?: string | undefined;
  lineStyle?: string | undefined;
};

/** The node changes of one resize step: a position change when the left or top edge moved, then the new size. Internal: resize controls. */
export function resizeChanges(id: string, start: ResizeParams, next: ResizeParams, resizing: boolean): NodeChange[] {
  const moved = next.x !== start.x || next.y !== start.y;
  return [
    ...(moved ? [{ type: "position" as const, id, position: { x: next.x, y: next.y } }] : []),
    { type: "dimensions", id, dimensions: { width: next.width, height: next.height }, resizing, setAttributes: true },
  ];
}

const LINES: readonly ControlLinePosition[] = ["top", "right", "bottom", "left"];
const CORNERS: readonly ControlPosition[] = ["top-left", "top-right", "bottom-left", "bottom-right"];

/**
 * One resize control for a node. Dragging it moves the node's edges on its
 * axes and reports each step as a `position` change (left or top edge) and a
 * `dimensions` change with `setAttributes`, so the node's `width`/`height`
 * follow. It never starts a canvas gesture. Put it in a node component, or
 * pass `nodeId`.
 */
export const NodeResizeControl = cc<NodeResizeControlProps>((props) => {
  const store = useStoreApi();
  const ownId = useNodeId();
  const id = () => props.nodeId ?? ownId;
  const variant = () => props.variant ?? ResizeControlVariant.Handle;
  const position = (): ControlPosition => props.position ?? (variant() === ResizeControlVariant.Line ? "right" : "bottom-right");
  let stop: (() => void) | null = null;
  let cancel: (() => void) | null = null;

  const onPointerDown = (event: PointerEvent) => {
    const nodeId = id();
    const internal = nodeId === null ? undefined : untrack(() => store.internalNode(nodeId));
    if (event.button !== 0 || stop !== null || !internal) return;
    event.preventDefault();
    const node = untrack(internal.node);
    const rect = untrack(internal.rect);
    const start: ResizeParams = { x: node.position.x, y: node.position.y, width: rect.width, height: rect.height };
    const axes = resizeAxes(position(), props.resizeDirection);
    const base: ResizeLimits = {
      minWidth: props.minWidth ?? 10,
      minHeight: props.minHeight ?? 10,
      maxWidth: props.maxWidth ?? Number.MAX_VALUE,
      maxHeight: props.maxHeight ?? Number.MAX_VALUE,
    };
    const parent = node.extent === "parent" && node.parentId !== undefined ? untrack(() => store.internalNode(node.parentId ?? "")) : undefined;
    const limits = parent ? limitToParent(start, axes, base, untrack(parent.rect)) : base;
    const origin = { x: event.clientX, y: event.clientY };
    const pointerId = event.pointerId;
    let last = start;
    props.onResizeStart?.(event, start);
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const zoom = untrack(store.viewport).zoom;
      const box = resizeBox(start, { x: (next.clientX - origin.x) / zoom, y: (next.clientY - origin.y) / zoom }, axes, limits, props.keepAspectRatio === true);
      if (box.x === last.x && box.y === last.y && box.width === last.width && box.height === last.height) return;
      const params = { ...box, direction: axes };
      if (props.shouldResize?.(next, params) === false) return;
      store.triggerNodeChanges(resizeChanges(internal.id, last, box, true));
      last = box;
      props.onResize?.(next, params);
    };
    const end = (finish: PointerEvent) => {
      if (finish.pointerId !== pointerId) return;
      stop?.();
      store.triggerNodeChanges([{ type: "dimensions", id: internal.id, resizing: false }]);
      props.onResizeEnd?.(finish, last);
    };
    stop = () => {
      stop = null;
      cancel = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    cancel = () => {
      stop?.();
      store.triggerNodeChanges([{ type: "dimensions", id: internal.id, resizing: false }]);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  onUnmounted(() => cancel?.());

  const scale = () => (props.autoScale === false || variant() === ResizeControlVariant.Line ? 1 : 1 / store.viewport().zoom);
  const style = () =>
    `--sinflow-resize-scale:${scale()};${props.color ? `--sinflow-resize-color:${props.color};` : ""}${props.style ?? ""}`;
  return (
    <div
      class={`sinflow__resize-control nopan nodrag ${variant()} ${position().replace("-", " ")}${props.class ? ` ${props.class}` : ""}`}
      style={style()}
      data-position={position()}
      onPointerDown={onPointerDown}
    >
      {props.children}
    </div>
  );
});

/**
 * Resize controls on every side and corner of a node: four lines and four
 * handles (`NodeResizeControl`), with shared limits and callbacks. Shown
 * while `isVisible` is not false. Put it in a node component.
 */
export const NodeResizer = cc<NodeResizerProps>((props) => (
  <Show when={props.isVisible !== false}>
    {LINES.map((position) => (
      <NodeResizeControl
        position={position}
        variant={ResizeControlVariant.Line}
        nodeId={props.nodeId}
        color={props.color}
        minWidth={props.minWidth}
        minHeight={props.minHeight}
        maxWidth={props.maxWidth}
        maxHeight={props.maxHeight}
        keepAspectRatio={props.keepAspectRatio}
        autoScale={props.autoScale}
        shouldResize={props.shouldResize}
        onResizeStart={props.onResizeStart}
        onResize={props.onResize}
        onResizeEnd={props.onResizeEnd}
        class={props.lineClassName}
        style={props.lineStyle}
      />
    ))}
    {CORNERS.map((position) => (
      <NodeResizeControl
        position={position}
        variant={ResizeControlVariant.Handle}
        nodeId={props.nodeId}
        color={props.color}
        minWidth={props.minWidth}
        minHeight={props.minHeight}
        maxWidth={props.maxWidth}
        maxHeight={props.maxHeight}
        keepAspectRatio={props.keepAspectRatio}
        autoScale={props.autoScale}
        shouldResize={props.shouldResize}
        onResizeStart={props.onResizeStart}
        onResize={props.onResize}
        onResizeEnd={props.onResizeEnd}
        class={props.handleClassName}
        style={props.handleStyle}
      />
    ))}
  </Show>
));
