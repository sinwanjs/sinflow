import { cc } from "sinwan/component";
import { computed } from "sinwan/reactivity";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  EdgeToolbar,
  getBezierPath,
  NodeResizer,
  NodeToolbar,
  ControlButton,
  Controls,
  Handle,
  MiniMap,
  Panel,
  ViewportPortal,
  MarkerType,
  Position,
  SinFlow,
  addEdge,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "../src";

type TaskNode = Node<{ title: string; done: boolean }, "task">;
type AppNode = TaskNode | Node<{ label: string }, "input" | "output" | "default">;

const TaskCard = cc<NodeProps<TaskNode>>((props) => (
  <div class={props.data.done ? "task done" : "task"}>
    <NodeResizer minWidth={120} minHeight={50} isVisible={props.selected} />
    <NodeToolbar>
      <span class="note">{props.data.title}</span>
    </NodeToolbar>
    <Handle type="target" position={Position.Left} />
    <strong>{props.data.title}</strong>
    <span>{props.data.done ? "done" : "open"}</span>
    <Handle type="source" position={Position.Right} id="next" />
    <Handle type="source" position={Position.Bottom} id="fail" />
  </div>
));

const nodeTypes: NodeTypes<AppNode> = { task: TaskCard };

const LabeledEdge = cc<EdgeProps>((props) => {
  const edge = computed(() => getBezierPath(props));
  return (
    <>
      <BaseEdge path={edge.value[0]} markerEnd={props.markerEnd} />
      <EdgeLabelRenderer>
        <div class="edge-chip nopan" style={`transform:translate(-50%,-50%) translate(${edge.value[1]}px,${edge.value[2]}px)`}>
          retry
        </div>
      </EdgeLabelRenderer>
      <EdgeToolbar edgeId={props.id} x={edge.value[1]} y={edge.value[2] + 24}>
        <span class="note">edge {props.id}</span>
      </EdgeToolbar>
    </>
  );
});

const edgeTypes: EdgeTypes<Edge> = { labeled: LabeledEdge };

const initialEdges: Edge[] = [
  { id: "start-fetch", source: "start", target: "fetch", markerEnd: { type: MarkerType.ArrowClosed } },
  { id: "fetch-parse", source: "fetch", sourceHandle: "next", target: "parse", type: "smoothstep", label: "ok", animated: true },
  { id: "fetch-retry", source: "fetch", sourceHandle: "fail", target: "retry", type: "labeled", markerEnd: { type: MarkerType.Arrow, color: "#d33" } },
  { id: "parse-end", source: "parse", sourceHandle: "next", target: "end", type: "straight" },
];

export const App = cc(() => {

  const [nodes, setNodes, onNodesChange] = useNodesState<AppNode>([
    { id: "start", type: "input", position: { x: 0, y: 120 }, data: { label: "Start" } },
    { id: "fetch", type: "task", position: { x: 220, y: 100 }, data: { title: "Fetch orders", done: true } },
    { id: "parse", type: "task", position: { x: 500, y: 40 }, data: { title: "Parse rows", done: false } },
    { id: "retry", type: "default", position: { x: 260, y: 300 }, data: { label: "Retry later" } },
    { id: "end", type: "output", position: { x: 820, y: 60 }, data: { label: "Done" } },
  ]);

  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);

  return (
    <div class="playground">
      <header>
        <strong>sinflow playground</strong>
        <span>{nodes.value.length} nodes</span>
        <span>{edges.value.length} edges</span>
        <span>selected: {nodes.value.filter((node) => node.selected).map((node) => node.id).join(", ") || "none"}</span>
      </header>
      <SinFlow
        nodes={nodes.value}
        edges={edges.value}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={(connection) => setEdges((current) => addEdge({ ...connection, id: `e-${current.length + 1}` }, current))}
        onReconnect={(edge, connection) => setEdges((current) => reconnectEdge(edge, connection, current))}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        snapToGrid
        snapGrid={[10, 10]}
        fitView
      >
        <Background variant={BackgroundVariant.Dots} gap={20} />
        <Controls>
          <ControlButton
            title="Mark all done"
            onClick={() =>
              setNodes((current) => current.map((node) => (node.type === "task" ? { ...node, data: { ...node.data, done: true } } : node)))
            }
          >
            <span>✓</span>
          </ControlButton>
        </Controls>
        <MiniMap<AppNode> pannable zoomable nodeColor={(node) => (node.type === "task" ? "#bde5d0" : "#e2e2e2")} />
        <Panel position="top-right">
          <span class="note">drag, connect, box-select with Shift</span>
        </Panel>
        <ViewportPortal>
          <div class="flow-note" style="transform:translate(0px,-60px)">flow origin (0, 0)</div>
        </ViewportPortal>
      </SinFlow>
    </div>
  );
});
