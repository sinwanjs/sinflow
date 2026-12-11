import { signal, type Signal } from "sinwan/reactivity";
import { applyEdgeChanges, applyNodeChanges } from "../core/changes";
import type { Edge } from "../types/edges";
import type { Node } from "../types/nodes";
import type { OnEdgesChange, OnNodesChange, Updater } from "../types/store";

/** What `useNodesState` returns: the nodes signal, a setter, and an `onNodesChange` that applies changes to it. */
export type UseNodesStateResult<N extends Node> = [nodes: Signal<N[]>, setNodes: (update: Updater<N[]>) => void, onNodesChange: OnNodesChange<N>];

/** What `useEdgesState` returns: the edges signal, a setter, and an `onEdgesChange` that applies changes to it. */
export type UseEdgesStateResult<E extends Edge> = [edges: Signal<E[]>, setEdges: (update: Updater<E[]>) => void, onEdgesChange: OnEdgesChange<E>];

/**
 * Nodes kept in a signal for a controlled flow: pass `nodes.value` and
 * `onNodesChange` to the flow, and the app owns the list.
 */
export function useNodesState<N extends Node>(initial: readonly N[]): UseNodesStateResult<N> {
  const nodes = signal<N[]>([...initial]);
  const setNodes = (update: Updater<N[]>) => {
    nodes.value = typeof update === "function" ? update(nodes.peek()) : update;
  };
  const onNodesChange: OnNodesChange<N> = (changes) => {
    nodes.value = applyNodeChanges(changes, nodes.peek());
  };
  return [nodes, setNodes, onNodesChange];
}

/** The edge counterpart of `useNodesState`. */
export function useEdgesState<E extends Edge>(initial: readonly E[]): UseEdgesStateResult<E> {
  const edges = signal<E[]>([...initial]);
  const setEdges = (update: Updater<E[]>) => {
    edges.value = typeof update === "function" ? update(edges.peek()) : update;
  };
  const onEdgesChange: OnEdgesChange<E> = (changes) => {
    edges.value = applyEdgeChanges(changes, edges.peek());
  };
  return [edges, setEdges, onEdgesChange];
}
