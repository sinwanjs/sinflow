import { plugin } from "bun";
import { transformJSX } from "sinwan-compiler";
import { SINWAN_COMPILER_OPTIONS } from "./sinwan-compiler-options";

/** Test-only Bun plugin: compiles `.tsx`/`.jsx` with the Sinwan compiler, as the build does. */
plugin({
  name: "sinflow-test-transform",
  setup(build) {
    build.onLoad({ filter: /\.[tj]sx$/ }, async (args) => {
      const code = await Bun.file(args.path).text();
      const transformed = transformJSX(code, args.path, SINWAN_COMPILER_OPTIONS);
      return { contents: transformed.code, loader: args.path.endsWith("x") ? "tsx" : "ts" };
    });
  },
});
