/** A change that turns one list into another: the shape shared by node and edge changes. */
export type DiffChange<T> =
  | { type: "remove"; id: string }
  | { type: "replace"; id: string; item: T }
  | { type: "add"; item: T; index: number };

/**
 * The changes that turn `previous` into `next`: removals for missing ids,
 * replacements for ids whose object changed, additions at their index in
 * `next`. Order changes of kept items are not expressed. Internal: used by
 * `setNodes`/`setEdges` on a controlled flow.
 */
export function diffById<T extends { id: string }>(previous: readonly T[], next: readonly T[]): DiffChange<T>[] {
  const before = new Map(previous.map((item) => [item.id, item]));
  const after = new Set(next.map((item) => item.id));
  const changes: DiffChange<T>[] = [];
  for (const item of previous) if (!after.has(item.id)) changes.push({ type: "remove", id: item.id });
  next.forEach((item, index) => {
    const old = before.get(item.id);
    if (old === undefined) changes.push({ type: "add", item, index });
    else if (old !== item) changes.push({ type: "replace", id: item.id, item });
  });
  return changes;
}
