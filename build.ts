import { $ } from "bun";
import { rm } from "node:fs/promises";
import { sinwan } from "bun-plugin-sinwan";
import { SINWAN_COMPILER_OPTIONS } from "./scripts/sinwan-compiler-options";

const ROOT = import.meta.dir;
const SRC = `${ROOT}/src`;
const DIST = `${ROOT}/dist`;

/** Subpaths whose output must not import Sinwan at all. */
const PURE_SUBPATHS = ["./core", "./types"] as const;

type EntryConditions = { development: string; import: string };

function isEntryConditions(value: unknown): value is EntryConditions {
  if (typeof value !== "object" || value === null) return false;
  return typeof Reflect.get(value, "development") === "string" && typeof Reflect.get(value, "import") === "string";
}

/** Module entries read from package.json `exports`: the `development` source and the `import` output of each subpath. */
async function readEntries(): Promise<Map<string, EntryConditions>> {
  const manifest: { exports: Record<string, unknown> } = await Bun.file(`${ROOT}/package.json`).json();
  const entries = new Map<string, EntryConditions>();
  for (const [subpath, conditions] of Object.entries(manifest.exports)) {
    if (isEntryConditions(conditions)) entries.set(subpath, conditions);
  }
  return entries;
}

const SINWAN_EXTERNALS = [
  "sinwan",
  "sinwan/reactivity",
  "sinwan/component",
  "sinwan/control-flow",
  "sinwan/jsx-runtime",
  "sinwan/jsx-dev-runtime",
  "sinwan/renderer",
] as const;

const INLINED_RUNTIME_MARKERS = ["pendingEffects", "/_chunks/"] as const;

async function cleanDist(): Promise<void> {
  console.log("Cleaning dist/");
  await rm(DIST, { recursive: true, force: true });
}

async function emitDeclarations(): Promise<void> {
  console.log("Emitting type declarations");
  await $`bunx tsc -p tsconfig.build.json`.cwd(ROOT);
}

async function writeAgentPointers(): Promise<void> {
  console.log("Writing agent doc pointers");
  await $`bun run scripts/write-agent-pointers.ts`.cwd(ROOT);
}

async function buildBundle(entries: Map<string, EntryConditions>): Promise<void> {
  console.log("Bundling with Bun.build + sinwan compiler");
  const result = await Bun.build({
    entrypoints: [...entries.values()].map((entry) => `${ROOT}/${entry.development}`),
    outdir: DIST,
    root: SRC,
    target: "browser",
    sourcemap: "linked",
    plugins: [sinwan({ ...SINWAN_COMPILER_OPTIONS, peerExternal: true, cache: false })],
    external: [...SINWAN_EXTERNALS],
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("Bun.build failed");
  }
}

async function copyStyles(): Promise<void> {
  console.log("Copying style.css");
  await Bun.write(`${DIST}/style.css`, Bun.file(`${SRC}/style.css`));
}

async function assertOutput(entries: Map<string, EntryConditions>): Promise<void> {
  for (const [subpath, entry] of entries) {
    const js = await Bun.file(`${ROOT}/${entry.import}`).text();
    const marker = INLINED_RUNTIME_MARKERS.find((m) => js.includes(m));
    if (marker) throw new Error(`${entry.import} inlined the Sinwan runtime (${marker}); signals would not be shared with the app`);
    const pure = PURE_SUBPATHS.some((pureSubpath) => pureSubpath === subpath);
    if (pure && /from\s*["']sinwan/.test(js)) throw new Error(`${entry.import} imports sinwan; sinflow${subpath.slice(1)} must stay framework-free`);
  }
}

async function main(): Promise<void> {
  const entries = await readEntries();
  await cleanDist();
  await emitDeclarations();
  await writeAgentPointers();
  await buildBundle(entries);
  await copyStyles();
  await assertOutput(entries);
  console.log("Build complete -> dist/");
}

main().catch((err: unknown) => {
  console.error("Build failed:", err);
  process.exit(1);
});
