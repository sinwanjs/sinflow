import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

type Conditions = { types: string; import: string; development: string };

function isConditions(value: unknown): value is Conditions {
  if (typeof value !== "object" || value === null) return false;
  return ["types", "import", "development"].every((key) => typeof Reflect.get(value, key) === "string");
}

function readManifest(): { exports: Record<string, unknown>; peerDependencies: Record<string, string>; files: string[]; scripts: Record<string, string> } {
  return JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
}

const manifest = readManifest();
const moduleExports = Object.entries(manifest.exports).filter(([key]) => key !== "./style.css");

describe("package.json", () => {
  test("every module subpath has types, import and development conditions", () => {
    for (const [subpath, conditions] of moduleExports) {
      expect(isConditions(conditions), subpath).toBe(true);
    }
  });

  test("the module entries are the main entry, core and types, each with a source file", () => {
    const sources = moduleExports.map(([, conditions]) => (isConditions(conditions) ? conditions.development : ""));
    expect(sources.sort()).toEqual(["./src/core/index.ts", "./src/index.ts", "./src/types/index.ts"]);
    for (const source of sources) expect(existsSync(resolve(ROOT, source)), source).toBe(true);
  });

  test("import and types conditions mirror the source path under dist/", () => {
    for (const [subpath, conditions] of moduleExports) {
      if (!isConditions(conditions)) throw new Error(`${subpath} has no conditions`);
      const base = conditions.development.replace("./src/", "./dist/").replace(/\.ts$/, "");
      expect(conditions.import).toBe(`${base}.js`);
      expect(conditions.types).toBe(`${base}.d.ts`);
    }
  });

  test("the stylesheet is exported from dist and exists in src", () => {
    expect(manifest.exports["./style.css"]).toBe("./dist/style.css");
    expect(existsSync(resolve(ROOT, "src/style.css"))).toBe(true);
  });

  test("the root clips instead of hiding overflow, so focusing a node cannot scroll the pane", async () => {
    const css = await Bun.file(resolve(ROOT, "src/style.css")).text();
    const root = css.slice(css.indexOf(".sinflow {"), css.indexOf("}", css.indexOf(".sinflow {")));
    expect(root).toContain("overflow: hidden;\n  overflow: clip;");
  });

  test("sinwan is a peer dependency, never bundled", () => {
    expect(manifest.peerDependencies.sinwan).toBe(">=2.7.3 <3.0.0");
  });

  test("the published files include the agent docs", () => {
    expect(manifest.files).toEqual(["dist", "agents"]);
  });

  test("the build compiles each file on its own, with the options the tests use", async () => {
    const build = await Bun.file(new URL("../build.ts", import.meta.url)).text();
    const preload = await Bun.file(new URL("../scripts/test-preload.ts", import.meta.url)).text();
    expect(build).toContain("sinwan({ ...SINWAN_COMPILER_OPTIONS, peerExternal: true, cache: false })");
    expect(preload).toContain("transformJSX(code, args.path, SINWAN_COMPILER_OPTIONS)");
    expect(manifest.scripts["prepublishOnly"]).toContain("check:jsx");
  });
});
