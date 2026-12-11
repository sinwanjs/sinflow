# sinflow

Node-based graph editors for [Sinwan](https://sinwanjs.com): the React Flow API rebuilt on fine-grained signals, strictly typed.

> **Status: 1.0.0.** The `SinFlow` canvas with node and edge types, handles, measurement and fit view; pan and zoom, node drag, selection, connect and reconnect, and keyboard delete; `Background`, `Controls`, `MiniMap`, `Panel` and `ViewportPortal`; node and edge toolbars, node resizers and HTML or SVG edge labels; the reactive store and hooks; edge paths and graph utilities; keyboard access with announcements and translatable labels (`ariaLabelConfig`), light, dark or system colors (`colorMode`), z-index modes for selections and sub flows (`zIndexMode`), touch pinch zoom, and `onlyRenderVisibleElements` for large graphs.

```tsx
import "sinflow/style.css";
import { cc } from "sinwan/component";
import { addEdge, Background, Controls, MiniMap, SinFlow, useEdgesState, useNodesState, type Edge, type Node } from "sinflow";

const [nodes, , onNodesChange] = useNodesState<Node>([
  { id: "a", type: "input", position: { x: 0, y: 0 }, data: { label: "Start" } },
  { id: "b", type: "output", position: { x: 0, y: 120 }, data: { label: "End" } },
]);
const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([{ id: "a-b", source: "a", target: "b" }]);

export const App = cc(() => (
  <div style="width:100%;height:500px">
    <SinFlow
      nodes={nodes.value}
      edges={edges.value}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={(connection) => setEdges((current) => addEdge(connection, current))}
      snapToGrid
      fitView
    >
      <Background />
      <Controls />
      <MiniMap />
    </SinFlow>
  </div>
));
```

```ts
import { addEdge, getBezierPath, Position, type Connection, type Edge } from "sinflow";

const [path, labelX, labelY] = getBezierPath({
  sourceX: 0,
  sourceY: 0,
  sourcePosition: Position.Right,
  targetX: 200,
  targetY: 80,
  targetPosition: Position.Left,
});

const connection: Connection = { source: "a", target: "b", sourceHandle: null, targetHandle: null };
const edges: Edge[] = addEdge(connection, []);
```

## Entries

| Import | Contents |
| --- | --- |
| `sinflow` | Components and hooks |
| `sinflow/core` | Pure utilities, no Sinwan import |
| `sinflow/types` | The type model |
| `sinflow/style.css` | Base styles, themed with CSS variables |

## Requirements

- `sinwan` `>=2.7.3 <3.0.0` (peer dependency)
- A Sinwan compiler plugin, 2.x: `bun-plugin-sinwan` or `vite-plugin-sinwan`

## Design rules

- Same API as React Flow, with Sinwan names (`SinFlow`, `SinFlowProvider`, `useSinFlow`).
- Nodes are stable objects; position, data, selection and size are signals, so a drag never remounts a node.
- No `any`, no double casts, no suppressed diagnostics.
- 100% line and function coverage.
- Client-side rendering only: a flow measures its pane, nodes and handles in the browser, so render `SinFlow` on the client. Undo/redo is a recipe with `sinway`, not built in.

## Development

```sh
bun install
bun run typecheck
bun run check:agents
bun run check:jsx
bun run test
bun run build
bun run bench   # 1,000 nodes: mount, move, select, pan
```

Docs for coding agents ship in `agents/`; start at `agents/llms.txt`.

## License

MIT
