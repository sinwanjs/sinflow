import type { AriaLabelConfig } from "../types/a11y";

/** The English texts sinflow uses when `ariaLabelConfig` leaves a key out. */
export const DEFAULT_ARIA_LABEL_CONFIG: AriaLabelConfig = {
  "node.a11yDescription.default":
    "Press enter or space to select a node. You can then use the arrow keys to move the node around. Press delete to remove it and escape to cancel.",
  "node.a11yDescription.keyboardDisabled": "Select a node with the pointer. Press delete to remove the selected nodes.",
  "node.a11yDescription.ariaLiveMessage": ({ direction, x, y }) => `Moved selected node ${direction}. New position, x: ${x}, y: ${y}`,
  "edge.a11yDescription.default": "Press enter or space to select an edge. You can then press delete to remove it or escape to cancel.",
  "controls.ariaLabel": "Control Panel",
  "controls.zoomIn.ariaLabel": "Zoom In",
  "controls.zoomOut.ariaLabel": "Zoom Out",
  "controls.fitView.ariaLabel": "Fit View",
  "controls.interactive.ariaLabel": "Toggle Interactivity",
  "minimap.ariaLabel": "Mini Map",
  "handle.ariaLabel": "Handle",
};

/** The defaults with every key `config` sets to a value replaced (an `undefined` value keeps the default). Internal: `store.ariaLabelConfig()`. */
export function withAriaLabelDefaults(config: Partial<AriaLabelConfig> | undefined): AriaLabelConfig {
  const pick = <K extends keyof AriaLabelConfig>(key: K): AriaLabelConfig[K] => config?.[key] ?? DEFAULT_ARIA_LABEL_CONFIG[key];
  return {
    "node.a11yDescription.default": pick("node.a11yDescription.default"),
    "node.a11yDescription.keyboardDisabled": pick("node.a11yDescription.keyboardDisabled"),
    "node.a11yDescription.ariaLiveMessage": pick("node.a11yDescription.ariaLiveMessage"),
    "edge.a11yDescription.default": pick("edge.a11yDescription.default"),
    "controls.ariaLabel": pick("controls.ariaLabel"),
    "controls.zoomIn.ariaLabel": pick("controls.zoomIn.ariaLabel"),
    "controls.zoomOut.ariaLabel": pick("controls.zoomOut.ariaLabel"),
    "controls.fitView.ariaLabel": pick("controls.fitView.ariaLabel"),
    "controls.interactive.ariaLabel": pick("controls.interactive.ariaLabel"),
    "minimap.ariaLabel": pick("minimap.ariaLabel"),
    "handle.ariaLabel": pick("handle.ariaLabel"),
  };
}
