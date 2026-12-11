/** The palette class `SinFlow` puts on its root: `.sinflow.light` or `.sinflow.dark`. */
export type ColorModeClass = "light" | "dark";

/** `SinFlow`'s `colorMode`: a fixed palette, or `"system"` to follow the browser's `prefers-color-scheme` while the flow is mounted. */
export type ColorMode = ColorModeClass | "system";

/**
 * How `SinFlow` stacks nodes and edges. `"manual"`: only their `zIndex`.
 * `"basic"` (default): selection lifts them too (`elevateNodesOnSelect`,
 * `elevateEdgesOnSelect`). `"auto"`: as `"basic"`, and sub flows stack above
 * their parents, with their edges.
 */
export type ZIndexMode = "auto" | "basic" | "manual";
