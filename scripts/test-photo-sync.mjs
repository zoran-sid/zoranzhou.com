import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { onRequest, cleanJPEG } from "../functions/api/photography.js";
import { createHash } from "node:crypto";

const token = "b".repeat(64);
const id = "a".repeat(64);
const headers = { Authorization: "Bearer " + token, "X-Photo-ID": id };
function service() {
  const files = new Map();
  const env = {
    PHOTO_KEY_SHA256: createHash("sha256").update(token).digest("hex"),
    PHOTOGRAPHY: {
      async put(key, blob, options) {
        assert.match(key, /^photography\/v1\/[a-f0-9]{64}\.jpg$/);
        assert.equal(options.onlyIf.etagDoesNotMatch, "*");
        if (files.has(key)) return null;
        const file = { key, blob, uploaded: new Date(), ...options };
        files.set(key, file);
        return file;
      },
      async list({ prefix }) {
        assert.equal(prefix, "photography/v1/");
        return { objects: [...files.values()], truncated: false };
      },
    },
  };
  return {
    files,
    call: (path = "", init = {}) =>
      onRequest({
        env,
        request: new Request(
          "https://zoranzhou.com/api/photography" + path,
          init,
        ),
      }),
  };
}
test("writes and source hashes require a dedicated publishing key", async () => {
  const { call, files } = service();
  assert.equal((await call("?known")).status, 401);
  assert.equal((await call("", { method: "POST" })).status, 401);
  assert.equal((await call("", { method: "DELETE", headers })).status, 405);
  assert.equal(
    (
      await call("", {
        method: "POST",
        headers: { ...headers, "Content-Length": "4" },
        body: "oops",
      })
    ).status,
    415,
  );
  assert.equal(files.size, 0);
});
test("fresh JPEGs are deduplicated, metadata stripped, other PicGo images remain separate", async () => {
  const { call, files } = service();
  for (const progressive of [true, false]) {
    const w = progressive ? 160 : 180;
    const image = await sharp({
      create: { width: w, height: 120, channels: 3, background: "#123456" },
    })
      .withExif({ IFD0: { Artist: "private" } })
      .jpeg({ progressive })
      .toBuffer();
    assert.ok(image.includes("private"));
    const send = () =>
      call("", {
        method: "POST",
        headers: { ...headers, "Content-Length": String(image.length) },
        body: image,
      });
    assert.equal(await (await send()).text(), "published");
    assert.equal(await (await send()).text(), "existing");
    const cleaned = Buffer.from(
      await [...files.values()].at(-1).blob.arrayBuffer(),
    );
    assert.ok(!cleaned.includes("private"));
    assert.equal((await sharp(cleaned).metadata()).width, w);
    assert.equal((await sharp(cleaned).raw().toBuffer()).length, w * 120 * 3);
    assert.equal(cleanJPEG(image.subarray(0, -2)), null);
  }
  const photos = await (await call()).json();
  assert.equal(photos.length, 2);
  assert.ok(!JSON.stringify(photos).includes(id));
  assert.ok((await (await call("?known", { headers })).text()).includes(id));
});

test("iPhone JSON and lengthless file requests share validation and deduplication", async () => {
  const { call, files } = service();
  const image = await sharp({
    create: { width: 100, height: 80, channels: 3, background: "#112233" },
  })
    .withExif({ IFD0: { Artist: "private" } })
    .jpeg()
    .toBuffer();
  const post = (data, path = "") =>
    call(path, {
      method: "POST",
      headers: {
        Authorization: headers.Authorization,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(data),
    });
  const data = { source: id.toUpperCase(), jpeg: image.toString("base64") };
  assert.equal(await (await post(data, "?validate")).text(), "validated");
  assert.equal(files.size, 0);
  assert.equal(await (await post(data)).text(), "published");
  assert.equal(
    await (await call("", { method: "POST", body: image, headers })).text(),
    "existing",
  );
  assert.equal(files.size, 1);
  const file = [...files.values()][0];
  assert.equal(file.customMetadata.source, id);
  assert.ok(!Buffer.from(await file.blob.arrayBuffer()).includes("private"));
});
test("rejects broken and oversized transfers without writing a file", async () => {
  const { call, files } = service();
  const post = (body, extra = {}) =>
    call("", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", ...extra },
      body,
    });
  for (const data of [
    "",
    "{",
    '{"jpeg":"$"}',
    '{"jpeg":"YQ==","source":"bad"}',
  ]) {
    assert.equal((await post(data)).status, 400);
  }
  assert.equal(
    (await post('{"jpeg":"YQ==","source":"' + id + '"}')).status,
    415,
  );
  assert.equal((await post("x", { "Content-Length": "10" })).status, 400);
  assert.equal(
    (
      await post(new Uint8Array(12 * 1024 * 1024 + 1), {
        "Content-Type": "image/jpeg",
      })
    ).status,
    413,
  );
  assert.equal(files.size, 0);
});
