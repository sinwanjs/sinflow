import { afterEach, beforeEach, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { signal } from "sinwan/reactivity";
import { mount } from "sinwan/renderer";
import { flush, setupDom, teardownDom } from "./helpers.ts";

beforeEach(() => {
  setupDom();
});

afterEach(async () => {
  await teardownDom();
});

test("compiled TSX renders under happy-dom and a signal write updates the same element", async () => {
  const count = signal(1);
  const Counter = cc(() => <output class="count">{count.value}</output>);
  const host = document.createElement("div");
  document.body.append(host);
  mount(Counter, host);

  const before = host.querySelector(".count");
  expect(before?.textContent).toBe("1");

  count.value = 2;
  await flush();

  const after = host.querySelector(".count");
  expect(after).toBe(before);
  expect(after?.textContent).toBe("2");
});

test("pointer and wheel events exist for the interaction layer", () => {
  const target = document.createElement("div");
  const seen: string[] = [];
  target.addEventListener("pointerdown", (event) => seen.push(event.type));
  target.addEventListener("wheel", (event) => seen.push(event.type));
  target.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1 }));
  target.dispatchEvent(new WheelEvent("wheel", { deltaY: 10 }));
  expect(seen).toEqual(["pointerdown", "wheel"]);
});
