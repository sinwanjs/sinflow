import { cc } from "sinwan/component";
import { Position } from "../types/geometry";
import type { NodeData } from "../types/nodes";
import { Handle } from "./handle";
import type { NodeComponent, NodeProps } from "./types";

/** The text of `data.label` when it is a string or number, else "". Internal: the built-in nodes' label. */
export function nodeLabel(data: NodeData): string {
  const { label } = data;
  return typeof label === "string" || typeof label === "number" ? String(label) : "";
}

/** Target handle on top, `data.label`, source handle below. Internal: node type `"default"`. */
export const DefaultNode = cc<NodeProps>((props) => (
  <>
    <Handle type="target" position={props.targetPosition ?? Position.Top} isConnectable={props.isConnectable} />
    {nodeLabel(props.data)}
    <Handle type="source" position={props.sourcePosition ?? Position.Bottom} isConnectable={props.isConnectable} />
  </>
));

/** `data.label` and a source handle below. Internal: node type `"input"`. */
export const InputNode = cc<NodeProps>((props) => (
  <>
    {nodeLabel(props.data)}
    <Handle type="source" position={props.sourcePosition ?? Position.Bottom} isConnectable={props.isConnectable} />
  </>
));

/** A target handle on top and `data.label`. Internal: node type `"output"`. */
export const OutputNode = cc<NodeProps>((props) => (
  <>
    <Handle type="target" position={props.targetPosition ?? Position.Top} isConnectable={props.isConnectable} />
    {nodeLabel(props.data)}
  </>
));

/** An empty box for grouping child nodes. Internal: node type `"group"`. */
export const GroupNode = cc<NodeProps>(() => null);

/** The node types every flow knows. Internal: used when `nodeTypes` has no component for a type. */
export const BUILTIN_NODE_TYPES: Readonly<Record<string, NodeComponent>> = {
  default: DefaultNode,
  input: InputNode,
  output: OutputNode,
  group: GroupNode,
};
