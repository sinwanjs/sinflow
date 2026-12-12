import { computed, signal, type Computed, type Signal } from "sinwan/reactivity";

/** One item of a collection: a stable id and a signal holding the current object. */
export type Entry<T> = { readonly id: string; readonly value: Signal<T> };

/**
 * Items keyed by id, each in its own signal. `entries()` changes only when
 * items are added, removed or reordered; changing one item writes only its
 * signal.
 */
export type Collection<T extends { id: string }> = {
  /** The entries in order (tracked: membership and order). */
  entries(): readonly Entry<T>[];
  /** The current objects in order (tracked: membership, order and every item). */
  values(): T[];
  /** The current objects, untracked. */
  peekValues(): T[];
  /** The entry with this id (tracked: membership). */
  get(id: string): Entry<T> | undefined;
  /** The entry with this id, untracked. */
  peek(id: string): Entry<T> | undefined;
  /**
   * Makes the collection hold `next`: entries of kept ids stay the same objects
   * and get the new value (a no-op for the same object), new ids get entries,
   * missing ids lose theirs. Throws on a duplicate id before changing anything.
   */
  reconcile(next: readonly T[]): void;
};

function assertUniqueIds(items: readonly { id: string }[], kind: string): void {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) throw new Error(`sinflow: duplicate ${kind} id "${id}"`);
    seen.add(id);
  }
}

/**
 * A collection of `initial` items; `kind` (`"node"`, `"edge"`) names them in
 * errors, and `onRemove` runs for each entry a reconcile drops, after the list
 * has changed. Internal: the store's node and edge lists.
 */
export function createCollection<T extends { id: string }>(
  initial: readonly T[],
  kind: string,
  onRemove?: (entry: Entry<T>) => void,
): Collection<T> {
  assertUniqueIds(initial, kind);
  const lookup = new Map<string, Entry<T>>();
  const toEntry = (item: T): Entry<T> => {
    const entry = { id: item.id, value: signal(item) };
    lookup.set(item.id, entry);
    return entry;
  };
  const list = signal<readonly Entry<T>[]>(initial.map(toEntry));
  const values: Computed<T[]> = computed(() => list.value.map((entry) => entry.value.value));

  return {
    entries: () => list.value,
    values: () => values.value,
    peekValues: () => list.peek().map((entry) => entry.value.peek()),
    get(id) {
      void list.value;
      return lookup.get(id);
    },
    peek: (id) => lookup.get(id),
    reconcile(next) {
      assertUniqueIds(next, kind);
      const current = list.peek();
      const nextIds = new Set(next.map((item) => item.id));
      const removed = current.filter((entry) => !nextIds.has(entry.id));
      for (const entry of removed) lookup.delete(entry.id);
      let reordered = current.length !== next.length;
      const entries = next.map((item, index) => {
        const existing = lookup.get(item.id);
        const entry = existing ?? toEntry(item);
        if (existing) existing.value.value = item;
        if (current[index] !== entry) reordered = true;
        return entry;
      });
      if (reordered) list.value = entries;
      if (onRemove) for (const entry of removed) onRemove(entry);
    },
  };
}
