import { cc, type SinwanNode } from "sinwan/component";
import { useStoreApi } from "../hooks/context";
import { createSinFlowInstance } from "../store/instance";
import type { PanelPosition } from "../types/plugins";
import type { FitViewOptions } from "../types/store";
import { Panel } from "./panel";

/** Props of `ControlButton`: a button styled like the built-in controls. */
export type ControlButtonProps = {
  onClick?: ((event: MouseEvent) => void) | undefined;
  disabled?: boolean | undefined;
  pressed?: boolean | undefined;
  title?: string | undefined;
  ariaLabel?: string | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/** Props of `Controls`. Callbacks run after the control acted, with the click event. */
export type ControlsProps = {
  showZoom?: boolean | undefined;
  showFitView?: boolean | undefined;
  showInteractive?: boolean | undefined;
  fitViewOptions?: FitViewOptions | undefined;
  onZoomIn?: ((event: MouseEvent) => void) | undefined;
  onZoomOut?: ((event: MouseEvent) => void) | undefined;
  onFitView?: ((event: MouseEvent) => void) | undefined;
  onInteractiveChange?: ((interactive: boolean) => void) | undefined;
  position?: PanelPosition | undefined;
  orientation?: "horizontal" | "vertical" | undefined;
  ariaLabel?: string | undefined;
  class?: string | undefined;
  style?: string | undefined;
  children?: SinwanNode;
};

/** A button for `Controls`; put your own ones inside `<Controls>`. */
export const ControlButton = cc<ControlButtonProps>((props) => (
  <button
    type="button"
    class={`sinflow__controls-button${props.class ? ` ${props.class}` : ""}`}
    style={props.style}
    title={props.title}
    aria-label={props.ariaLabel ?? props.title}
    disabled={props.disabled === true}
    aria-pressed={props.pressed === undefined ? undefined : props.pressed ? "true" : "false"}
    onClick={(event: MouseEvent) => props.onClick?.(event)}
  >
    {props.children}
  </button>
));

const Icon = cc<{ d: string }>((props) => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <path d={props.d} />
  </svg>
));

const PLUS = "M16 6v20M6 16h20";
const MINUS = "M6 16h20";
const FIT = "M5 12V5h7M20 5h7v7M27 20v7h-7M12 27H5v-7";
const LOCKED = "M9 15h14v11H9zM11.5 15v-4a4.5 4.5 0 0 1 9 0v4";
const UNLOCKED = "M9 15h14v11H9zM11.5 15v-4a4.5 4.5 0 0 1 8.6-1.9";

/**
 * Zoom in, zoom out, fit view and lock buttons in a panel (bottom-left by
 * default). Zoom buttons are disabled at the zoom limits. The lock turns off
 * dragging, connecting and selecting for the whole flow (`store.interactive`)
 * without changing your props. Put it inside `SinFlow`.
 */
export const Controls = cc<ControlsProps>((props) => {
  const store = useStoreApi();
  const instance = createSinFlowInstance(store);
  const zoomIn = (event: MouseEvent) => {
    void instance.zoomIn();
    props.onZoomIn?.(event);
  };
  const zoomOut = (event: MouseEvent) => {
    void instance.zoomOut();
    props.onZoomOut?.(event);
  };
  const fitView = (event: MouseEvent) => {
    void instance.fitView(props.fitViewOptions);
    props.onFitView?.(event);
  };
  const toggle = () => {
    const next = !store.interactive();
    store.setInteractive(next);
    props.onInteractiveChange?.(next);
  };
  return (
    <Panel
      position={props.position ?? "bottom-left"}
      class={`sinflow__controls ${props.orientation ?? "vertical"}${props.class ? ` ${props.class}` : ""}`}
      style={props.style}
    >
      <div role="toolbar" aria-label={props.ariaLabel ?? store.ariaLabelConfig()["controls.ariaLabel"]} class="sinflow__controls-group">
        {props.showZoom === false ? null : (
          <>
            <ControlButton
              class="sinflow__controls-zoomin"
              title={store.ariaLabelConfig()["controls.zoomIn.ariaLabel"]}
              disabled={store.viewport().zoom >= store.maxZoom()}
              onClick={zoomIn}
            >
              <Icon d={PLUS} />
            </ControlButton>
            <ControlButton
              class="sinflow__controls-zoomout"
              title={store.ariaLabelConfig()["controls.zoomOut.ariaLabel"]}
              disabled={store.viewport().zoom <= store.minZoom()}
              onClick={zoomOut}
            >
              <Icon d={MINUS} />
            </ControlButton>
          </>
        )}
        {props.showFitView === false ? null : (
          <ControlButton class="sinflow__controls-fitview" title={store.ariaLabelConfig()["controls.fitView.ariaLabel"]} onClick={fitView}>
            <Icon d={FIT} />
          </ControlButton>
        )}
        {props.showInteractive === false ? null : (
          <ControlButton
            class="sinflow__controls-interactive"
            title={store.ariaLabelConfig()["controls.interactive.ariaLabel"]}
            pressed={!store.interactive()}
            onClick={toggle}
          >
            <Icon d={store.interactive() ? UNLOCKED : LOCKED} />
          </ControlButton>
        )}
        {props.children}
      </div>
    </Panel>
  );
});
