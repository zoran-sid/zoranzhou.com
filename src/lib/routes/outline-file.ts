import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseRouteDocument } from "./gpx";
import { routeOutline } from "./outline";

export async function fileOutline(file: string) {
  if (!/^\/routes\/[^/\\]+\.gpx$/i.test(file)) return null;
  try {
    const xml = await readFile(join(process.cwd(), "public", file), "utf8");
    return routeOutline(parseRouteDocument(xml, file).segments);
  } catch {
    console.warn("Could not draw route preview", file);
    return null;
  }
}
