import { build } from "esbuild";
import { cp, readFile, readdir } from "node:fs/promises";
process.chdir(new URL(".", import.meta.url).pathname);
await cp("static", "build", { recursive: true });
const routes = "../../src/content/routes/";
const ids = new Set();
for (const f of await readdir(routes))
  if (f.endsWith(".md")) {
    const text = await readFile(routes + f, "utf8");
    const id = text.match(/^routeId: ["']?(route-[0-9a-f]{12})/m)?.[1];
    if (id) ids.add(id);
  }
await build({
  absWorkingDir: process.cwd(),
  entryPoints: ["app.js"],
  outfile: "build/app.js",
  format: "esm",
  bundle: true,
  minify: true,
  define: { LEGACY_IDS: JSON.stringify([...ids]) },
});
