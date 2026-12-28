import { routeOutline } from "../../src/lib/routes/outline";
import {
  idPattern,
  kinds,
  readPublicTrack,
  type Summary,
} from "../../src/lib/routes/phone";

const prefix = "journeys/v1/";
const limit = 5 * 1024 * 1024;
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (message: string, status = 400) => reply({ message }, status);
async function authorized(request: Request, expected: string) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token || !expected) return false;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return (
    Array.from(new Uint8Array(digest), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("") === expected
  );
}
function field(text: unknown, max: number) {
  if (
    typeof text !== "string" ||
    text.length > max ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)
  )
    throw Error("请检查标题、地点和手记长度。");
  return text.trim();
}
async function readBody(request: Request) {
  if (
    !request.headers.get("Content-Type")?.startsWith("application/json") ||
    !request.body
  )
    throw Error("缺少足迹数据。");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw Error("轨迹数据超过 5 MB，请分段导入。");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(await new Blob(chunks).text());
  } catch {
    throw Error("文件传输不完整，请重试。");
  }
}

export async function onRequest({ request, env }) {
  const bucket = env.PHOTOGRAPHY;
  const url = new URL(request.url);
  if (!bucket) return fail("足迹存储未连接。", 503);
  try {
    if (request.method === "GET") {
      const id = url.searchParams.get("id");
      if (id !== null) {
        if (!idPattern.test(id)) return fail("足迹编号无效。");
        const file = await bucket.get(prefix + id + ".json");
        if (!file || file.customMetadata?.withdrawn)
          return fail("找不到这条足迹。", 404);
        if (url.searchParams.get("preview") === "1") {
          const { track } = await new Response(file.body).json();
          return reply(routeOutline(readPublicTrack(track).segments));
        }
        return new Response(file.body, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          },
        });
      }
      const items: Summary[] = [];
      let cursor;
      do {
        const page = await bucket.list({
          prefix,
          cursor,
          include: ["customMetadata"],
        });
        for (const obj of page.objects) {
          const summary = obj.customMetadata?.summary;
          if (
            summary &&
            !obj.customMetadata?.withdrawn &&
            obj.key.endsWith(".json")
          )
            items.push(JSON.parse(summary));
        }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      return reply(items.sort((a, b) => b.date.localeCompare(a.date)));
    }
    if (request.method !== "POST") return fail("请求方式无效。", 405);
    if (!(await authorized(request, env.ROUTE_KEY_SHA256)))
      return fail("请使用足迹发布码，检查是否复制完整。", 401);
    let record;
    try {
      const data = await readBody(request);
      if (
        !data ||
        data.confirm !== true ||
        typeof data.id !== "string" ||
        !idPattern.test(data.id)
      )
        throw Error("请核对预览并确认公开。");
      const { id, kind, date, track } = data;
      if (typeof kind !== "string" || !Object.hasOwn(kinds, kind))
        throw Error("请选择运动类型。");
      if (
        typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        throw Error("请核对日期。");
      const title = field(data.title, 70);
      if (!title) throw Error("请输入标题。");
      const location = field(data.location, 50);
      const story = field(data.story, 2000);
      const route = readPublicTrack(track);
      const { lat, lng } = route.points[Math.floor(route.points.length / 2)];
      const summary: Summary = {
        id,
        kind,
        title,
        date,
        location,
        distance: route.distanceMeters / 1000,
        duration: route.durationSeconds || undefined,
        gain: route.elevationGainMeters,
        coordinates: { lat, lng },
      };
      record = { summary, story, track };
    } catch (e) {
      return fail(e instanceof Error ? e.message : "请检查轨迹。");
    }
    if (url.searchParams.has("validate"))
      return reply({ status: "validated", summary: record.summary });
    const saved = await bucket.put(
      prefix + record.summary.id + ".json",
      JSON.stringify(record),
      {
        onlyIf: { etagDoesNotMatch: "*" },
        customMetadata: { summary: JSON.stringify(record.summary) },
        httpMetadata: {
          contentType: "application/json",
          cacheControl: "no-store",
        },
      },
    );
    return reply({
      status: saved ? "published" : "existing",
      id: record.summary.id,
    });
  } catch {
    return fail("足迹存储暂时无法访问，请稍后再试。", 503);
  }
}
