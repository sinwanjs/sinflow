/** Which way an arrow key moved the selected nodes. */
export type ArrowDirection = "up" | "down" | "left" | "right";

/** What `node.a11yDescription.ariaLiveMessage` receives: the direction of a keyboard move and the focused node's new position. */
export type AriaLiveMessageParams = { direction: ArrowDirection; x: number; y: number };

/**
 * Every text sinflow gives assistive technology, keyed like React Flow's.
 * Pass some of them as `SinFlow`'s `ariaLabelConfig` to translate or reword
 * them; the rest keep their English defaults.
 */
export type AriaLabelConfig = {
  /** Describes a focusable node while keyboard support is on. */
  "node.a11yDescription.default": string;
  /** Describes a focusable node while `disableKeyboardA11y` is set. */
  "node.a11yDescription.keyboardDisabled": string;
  /** Announced after an arrow key moved the selected nodes. */
  "node.a11yDescription.ariaLiveMessage": (params: AriaLiveMessageParams) => string;
  /** Describes a focusable edge. */
  "edge.a11yDescription.default": string;
  "controls.ariaLabel": string;
  "controls.zoomIn.ariaLabel": string;
  "controls.zoomOut.ariaLabel": string;
  "controls.fitView.ariaLabel": string;
  "controls.interactive.ariaLabel": string;
  "minimap.ariaLabel": string;
  "handle.ariaLabel": string;
};

/**
 * Extra attributes for a node's wrapper or an edge's `<g>`, such as
 * `aria-roledescription` or `data-testid`. `class`, `style`, `id` and
 * `data-id` belong to the renderer and are ignored; `undefined` leaves an
 * attribute out.
 */
export type DomAttributes = { readonly [name: string]: string | number | boolean | undefined };
