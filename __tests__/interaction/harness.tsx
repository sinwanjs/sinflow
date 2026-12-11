import { cc } from "sinwan/component";
import { flushSync } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { SinFlow, type SinFlowProps } from "../../src/components/sin-flow";
import { useStoreApi } from "../../src/hooks/context";
import { useSinFlow } from "../../src/hooks/use-store";
import type { FlowStore } from "../../src/store/flow-store";
import type { Edge } from "../../src/types/edges";
import type { Node } from "../../src/types/nodes";
import type { SinFlowInstance } from "../../src/types/store";
import { flush } from "../helpers";

export type Harness = {
  store: FlowStore;
  flow: SinFlowInstance;
  pane: HTMLElement;
  node(id: string): HTMLElement;
  edge(id: string): Element;
  handle(nodeId: string, type: "source" | "target", id?: string): HTMLElement;
  anchor(edgeId: string, end: "source" | "target"): Element;
  unmount(): void;
};

export type PointerInit = { button?: number; pointerId?: number; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

export async function settle(): Promise<void> {
  flushSync();
  await flush();
  flushSync();
}

function find<T extends Element>(root: ParentNode, selector: string, guard: (value: Element) => value is T): T {
  const found = root.querySelector(selector);
  if (!found || !guard(found)) throw new Error(`missing ${selector}`);
  return found;
}

const isHtml = (value: Element): value is HTMLElement => value instanceof HTMLElement;
const isElement = (value: Element): value is Element => value instanceof Element;

export const box = (id: string, x: number, y: number, extra: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: id },
  ...extra,
});

/** Mounts a flow with `props` and returns handles on it. Nodes are 100 by 40 with handles on their sides (`standardLayout`). */
export async function mountFlow(props: SinFlowProps<Node, Edge>): Promise<Harness> {
  let store: FlowStore | undefined;
  let flow: SinFlowInstance | undefined;
  const Probe = cc(() => {
    store = useStoreApi();
    flow = useSinFlow();
    return null;
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = mount(
    cc(() => (
      <SinFlow {...props}>
        <Probe />
        <button class="plugin">plugin</button>
        {props.children}
      </SinFlow>
    )),
    host,
  );
  await settle();
  if (!store || !flow) throw new Error("flow did not mount");
  const pane = find(host, ".sinflow", isHtml);
  return {
    store,
    flow,
    pane,
    node: (id) => find(host, `.sinflow__node[data-id="${id}"]`, isHtml),
    edge: (id) => find(host, `.sinflow__edge[data-id="${id}"]`, isElement),
    handle: (nodeId, type, id) =>
      find(host, `.sinflow__node[data-id="${nodeId}"] .sinflow__handle-${type}${id ? `[data-handleid="${id}"]` : ""}`, isHtml),
    anchor: (edgeId, end) => find(host, `.sinflow__edge[data-id="${edgeId}"] .sinflow__edge-reconnect[data-end="${end}"]`, isElement),
    unmount: () => app.unmount(),
  };
}

export function pointer(type: string, x: number, y: number, init: PointerInit = {}): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: init.button ?? 0,
    pointerId: init.pointerId ?? 1,
    shiftKey: init.shiftKey ?? false,
    ctrlKey: init.ctrlKey ?? false,
    metaKey: init.metaKey ?? false,
    altKey: init.altKey ?? false,
  });
}

export function down(target: Element, x: number, y: number, init: PointerInit = {}): void {
  target.dispatchEvent(pointer("pointerdown", x, y, init));
}

export function move(x: number, y: number, init: PointerInit = {}): void {
  window.dispatchEvent(pointer("pointermove", x, y, init));
}

export function up(x: number, y: number, init: PointerInit = {}): void {
  window.dispatchEvent(pointer("pointerup", x, y, init));
}

/** A full press, move and release: a drag from `(x, y)` by `(dx, dy)` in `steps` moves. */
export function drag(target: Element, x: number, y: number, dx: number, dy: number, init: PointerInit = {}, steps = 2): void {
  down(target, x, y, init);
  for (let step = 1; step <= steps; step += 1) move(x + (dx * step) / steps, y + (dy * step) / steps, init);
  up(x + dx, y + dy, init);
}

/** A wheel event; happy-dom's WheelEvent drops the mouse fields of its init, so they are set on the event. */
export function wheel(target: Element, init: WheelEventInit): WheelEvent {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  for (const field of ["clientX", "clientY", "shiftKey", "ctrlKey", "metaKey", "altKey"] as const) {
    Object.defineProperty(event, field, { value: init[field] ?? (field.endsWith("Key") ? false : 0) });
  }
  target.dispatchEvent(event);
  return event;
}

export function key(type: "keydown" | "keyup", keyName: string, target: EventTarget = document): void {
  target.dispatchEvent(new KeyboardEvent(type, { key: keyName, bubbles: true }));
}
