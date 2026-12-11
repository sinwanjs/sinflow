import type { Connection, Edge } from "../types/edges";

/** The ends an edge connects, as `addEdge` and `reconnectEdge` compare them. */
export type EdgeEnds = Pick<Edge, "source" | "target" | "sourceHandle" | "targetHandle">;

/** Options of `reconnectEdge`. `shouldReplaceId` (default `true`) gives the edge the id of its new ends. */
export type ReconnectEdgeOptions = { shouldReplaceId?: boolean };

/** The id `addEdge` gives an edge made from a connection: `sinflow__<source><sourceHandle>-<target><targetHandle>`. */
export function getEdgeId({ source, sourceHandle, target, targetHandle }: EdgeEnds): string {
  return `sinflow__${source}${sourceHandle ?? ""}-${target}${targetHandle ?? ""}`;
}

function sameEnds(a: EdgeEnds, b: EdgeEnds): boolean {
  return (
    a.source === b.source &&
    a.target === b.target &&
    (a.sourceHandle ?? null) === (b.sourceHandle ?? null) &&
    (a.targetHandle ?? null) === (b.targetHandle ?? null)
  );
}

/**
 * A new array with the edge appended, unless an edge already joins the same
 * nodes and handles or an end is empty; then an unchanged copy. A connection
 * becomes an edge with the id from `getEdgeId`.
 */
export function addEdge<E extends Edge>(edge: E, edges: readonly E[]): E[];
export function addEdge<E extends Edge>(connection: Connection, edges: readonly E[]): Array<E | Edge>;
export function addEdge<E extends Edge>(edgeOrConnection: E | Connection, edges: readonly E[]): Array<E | Edge> {
  if (!edgeOrConnection.source || !edgeOrConnection.target) return [...edges];
  if (edges.some((edge) => sameEnds(edge, edgeOrConnection))) return [...edges];
  const edge = "id" in edgeOrConnection ? edgeOrConnection : { ...edgeOrConnection, id: getEdgeId(edgeOrConnection) };
  return [...edges, edge];
}

/**
 * A new array where the edge with `oldEdge.id` has the ends of `newConnection`,
 * in the same place. Unchanged copy when that edge is missing or an end of the
 * connection is empty.
 */
export function reconnectEdge<E extends Edge>(
  oldEdge: Pick<Edge, "id">,
  newConnection: Connection,
  edges: readonly E[],
  options: ReconnectEdgeOptions = {},
): E[] {
  const { shouldReplaceId = true } = options;
  if (!newConnection.source || !newConnection.target) return [...edges];
  return edges.map((edge) =>
    edge.id === oldEdge.id
      ? {
          ...edge,
          id: shouldReplaceId ? getEdgeId(newConnection) : edge.id,
          source: newConnection.source,
          target: newConnection.target,
          sourceHandle: newConnection.sourceHandle,
          targetHandle: newConnection.targetHandle,
        }
      : edge,
  );
}
