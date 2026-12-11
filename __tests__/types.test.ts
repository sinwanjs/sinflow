import { describe, expect, test } from "bun:test";
import type { Computed, Signal } from "sinwan/reactivity";
import { addEdge, applyEdgeChanges, applyNodeChanges, getOutgoers, isEdge, isNode } from "../src/core";
import type { EdgeTypes, NodeComponent, NodeProps, NodeTypes } from "../src/components/types";
import type { SinFlowProps } from "../src/components/sin-flow";
import { useEdgesState, useNodesState } from "../src/hooks/use-state";
import { useNodes, useNodesData, useSinFlow } from "../src/hooks/use-store";
import {
  ConnectionLineType,
  MarkerType,
  Position,
  type Connection,
  type CoordinateExtent,
  type Edge,
  type EdgeChange,
  type EdgePathResult,
  type Node,
  type NodeChange,
  type NodeOrigin,
  type SinFlowInstance,
} from "../src/types";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
type Assignable<From, To> = [From] extends [To] ? true : false;

type TaskNode = Node<{ title: string }, "task">;
type NoteNode = Node<{ text: string }, "note">;
type LinkEdge = Edge<{ weight: number }, "link">;

declare const taskNodes: TaskNode[];
declare const linkEdges: LinkEdge[];
declare const linkEdge: LinkEdge;
declare const connection: Connection;
declare const mixed: Array<TaskNode | LinkEdge>;
declare const anything: unknown;

function inferred() {
  return {
    addedEdge: addEdge(linkEdge, linkEdges),
    addedConnection: addEdge(connection, linkEdges),
    outgoers: getOutgoers({ id: "a" }, taskNodes, linkEdges),
    onlyNodes: mixed.filter(isNode),
    onlyEdges: mixed.filter(isEdge),
    unknownNode: isNode(anything) ? anything : null,
    unknownEdge: isEdge(anything) ? anything : null,
    nodesHook: useNodes<TaskNode>(),
    dataHook: useNodesData<TaskNode>("a"),
    manyDataHook: useNodesData<TaskNode>(["a"]),
    instance: useSinFlow<TaskNode, LinkEdge>(),
    nodesState: useNodesState(taskNodes),
    edgesState: useEdgesState(linkEdges),
  };
}

type NodeDataPatch = Parameters<SinFlowInstance<TaskNode>["updateNodeData"]>[1];

type AppNode = TaskNode | NoteNode;
type FlowOf<N extends Node, E extends Edge> = SinFlowProps<N, E>;
declare const taskComponent: NodeComponent<TaskNode>;
declare const noteComponent: NodeComponent<NoteNode>;

type Inferred = ReturnType<typeof inferred>;

export type TypeCases = [
  Expect<Equal<Position, "left" | "top" | "right" | "bottom">>,
  Expect<Equal<MarkerType, "arrow" | "arrowclosed">>,
  Expect<Equal<ConnectionLineType, "default" | "straight" | "step" | "smoothstep" | "simplebezier">>,
  Expect<Equal<NodeChange["type"], "add" | "remove" | "replace" | "select" | "position" | "dimensions">>,
  Expect<Equal<EdgeChange["type"], "add" | "remove" | "replace" | "select">>,
  Expect<Equal<TaskNode["data"], { title: string }>>,
  Expect<Equal<TaskNode["type"], "task" | undefined>>,
  Expect<Equal<Assignable<NoteNode, TaskNode>, false>>,
  Expect<Equal<Assignable<{ id: string; position: { x: number; y: number } }, Node>, false>>,
  Expect<Equal<Assignable<{ type: "select"; id: string }, NodeChange<TaskNode>>, false>>,
  Expect<Equal<Assignable<{ type: "add"; item: NoteNode }, NodeChange<TaskNode>>, false>>,
  Expect<Equal<Assignable<[[0, 0], [100, 100]], CoordinateExtent>, true>>,
  Expect<Equal<Assignable<[0.5], NodeOrigin>, false>>,
  Expect<Equal<ReturnType<typeof applyNodeChanges<TaskNode>>, TaskNode[]>>,
  Expect<Equal<ReturnType<typeof applyEdgeChanges<LinkEdge>>, LinkEdge[]>>,
  Expect<Equal<Inferred["addedEdge"], LinkEdge[]>>,
  Expect<Equal<Inferred["addedConnection"], Array<LinkEdge | Edge>>>,
  Expect<Equal<Inferred["outgoers"], TaskNode[]>>,
  Expect<Equal<Inferred["onlyNodes"], TaskNode[]>>,
  Expect<Equal<Inferred["onlyEdges"], LinkEdge[]>>,
  Expect<Equal<Inferred["unknownNode"], Node | null>>,
  Expect<Equal<Inferred["unknownEdge"], Edge | null>>,
  Expect<Equal<EdgePathResult[0], string>>,
  Expect<Equal<Inferred["nodesHook"], Computed<TaskNode[]>>>,
  Expect<Equal<Inferred["dataHook"], Computed<{ title: string } | null>>>,
  Expect<Equal<Inferred["manyDataHook"]["value"][number]["type"], "task" | undefined>>,
  Expect<Equal<ReturnType<Inferred["instance"]["getEdges"]>, LinkEdge[]>>,
  Expect<Equal<Inferred["nodesState"][0], Signal<TaskNode[]>>>,
  Expect<Equal<Inferred["edgesState"][0], Signal<LinkEdge[]>>>,
  Expect<Equal<Assignable<{ title: "x" }, NodeDataPatch>, true>>,
  Expect<Equal<Assignable<{ title: 1 }, NodeDataPatch>, false>>,
  Expect<Equal<Assignable<{ text: "x" }, NodeDataPatch>, false>>,
  Expect<Equal<keyof NodeTypes<AppNode>, "task" | "note">>,
  Expect<Equal<Assignable<{ task: typeof taskComponent; note: typeof noteComponent }, NodeTypes<AppNode>>, true>>,
  Expect<Equal<Assignable<{ task: typeof noteComponent }, NodeTypes<AppNode>>, false>>,
  Expect<Equal<Assignable<{ tsak: typeof taskComponent }, NodeTypes<AppNode>>, false>>,
  Expect<Equal<NodeProps<TaskNode>["data"], { title: string }>>,
  Expect<Equal<keyof EdgeTypes<LinkEdge>, "link">>,
  Expect<Equal<Assignable<{ onNodesChange: (changes: NodeChange<TaskNode>[]) => void; nodes: TaskNode[] }, SinFlowProps<TaskNode>>, true>>,
  Expect<Equal<Assignable<{ onNodesChange: (changes: NodeChange<NoteNode>[]) => void }, SinFlowProps<TaskNode>>, false>>,
  Expect<Equal<Parameters<NonNullable<FlowOf<TaskNode, LinkEdge>["onNodeDrag"]>>[1], TaskNode>>,
  Expect<Equal<Parameters<NonNullable<FlowOf<TaskNode, LinkEdge>["onReconnect"]>>[0], LinkEdge>>,
  Expect<Equal<Parameters<NonNullable<FlowOf<TaskNode, LinkEdge>["isValidConnection"]>>[0], Connection | LinkEdge>>,
  Expect<Equal<Parameters<NonNullable<FlowOf<TaskNode, LinkEdge>["onSelectionChange"]>>[0], { nodes: TaskNode[]; edges: LinkEdge[] }>>,
  Expect<Equal<Assignable<"diagonal", NonNullable<FlowOf<TaskNode, LinkEdge>["panOnScrollMode"]>>, false>>,
];

describe("type model", () => {
  test("constant objects hold the documented values", () => {
    expect(Position).toEqual({ Left: "left", Top: "top", Right: "right", Bottom: "bottom" });
    expect(MarkerType).toEqual({ Arrow: "arrow", ArrowClosed: "arrowclosed" });
    expect(ConnectionLineType).toEqual({
      Bezier: "default",
      Straight: "straight",
      Step: "step",
      SmoothStep: "smoothstep",
      SimpleBezier: "simplebezier",
    });
  });
});
