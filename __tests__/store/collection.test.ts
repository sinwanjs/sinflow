import { describe, expect, test } from "bun:test";
import { effect, flushSync } from "sinwan/reactivity";
import { createCollection } from "../../src/store/collection";

type Item = { id: string; label: string };

const item = (id: string, label = id): Item => ({ id, label });

function runs(read: () => unknown): { count: () => number; stop: () => void } {
  let count = 0;
  const stop = effect(() => {
    read();
    count += 1;
  });
  return { count: () => count, stop };
}

describe("createCollection", () => {
  test("holds the initial items in order", () => {
    const items = createCollection([item("a"), item("b")], "node");
    expect(items.values()).toEqual([item("a"), item("b")]);
    expect(items.peekValues()).toEqual([item("a"), item("b")]);
    expect(items.entries().map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  test("keeps entries and writes only the changed item's signal", () => {
    const a = item("a");
    const items = createCollection([a, item("b")], "node");
    const [entryA, entryB] = items.entries();
    const watchA = runs(() => entryA?.value.value);
    const watchB = runs(() => entryB?.value.value);
    const watchList = runs(() => items.entries());

    items.reconcile([a, item("b", "B")]);
    flushSync();

    expect(items.entries()[0]).toBe(entryA);
    expect(items.entries()[1]).toBe(entryB);
    expect(entryB?.value.peek().label).toBe("B");
    expect([watchA.count(), watchB.count(), watchList.count()]).toEqual([1, 2, 1]);
    for (const watch of [watchA, watchB, watchList]) watch.stop();
  });

  test("adds, removes and reorders, keeping kept entries", () => {
    const items = createCollection([item("a"), item("b"), item("c")], "edge");
    const entryC = items.peek("c");
    items.reconcile([item("c"), item("d"), item("a")]);
    expect(items.entries().map((entry) => entry.id)).toEqual(["c", "d", "a"]);
    expect(items.peek("c")).toBe(entryC);
    expect(items.peek("b")).toBeUndefined();
    items.reconcile([item("d"), item("a"), item("c")]);
    expect(items.entries().map((entry) => entry.id)).toEqual(["d", "a", "c"]);
  });

  test("reports each dropped entry once, after the list changed, and not kept or reordered ones", () => {
    const dropped: string[] = [];
    const items = createCollection([item("a"), item("b"), item("c")], "node", (entry) => {
      dropped.push(`${entry.id}:${items.peek(entry.id) === undefined}:${items.entries().length}`);
    });
    const entryB = items.peek("b");
    items.reconcile([item("c"), item("a")]);
    expect(dropped).toEqual(["b:true:2"]);
    items.reconcile([item("a"), item("c", "C")]);
    items.reconcile([item("a"), item("c"), item("b")]);
    expect(dropped).toEqual(["b:true:2"]);
    expect(items.peek("b")).not.toBe(entryB);
    items.reconcile([]);
    expect(dropped).toEqual(["b:true:2", "a:true:0", "c:true:0", "b:true:0"]);
  });

  test("tracks membership through get", () => {
    const items = createCollection([item("a")], "node");
    const watch = runs(() => items.get("b"));
    items.reconcile([item("a"), item("b")]);
    flushSync();
    expect(watch.count()).toBe(2);
    expect(items.get("b")?.value.peek()).toEqual(item("b"));
    watch.stop();
  });

  test("throws on duplicate ids before changing anything", () => {
    expect(() => createCollection([item("a"), item("a")], "node")).toThrow('sinflow: duplicate node id "a"');
    const items = createCollection([item("a")], "edge");
    expect(() => items.reconcile([item("b"), item("b")])).toThrow('sinflow: duplicate edge id "b"');
    expect(items.peekValues()).toEqual([item("a")]);
  });
});
