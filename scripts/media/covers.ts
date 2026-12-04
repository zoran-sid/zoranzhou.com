import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import type { MediaListItem } from "../../src/lib/media/list";

type CoverIndex = Record<string, string>;

async function readIndex(file: string): Promise<CoverIndex> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

async function replaceFile(destination: string, contents: Buffer | string) {
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, contents, { flag: "wx" });
    await fs.rename(temporary, destination);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

async function publishIndex(file: string, added: CoverIndex) {
  const lock = `${file}.lock`;
  const deadline = Date.now() + 5_000;
  for (;;) {
    let handle;
    try {
      handle = await fs.open(lock, "wx");
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code !== "EEXIST" ||
        Date.now() >= deadline
      ) {
        throw error;
      }
      await delay(50);
      continue;
    }
    try {
      // Another refresh may have finished downloading while this one was running.
      const covers = { ...(await readIndex(file)), ...added };
      await replaceFile(file, JSON.stringify(covers, null, 2) + "\n");
      return Object.keys(covers).length;
    } finally {
      await handle.close();
      await fs.rm(lock, { force: true });
    }
  }
}

export async function cacheMediaCovers(
  root: string,
  items: Pick<MediaListItem, "name" | "poster" | "url">[],
  logPrefix: string,
) {
  const manifestPath = path.join(root, "src/data/media-covers.json");
  const covers = await readIndex(manifestPath);
  const sources = new Map<string, (typeof items)[number]>();
  for (const item of items) {
    if (item.poster && !sources.has(item.poster))
      sources.set(item.poster, item);
  }
  const additions: CoverIndex = {};
  let failed = 0;
  let downloaded = 0;
  let directoryReady = false;
  for (const [source, item] of sources) {
    const name = createHash("sha256").update(source).digest("hex").slice(0, 16);
    const localPath = `/media/covers/${name}.webp`;
    const destination = path.join(root, "public", localPath);
    try {
      const present = await fs.stat(destination).then(
        (file) => file.isFile() && file.size > 0,
        (error: NodeJS.ErrnoException) => {
          if (error.code === "ENOENT") return false;
          throw error;
        },
      );
      if (!present) {
        const response = await fetch(source, {
          signal: AbortSignal.timeout(20_000),
          headers: {
            "User-Agent": "Mozilla/5.0",
            ...(new URL(source).hostname.endsWith(".doubanio.com")
              ? { Referer: item.url ?? "https://book.douban.com/" }
              : {}),
          },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (!response.headers.get("content-type")?.startsWith("image/"))
          throw new Error("Not an image");
        const thumbnail = await sharp(Buffer.from(await response.arrayBuffer()))
          .resize({
            width: 320,
            height: 480,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 80 })
          .toBuffer();
        if (!directoryReady) {
          await fs.mkdir(path.dirname(destination), { recursive: true });
          directoryReady = true;
        }
        await replaceFile(destination, thumbnail);
        downloaded++;
      }
      if (covers[source] !== localPath) additions[source] = localPath;
    } catch (error) {
      failed++;
      console.warn(
        `${logPrefix} Cover unavailable for ${item.name} (${source}): ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  const indexed = Object.keys(additions).length;
  let cached = Object.keys(covers).length;
  if (indexed) {
    await fs.mkdir(path.dirname(manifestPath), { recursive: true });
    cached = await publishIndex(manifestPath, additions);
  }
  return {
    downloaded,
    indexed,
    failed,
    cached,
    withoutSource: items.filter((item) => !item.poster).length,
  };
}
