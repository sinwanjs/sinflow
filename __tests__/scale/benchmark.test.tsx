import { afterEach, beforeEach, test } from "bun:test";
import { flushSync } from "sinwan/reactivity";
import { setupDom, teardownDom } from "../helpers";
import { mountFlow, settle } from "../interaction/harness";
import { standardLayout } from "../layout";
import { grid } from "./grid";

const RUN = process.env.SINFLOW_BENCH === "1";
const COUNT = Number(process.env.SINFLOW_BENCH_NODES ?? 1000);
const STEPS = 200;

beforeEach(() => {
  setupDom();
  standardLayout();
});

afterEach(async () => {
  await teardownDom();
});

async function time(run: () => unknown): Promise<number> {
  const started = performance.now();
  await run();
  return performance.now() - started;
}

async function scenario(onlyRenderVisibleElements: boolean) {
  const { nodes, edges } = grid(COUNT);
  let flow: Awaited<ReturnType<typeof mountFlow>> | undefined;
  const mount = await time(async () => {
    flow = await mountFlow({ onlyRenderVisibleElements, defaultNodes: nodes, defaultEdges: edges });
    await settle();
  });
  if (!flow) throw new Error("flow did not mount");
  const mounted = flow;
  const move = await time(() => {
    for (let step = 0; step < STEPS; step += 1) {
      mounted.store.triggerNodeChanges([{ type: "position", id: "n500", position: { x: step, y: step } }]);
      flushSync();
    }
  });
  const select = await time(() => {
    for (let step = 0; step < STEPS; step += 1) {
      mounted.store.triggerNodeChanges([{ type: "select", id: `n${step}`, selected: step % 2 === 0 }]);
      flushSync();
    }
  });
  const pan = await time(() => {
    for (let step = 0; step < STEPS; step += 1) {
      mounted.store.setViewport({ x: -step * 20, y: -step * 10, zoom: 1 });
      flushSync();
    }
  });
  const drawn = mounted.pane.querySelectorAll(".sinflow__node").length;
  mounted.unmount();
  const per = (total: number) => `${((total / STEPS) * 1000).toFixed(0)} µs`;
  return { mode: onlyRenderVisibleElements ? "only visible" : "all", nodes: COUNT, "mount (ms)": mount.toFixed(0), "move one node": per(move), "select one node": per(select), "pan step": per(pan), "drawn after pan": drawn };
}

test.skipIf(!RUN)(
  "benchmark: mount, move, select and pan a large flow (SINFLOW_BENCH=1)",
  async () => {
    const rows = [await scenario(false), await scenario(true)];
    console.log(`\nsinflow benchmark under happy-dom, ${STEPS} steps each (compare runs, not browsers):`);
    console.table(rows);
  },
  120_000,
);
