import { serve } from "bun";
import index from "./index.html";

const server = serve({
  port: Number(process.env.PORT ?? 5180),
  routes: { "/*": index },
  development: { hmr: true, console: true },
});

console.log(`sinflow playground at ${server.url}`);
