import { cc, onMounted, onUnmounted, type SinwanComponent } from "sinwan/component";
import { Dynamic, For, Show } from "sinwan/control-flow";
import { untrack } from "sinwan/reactivity";
import { useStoreApi } from "../hooks/context";
import { createSinFlowInstance } from "../store/instance";
import type { Dimensions, Rect, Viewport, XYPosition } from "../types/geometry";
import type { Node } from "../types/nodes";
import type { MiniMapNodeProps, PanelPosition } from "../types/plugins";
import { Panel } from "./panel";

/** A node look: one value for every node, or one per node. */
export type MiniMapNodeLook<N extends Node> = string | ((node: N) => string) | undefined;

/** Props of `MiniMap`. Sizes are in pixels; `onClick` gets the flow position under the pointer. */
export type MiniMapProps<N extends Node = Node> = {
  width?: number | undefined;
  height?: number | undefined;
  nodeColor?: MiniMapNodeLook<N>;
  nodeStrokeColor?: MiniMapNodeLook<N>;
  nodeClassName?: MiniMapNodeLook<N>;
  nodeBorderRadius?: number | undefined;
  nodeStrokeWidth?: number | undefined;
  nodeComponent?: SinwanComponent<MiniMapNodeProps> | undefined;
  bgColor?: string | undefined;
  maskColor?: string | undefined;
  maskStrokeColor?: string | undefined;
  maskStrokeWidth?: number | undefined;
  position?: PanelPosition | undefined;
  onClick?: ((event: MouseEvent, position: XYPosition) => void) | undefined;
  onNodeClick?: ((event: MouseEvent, node: N) => void) | undefined;
  pannable?: boolean | undefined;
  zoomable?: boolean | undefined;
  inversePan?: boolean | undefined;
  zoomStep?: number | undefined;
  offsetScale?: number | undefined;
  ariaLabel?: string | undefined;
  class?: string | undefined;
  style?: string | undefined;
};

/** The part of the flow the pane shows, in flow coordinates. Internal: `MiniMap`. */
export function visibleRect(viewport: Viewport, pane: Dimensions): Rect {
  return { x: -viewport.x / viewport.zoom, y: -viewport.y / viewport.zoom, width: pane.width / viewport.zoom, height: pane.height / viewport.zoom };
}

/** The smallest rectangle around all `rects`, or `null` for none. Internal: `MiniMap`. */
export function unionRect(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * The minimap's `viewBox`: `content` (the nodes and the visible part)
 * centered in a box of the element's aspect ratio, with `offsetScale`
 * pixels of margin. Internal: `MiniMap`.
 */
export function miniMapViewBox(content: Rect, width: number, height: number, offsetScale: number): Rect {
  const scale = Math.max(content.width / width, content.height / height) || 1;
  const offset = offsetScale * scale;
  const viewWidth = width * scale;
  const viewHeight = height * scale;
  return {
    x: content.x - (viewWidth - content.width) / 2 - offset,
    y: content.y - (viewHeight - content.height) / 2 - offset,
    width: viewWidth + 2 * offset,
    height: viewHeight + 2 * offset,
  };
}

/** The mask path: a large rectangle around `viewBox` with the visible part cut out (even-odd fill). Internal: `MiniMap`. */
export function maskPath(viewBox: Rect, visible: Rect): string {
  const outer = { x: viewBox.x - viewBox.width, y: viewBox.y - viewBox.height, width: viewBox.width * 3, height: viewBox.height * 3 };
  const box = (rect: Rect) => `M${rect.x},${rect.y}h${rect.width}v${rect.height}h${-rect.width}z`;
  return `${box(outer)}${box(visible)}`;
}

/** Flow units per screen pixel inside an element of `size` showing `viewBox` (SVG `meet` scaling). Internal: `MiniMap`. */
export function flowPerPixel(viewBox: Rect, size: Dimensions): number {
  return Math.max(viewBox.width / size.width, viewBox.height / size.height);
}

const look = <N extends Node>(value: MiniMapNodeLook<N>, node: N): string | undefined => (typeof value === "function" ? value(node) : value);

/** The default minimap node: a rounded rectangle. Internal: `MiniMap`. */
export const MiniMapNode = cc<MiniMapNodeProps>((props) => (
  <rect
    class={`sinflow__minimap-node${props.selected ? " selected" : ""}${props.className ? ` ${props.className}` : ""}`}
    data-id={props.id}
    x={props.x}
    y={props.y}
    width={props.width}
    height={props.height}
    rx={props.borderRadius}
    ry={props.borderRadius}
    shape-rendering={props.shapeRendering}
    style={`${props.color ? `fill:${props.color};` : ""}${props.strokeColor ? `stroke:${props.strokeColor};` : ""}stroke-width:${props.strokeWidth};${props.style ?? ""}`}
    onClick={(event: MouseEvent) => props.onClick?.(event, props.id)}
  />
));

/**
 * An overview of the whole flow in a panel (bottom-right by default): every
 * visible node, and a mask over what the pane does not show. With `pannable`
 * dragging it moves the view, with `zoomable` the wheel zooms the flow.
 * Put it inside `SinFlow`.
 */
export function MiniMap<N extends Node = Node>(props: MiniMapProps<N>) {
  const store = useStoreApi<N>();
  const instance = createSinFlowInstance(store);
  const width = () => props.width ?? 200;
  const height = () => props.height ?? 150;
  const shown = () =>
    store.internalNodes().filter((internal) => {
      const rect = internal.rect();
      return internal.node().hidden !== true && rect.width > 0 && rect.height > 0;
    });
  const visible = () => visibleRect(store.viewport(), store.paneSize());
  const viewBox = () => {
    const nodes = unionRect(shown().map((internal) => internal.rect()));
    const view = visible();
    return miniMapViewBox(nodes ? unionRect([nodes, view]) ?? view : view, width(), height(), props.offsetScale ?? 5);
  };
  let element: SVGSVGElement | null = null;
  let moved = false;
  let wheelTimer: ReturnType<typeof setTimeout> | null = null;

  const measure = (svg: SVGSVGElement) => {
    const box = svg.getBoundingClientRect();
    const size = { width: box.width || width(), height: box.height || height() };
    return { left: box.left, top: box.top, size, ratio: flowPerPixel(untrack(viewBox), size) };
  };

  const toFlow = (event: MouseEvent, svg: SVGSVGElement): XYPosition => {
    const { left, top, size, ratio } = measure(svg);
    const view = untrack(viewBox);
    return {
      x: view.x + view.width / 2 + (event.clientX - (left + size.width / 2)) * ratio,
      y: view.y + view.height / 2 + (event.clientY - (top + size.height / 2)) * ratio,
    };
  };

  const onPointerDown = (event: PointerEvent) => {
    moved = false;
    if (props.pannable !== true || event.button !== 0 || !element) return;
    const { ratio } = measure(element);
    const start = untrack(store.viewport);
    const origin = { x: event.clientX, y: event.clientY };
    const pointerId = event.pointerId;
    const direction = props.inversePan === true ? -1 : 1;
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const dx = next.clientX - origin.x;
      const dy = next.clientY - origin.y;
      if (!moved && dx === 0 && dy === 0) return;
      if (!moved) store.emitViewportMove("start", next);
      moved = true;
      store.setViewport({
        x: start.x - dx * ratio * start.zoom * direction,
        y: start.y - dy * ratio * start.zoom * direction,
        zoom: start.zoom,
      });
      store.emitViewportMove("change", next);
    };
    const up = (last: PointerEvent) => {
      if (last.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (moved) store.emitViewportMove("end", last);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const onWheel = (event: WheelEvent) => {
    if (props.zoomable !== true) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 0.05 : event.deltaMode === 2 ? 1 : 0.002;
    const zoom = untrack(store.viewport).zoom * 2 ** (-event.deltaY * unit * (props.zoomStep ?? 1));
    if (wheelTimer === null) store.emitViewportMove("start", event);
    void instance.zoomTo(zoom);
    store.emitViewportMove("change", event);
    if (wheelTimer !== null) clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      wheelTimer = null;
      store.emitViewportMove("end", event);
    }, 150);
  };

  const onClick = (event: MouseEvent) => {
    if (moved || !element) return;
    props.onClick?.(event, toFlow(event, element));
  };

  const onNodeClick = (event: MouseEvent, id: string) => {
    const node = untrack(() => store.internalNode(id))?.node();
    if (!moved && node) props.onNodeClick?.(event, node);
  };

  onMounted(() => {
    element?.addEventListener("pointerdown", onPointerDown);
    element?.addEventListener("wheel", onWheel, { passive: false });
    element?.addEventListener("click", onClick);
  });
  onUnmounted(() => {
    element?.removeEventListener("pointerdown", onPointerDown);
    element?.removeEventListener("wheel", onWheel);
    element?.removeEventListener("click", onClick);
    if (wheelTimer !== null) clearTimeout(wheelTimer);
  });

  return (
    <Panel
      position={props.position ?? "bottom-right"}
      class={`sinflow__minimap${props.class ? ` ${props.class}` : ""}`}
      style={`${props.bgColor ? `background-color:${props.bgColor};` : ""}${props.style ?? ""}`}
    >
      <svg
        ref={(svg: SVGSVGElement | null) => {
          element = svg;
        }}
        class={`sinflow__minimap-svg${props.zoomable === true ? " nowheel" : ""}${props.pannable === true ? " pannable" : ""}`}
        width={width()}
        height={height()}
        viewBox={`${viewBox().x} ${viewBox().y} ${viewBox().width} ${viewBox().height}`}
        role="img"
        aria-label={props.ariaLabel ?? store.ariaLabelConfig()["minimap.ariaLabel"]}
      >
        <For each={shown()} by={(internal) => internal.id}>
          {(internal) => (
            <Dynamic
              component={props.nodeComponent ?? MiniMapNode}
              id={internal.id}
              x={internal.rect().x}
              y={internal.rect().y}
              width={internal.rect().width}
              height={internal.rect().height}
              borderRadius={props.nodeBorderRadius ?? 5}
              className={look(props.nodeClassName, internal.node()) ?? ""}
              color={look(props.nodeColor, internal.node())}
              strokeColor={look(props.nodeStrokeColor, internal.node())}
              strokeWidth={props.nodeStrokeWidth ?? 2}
              shapeRendering="crispEdges"
              selected={internal.node().selected === true}
              style={undefined}
              onClick={props.onNodeClick ? onNodeClick : undefined}
            />
          )}
        </For>
        <Show when={store.paneSize().width > 0}>
          <path
            class="sinflow__minimap-mask"
            d={maskPath(viewBox(), visible())}
            fill-rule="evenodd"
            style={`${props.maskColor ? `fill:${props.maskColor};` : ""}${props.maskStrokeColor ? `stroke:${props.maskStrokeColor};` : ""}${props.maskStrokeWidth === undefined ? "" : `stroke-width:${props.maskStrokeWidth};`}`}
          />
        </Show>
      </svg>
    </Panel>
  );
}
