// Only this prefix belongs to the phone album. Never list existing PicGo files.
const prefix = "photography/v1/";
const limit = 12 * 1024 * 1024;
const hashPattern = /^[0-9a-f]{64}$/;
const noStore = { "Cache-Control": "no-store" };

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
      const { width, height, source } = file.customMetadata ?? {};
      if (known) {
        if (hashPattern.test(source)) photos.push(source);
      } else if (+width > 0 && +height > 0) {
        photos.push({
          id,
          width: +width,
          height: +height,
          uploaded: file.uploaded.toISOString(),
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
  if (!bucket)
    return new Response("Photo storage unavailable", {
      status: 503,
      headers: noStore,
    });
  if (request.method === "GET" && !known) return listPhotos(bucket, false);
  if (!(await authorized(request, env)))
    return new Response("Unauthorized", { status: 401, headers: noStore });
  if (request.method === "GET") return listPhotos(bucket, true);
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const source = request.headers.get("X-Photo-ID")?.trim().toLowerCase();
  if (!source || !hashPattern.test(source))
    return new Response("Invalid photo ID", { status: 400 });
  const size = Number(request.headers.get("Content-Length"));
  if (!size || size > limit)
    return new Response("Invalid file size", { status: 413 });
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length !== size)
    return new Response("Incomplete file", { status: 400 });
  const photo = cleanJPEG(raw);
  if (!photo)
    return new Response("A resized JPEG is required", { status: 415 });
  const id = await digest(await photo.blob.arrayBuffer());
  const saved = await bucket.put(prefix + id + ".jpg", photo.blob, {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: {
      contentType: "image/jpeg",
      cacheControl: "public, max-age=86400",
    },
    customMetadata: {
      width: String(photo.width),
      height: String(photo.height),
      source,
    },
  });
  return new Response(saved ? "published" : "existing", { headers: noStore });
}
