import { cleanJPEG } from "../../functions/api/photography.js";
import {
  readPublicTrack,
  kinds,
  idPattern,
} from "../../src/lib/routes/phone.ts";
export const uid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function check(test, message = "请检查输入内容。") {
  if (!test) throw Error(message);
}
export function field(v, max = 120, required = false) {
  check(
    typeof v === "string" &&
      v.length <= max &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v) &&
      (!required || v.trim()),
    "请检查必填项及字数。",
  );
  return v.trim();
}
export function date(s) {
  check(
    typeof s === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().startsWith(s),
    "日期无效。",
  );
  return s;
}
export async function list(bucket, prefix) {
  let cursor;
  const out = [];
  do {
    const page = await bucket.list({
      prefix,
      cursor,
      include: ["customMetadata"],
    });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}
const photo = /^[a-f0-9]{64}$/;
const key = (id) => {
  check(photo.test(id) || idPattern.test(id));
  return photo.test(id)
    ? "photography/v1/" + id + ".jpg"
    : "journeys/v1/" + id + ".json";
};
export async function catalogue(env, type) {
  const files = await list(
    env.MEDIA,
    type === "photo" ? "photography/v1/" : "journeys/v1/",
  );
  return files
    .flatMap((f) => {
      const id = f.key.split("/").pop().split(".")[0];
      if (!(type === "photo" ? photo : idPattern).test(id) || key(id) !== f.key)
        return [];
      const m = f.customMetadata || {};
      const { title, date, location } = m.summary ? JSON.parse(m.summary) : m;
      return [
        {
          id,
          title,
          date,
          location,
          withdrawn: !!m.withdrawn,
          uploaded: m.originalDate || f.uploaded.toISOString(),
          sha: f.etag,
          version: m.version || "",
        },
      ];
    })
    .sort((a, b) => b.uploaded.localeCompare(a.uploaded));
}
export async function jpeg(request) {
  check(+request.headers.get("content-length") <= 12582912, "照片过大。");
  const raw = await request.arrayBuffer();
  check(raw.byteLength <= 12582912);
  const image = cleanJPEG(new Uint8Array(raw));
  check(image, "无法读取 JPEG。");
  const id = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await image.blob.arrayBuffer()),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  return { ...image, id };
}
export async function addPhoto(env, request) {
  const { blob, width, height, id } = await jpeg(request);
  const done = await env.MEDIA.put(key(id), blob, {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "image/jpeg", cacheControl: "no-cache" },
    customMetadata: {
      width: String(width),
      height: String(height),
      source: id,
    },
  });
  check(done, "照片已经存在，请在列表编辑或恢复。");
  return id;
}
async function original(env, id) {
  const current = await env.MEDIA.get(key(id));
  check(current, "记录不存在。");
  const file = current.customMetadata.withdrawn
    ? await env.PRIVATE.get("removed/" + key(id))
    : current;
  check(file, "未找到私有备份。");
  return { current, file };
}
export async function details(env, id, download) {
  const { file, current } = await original(env, id);
  if (download)
    return new Response(file.body, {
      headers: {
        "Content-Type": photo.test(id) ? "image/jpeg" : "application/json",
      },
    });
  const { title, caption, location, date } = file.customMetadata;
  const value = photo.test(id)
    ? { title, caption, location, date }
    : await file.json();
  return {
    ...value,
    id,
    sha: current.etag,
    version: current.customMetadata.version || "",
    withdrawn: !!current.customMetadata.withdrawn,
  };
}
export function journey(d, track) {
  const route = readPublicTrack(track);
  check(idPattern.test(d.id) && Object.hasOwn(kinds, d.kind));
  const { lat, lng } = route.points[Math.floor(route.points.length / 2)];
  const summary = {
    id: d.id,
    title: field(d.title, 70, true),
    location: field(d.location, 50),
    kind: d.kind,
    date: date(d.date),
    distance: route.distanceMeters / 1000,
    duration: route.durationSeconds || undefined,
    gain: route.elevationGainMeters,
    coordinates: { lat, lng },
  };
  return { summary, story: field(d.story, 2000), track };
}
export async function changeMedia(env, d) {
  const path = key(d.id),
    version = crypto.randomUUID();
  let value,
    meta,
    condition = { etagDoesNotMatch: "*" },
    httpMetadata = {
      contentType: "application/json",
      cacheControl: "no-store",
    };
  if (d.action === "create") {
    check(idPattern.test(d.id));
    const record = journey(d, d.track);
    value = JSON.stringify(record);
    meta = { summary: JSON.stringify(record.summary) };
  } else {
    const { current, file } = await original(env, d.id);
    const old = current.customMetadata;
    check(
      current.etag === d.sha && (old.version || "") === d.version,
      "内容已更新，请重新打开。",
    );
    condition = { etagMatches: current.etag };
    check(
      d.action === "restore" ? old.withdrawn : !old.withdrawn,
      "请刷新列表。",
    );
    const data = await file.arrayBuffer();
    const options = {
      customMetadata: {
        ...file.customMetadata,
        originalDate:
          file.customMetadata.originalDate || file.uploaded.toISOString(),
      },
      httpMetadata: file.httpMetadata,
    };
    if (d.action === "restore") {
      value = data;
      meta = options.customMetadata;
      httpMetadata = options.httpMetadata;
    } else if (d.action === "remove") {
      await env.PRIVATE.put("removed/" + path, data, options);
      // A blank marker prevents the phone shortcut from re-publishing this source.
      meta = { withdrawn: "1", source: old.source || "" };
      value = new Uint8Array(0);
      httpMetadata = {
        contentType: "application/octet-stream",
        cacheControl: "no-store",
      };
    } else {
      check(d.action === "edit");
      if (photo.test(d.id)) {
        meta = {
          ...old,
          originalDate: old.originalDate || file.uploaded.toISOString(),
          title: field(d.title, 70),
          caption: field(d.caption, 140),
          location: field(d.location, 50),
          date: d.date ? date(d.date) : "",
        };
        value = data;
        httpMetadata = { contentType: "image/jpeg", cacheControl: "no-cache" };
      } else {
        const record = journey(
          d,
          JSON.parse(new TextDecoder().decode(data)).track,
        );
        meta = { summary: JSON.stringify(record.summary) };
        value = JSON.stringify(record);
      }
      await env.PRIVATE.put("previous/" + path, data, options);
    }
  }
  const ok = await env.MEDIA.put(path, value, {
    onlyIf: condition,
    httpMetadata,
    customMetadata: { ...meta, version },
  });
  check(ok, "内容已存在或发生变化，请重新打开。");
}
