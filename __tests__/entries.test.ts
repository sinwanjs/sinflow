import { expect, test } from "bun:test";
import * as core from "../src/core";
import * as main from "../src";
import * as types from "../src/types";

const CORE_EXPORTS = [
  "addEdge",
  "applyEdgeChanges",
  "applyNodeChanges",
  "getBezierPath",
  "getConnectedEdges",
  "getIncomers",
  "getNodesBounds",
  "getOutgoers",
  "getSimpleBezierPath",
  "getSmoothStepPath",
  "getStraightPath",
  "getViewportForBounds",
  "isEdge",
  "isNode",
  "reconnectEdge",
];

const TYPES_RUNTIME_EXPORTS = ["BackgroundVariant", "ConnectionLineType", "ConnectionMode", "MarkerType", "PanOnScrollMode", "Position", "ResizeControlVariant", "SelectionMode"];

const MAIN_ONLY_EXPORTS = [
  "Background",
  "BaseEdge",
  "ControlButton",
  "Controls",
  "EdgeLabelRenderer",
  "EdgeText",
  "EdgeToolbar",
  "Handle",
  "MiniMap",
  "NodeResizeControl",
  "NodeResizer",
  "NodeToolbar",
  "Panel",
  "ViewportPortal",
  "SinFlow",
  "SinFlowProvider",
  "useConnection",
  "useHandleConnections",
  "useInternalNode",
  "useKeyPress",
  "useNodeConnections",
  "useNodeId",
  "useNodesInitialized",
  "useUpdateNodeInternals",
  "useEdges",
  "useEdgesState",
  "useNodes",
  "useNodesData",
  "useNodesState",
  "useOnSelectionChange",
  "useOnViewportChange",
  "useSinFlow",
  "useStore",
  "useStoreApi",
  "useViewport",
];

test("sinflow/core exports exactly the 15 utilities", () => {
  expect(Object.keys(core).sort()).toEqual(CORE_EXPORTS);
});

test("sinflow/types exports only its constant objects at runtime", () => {
  expect(Object.keys(types).sort()).toEqual(TYPES_RUNTIME_EXPORTS);
});

test("sinflow re-exports core and types, and adds the provider and hooks", () => {
  expect(Object.keys(main).sort()).toEqual([...CORE_EXPORTS, ...TYPES_RUNTIME_EXPORTS, ...MAIN_ONLY_EXPORTS].sort());
  expect(main.getBezierPath).toBe(core.getBezierPath);
  expect(main.Position).toBe(types.Position);
});
