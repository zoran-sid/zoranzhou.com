// Only this prefix belongs to the phone album. Never list existing PicGo files.
const prefix = "photography/v1/";
const limit = 12 * 1024 * 1024;
const hashPattern = /^[0-9a-f]{64}$/;
const noStore = { "Cache-Control": "no-store" };

function error(status, message) {
  return new Response(message, { status, headers: noStore });
}

// Shortcuts can stream a file without Content-Length. Enforce the same limit
// while reading, independent of the transport and of the declared length.
async function readUpload(request) {
  const json =
    request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ===
    "application/json";
  const maxBytes = json ? Math.ceil(limit / 3) * 4 + 4096 : limit;
  const length = request.headers.get("Content-Length");
  const tooLarge = () => error(413, "图片超过 12 MB，请降低 JPEG 质量后重试。");
  if (length !== null && Number(length) > maxBytes) return tooLarge();
  const reader = request.body?.getReader();
  const empty = () =>
    error(400, "没有收到图片，请检查快捷指令中的图片转换和上传动作。");
  if (!reader) return empty();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return tooLarge();
    }
    chunks.push(value);
  }
  if (!total) return empty();
  if (length !== null && total !== Number(length))
    return error(400, "图片传输中断，请在网络稳定时重试。");

  let source = request.headers.get("X-Photo-ID");
  const body = new Blob(chunks);
  let raw;
  if (json) {
    // v2 sends explicit fields so Shortcuts never has to infer a file type.
    try {
      const data = JSON.parse(await body.text());
      source = data.source;
      if (typeof data.jpeg !== "string" || !data.jpeg) return empty();
      const bytes = atob(data.jpeg);
      if (bytes.length > limit) return tooLarge();
      raw = new Uint8Array(bytes.length);
      for (let i = 0; i < raw.length; i++) raw[i] = bytes.charCodeAt(i);
    } catch {
      return error(400, "图片编码不完整，请检查快捷指令中的 Base64 编码动作。");
    }
  } else {
    raw = new Uint8Array(await body.arrayBuffer());
  }
  if (
    typeof source !== "string" ||
    !hashPattern.test(source.trim().toLowerCase())
  )
    return error(400, "照片标识无效，请确认快捷指令使用 SHA256 生成哈希值。");
  return { raw, source: source.trim().toLowerCase() };
}

async function digest(bytes) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}

async function authorized(request, env) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token || !env.PHOTO_KEY_SHA256) return false;
  return (
    (await digest(new TextEncoder().encode(token))) === env.PHOTO_KEY_SHA256
  );
}

// Keep the compressed image and colour profile. Discard EXIF, XMP, IPTC,
// comments, embedded thumbnails and any data appended after the JPEG.
export function cleanJPEG(input) {
  if (input[0] !== 255 || input[1] !== 216) return null;
  let pos = 2,
    width = 0,
    height = 0,
    scanned = false;
  const parts = [input.subarray(0, 2)];
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  while (pos < input.length && parts.length < 1024) {
    const start = pos;
    if (input[pos++] !== 255) return null;
    while (input[pos] === 255) pos++;
    const marker = input[pos++];
    if (marker === 217) {
      if (!scanned || !width || !height) return null;
      parts.push(input.subarray(start, pos));
      return { width, height, blob: new Blob(parts, { type: "image/jpeg" }) };
    }
    if (pos + 2 > input.length || marker < 192 || marker === 216) return null;
    const size = view.getUint16(pos);
    if (size < 2 || pos + size > input.length) return null;
    if ([192, 193, 194].includes(marker)) {
      if (size < 11 || width) return null;
      height = view.getUint16(pos + 3);
      width = view.getUint16(pos + 5);
      if (!width || !height || Math.max(width, height) > 4096) return null;
    }
    const app = marker >= 224 && marker <= 239;
    const icc =
      marker === 226 &&
      size > 16 &&
      new TextDecoder().decode(input.subarray(pos + 2, pos + 14)) ===
        "ICC_PROFILE\0";
    pos += size;
    if (marker === 218) {
      if (!width || size < 8) return null;
      const from = pos;
      while (pos < input.length) {
        if (input[pos] !== 255) {
          pos++;
          continue;
        }
        const next = input[pos + 1];
        if (next !== 0 && !(next >= 208 && next <= 215)) break;
        pos += 2;
      }
      if (from === pos) return null;
      scanned = true;
    }
    if ((!app || icc) && marker !== 254) parts.push(input.subarray(start, pos));
  }
  return null;
}

async function listPhotos(bucket, known) {
  const photos = [];
  let cursor;
  do {
    const page = await bucket.list({
      prefix,
      cursor,
      include: ["customMetadata"],
    });
    for (const file of page.objects) {
      const id = file.key.slice(prefix.length, -4);
      if (!file.key.endsWith(".jpg") || !hashPattern.test(id)) continue;
      const {
        width,
        height,
        source,
        title,
        caption,
        location,
        date,
        originalDate,
      } = file.customMetadata ?? {};
      if (known) {
        if (hashPattern.test(source)) photos.push(source);
      } else if (!file.customMetadata?.withdrawn && +width > 0 && +height > 0) {
        photos.push({
          id,
          width: +width,
          height: +height,
          uploaded: originalDate || file.uploaded.toISOString(),
          title,
          caption,
          location,
          date,
        });
      }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (known)
    return new Response(["ready", ...photos].join("\n"), { headers: noStore });
  photos.sort((a, b) => b.uploaded.localeCompare(a.uploaded));
  return Response.json(photos, {
    headers: { "Cache-Control": "public, max-age=60" },
  });
}

export async function onRequest({ request, env }) {
  const bucket = env.PHOTOGRAPHY;
  const url = new URL(request.url);
  const known = url.searchParams.has("known");
  if (!bucket) return error(503, "摄影存储暂不可用，请稍后重试。");
  if (request.method === "GET" && !known) return listPhotos(bucket, false);
  if (!(await authorized(request, env)))
    return error(401, "发布码无效，请重新复制完整的发布码。");
  if (request.method === "GET") return listPhotos(bucket, true);
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const upload = await readUpload(request);
  if (upload instanceof Response) return upload;
  const photo = cleanJPEG(upload.raw);
  if (!photo)
    return error(
      415,
      "需要完整的 JPEG 图片，请确认长边缩至 2560 像素后转换为 JPEG。",
    );
  if (url.searchParams.has("validate"))
    return new Response("validated", { headers: noStore });
  const id = await digest(await photo.blob.arrayBuffer());
  const saved = await bucket
    .put(prefix + id + ".jpg", photo.blob, {
      onlyIf: { etagDoesNotMatch: "*" },
      httpMetadata: {
        contentType: "image/jpeg",
        cacheControl: "public, max-age=86400",
      },
      customMetadata: {
        width: String(photo.width),
        height: String(photo.height),
        source: upload.source,
      },
    })
    .catch(() => undefined);
  if (saved === undefined) return error(503, "图床写入失败，请稍后重试。");
  return new Response(saved ? "published" : "existing", { headers: noStore });
}
