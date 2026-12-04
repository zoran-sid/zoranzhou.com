import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseMediaList } from "../src/lib/media/list";
import { cacheMediaCovers } from "./media/covers";

// A manually invoked cache: production pages and normal builds never scrape.
const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--all"))
  throw new Error("Usage: npm run media:images -- [--all]");
const items = parseMediaList(
  await fs.readFile(path.join(root, "src/content/media.md"), "utf8"),
);
const films = items.filter(
  (item) => item.category === "movies" || item.category === "tv",
);
const selected = [
  ...items.filter((item) => item.category === "books"),
  ...(args.includes("--all") ? films : films.slice(0, 24)),
  ...items.filter((item) => item.category === "games"),
];
const result = await cacheMediaCovers(root, selected, "[media:images]");
console.log(
  `[media:images] ${result.downloaded} downloaded, ${result.indexed} indexed, ${result.failed} unavailable, ${result.withoutSource} without a source, ${result.cached} cached. Markdown unchanged.`,
);
if (result.failed) process.exitCode = 1;
