import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { onRequest } from "../functions/api/journeys";
import { parseGpx } from "../src/lib/routes/gpx";
import { createRouteId } from "../src/lib/routes/identity";
import {
  fingerprint,
  publicTrack,
  day,
  readPublicTrack,
} from "../src/lib/routes/phone";
import { journey } from "../src/lib/routes/mobile-list";
import { calculateKilometreSplits } from "../src/lib/routes/splits";
const xml =
  '<gpx creator="Garmin"><trk><name>private</name><trkseg>' +
  [0, 0.004, 0.015, 0.001, 0.016, 0.026, 0.03]
    .map(
      (x, i) =>
        '<trkpt lat="0" lon="' +
        x +
        '"><ele>' +
        i +
        "</ele><time>2026-12-26T17:" +
        String(i * 5).padStart(2, "0") +
        ":00Z</time><extensions><hr>146</hr></extensions></trkpt>",
    )
    .join("") +
  "</trkseg></trk></gpx>";
const route = parseGpx(xml);
const track = publicTrack(route, 300);
test("tracks retain the original GPX identity, split gaps and exclude health and absolute times", async () => {
  assert.equal(day(route.startedAt!), "2026-12-27");
  assert.equal(await fingerprint(route), createRouteId(route));
  assert.deepEqual(
    track.map((s) => s.length),
    [2, 2],
  );
  assert.ok(!/Garmin|private|2026|146/.test(JSON.stringify(track)));
  const parsed = readPublicTrack(track);
  assert.equal(parsed.durationSeconds, 1200);
  assert.ok(parsed.distanceMeters > 2300 && parsed.distanceMeters < 2400);
  assert.ok(calculateKilometreSplits(parsed).length);
  assert.throws(() =>
    readPublicTrack([
      [
        [NaN, 0, null, null],
        [0, 0, null, null],
      ],
    ]),
  );
  assert.throws(() => readPublicTrack(publicTrack(route, 5000)));
});
test("existing GPX files keep their distances and splits without device metadata", async () => {
  for (const name of readdirSync("public/routes").filter((n) =>
    n.endsWith(".gpx"),
  )) {
    const source = parseGpx(readFileSync("public/routes/" + name, "utf8"));
    assert.equal(await fingerprint(source), createRouteId(source));
    const parsed = readPublicTrack(publicTrack(source, 0));
    assert.equal(parsed.distanceMeters, source.distanceMeters);
    assert.equal(parsed.elevationGainMeters, source.elevationGainMeters);
    assert.equal(parsed.segments.length, source.segments.length);
    assert.deepEqual(
      calculateKilometreSplits(parsed).map((s) => s.durationSeconds),
      calculateKilometreSplits(source).map((s) => s.durationSeconds),
    );
  }
});
test("authentication, validation, conditional writes, list and detail", async () => {
  const store = new Map();
  const token = "b".repeat(64);
  const env = {
    ROUTE_KEY_SHA256: createHash("sha256").update(token).digest("hex"),
    PHOTOGRAPHY: {
      async get(k: string) {
        return store.get(k);
      },
      async list(o: any) {
        assert.equal(o.prefix, "journeys/v1/");
        return { objects: [...store.values()] };
      },
      async put(key: string, body: string, opts: any) {
        assert.equal(opts.onlyIf.etagDoesNotMatch, "*");
        if (store.has(key)) return null;
        store.set(key, { key, body, ...opts });
        return {};
      },
    },
  };
  const call = (path: string, data?: any, auth = token) =>
    onRequest({
      env,
      request: new Request(
        "https://zoranzhou.com/api/journeys" + path,
        data
          ? {
              method: "POST",
              headers: {
                Authorization: "Bearer " + auth,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(data),
            }
          : {},
      ),
    });
  const id = await fingerprint(route);
  const payload = {
    id,
    title: "维港",
    kind: "run",
    location: "香港",
    date: "2026-12-27",
    story: "夜跑",
    track,
    confirm: true,
    raw: xml,
  };
  assert.equal((await call("", payload, "wrong")).status, 401);
  for (const key of ["track", "confirm", "kind", "id", "date"])
    assert.equal((await call("", { ...payload, [key]: null })).status, 400);
  assert.equal(
    (await (await call("?validate", payload)).json()).status,
    "validated",
  );
  assert.equal(store.size, 0);
  assert.equal((await (await call("", payload)).json()).status, "published");
  assert.equal(
    (await (await call("", { ...payload, title: "覆盖" })).json()).status,
    "existing",
  );
  const list = await (await call("")).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].title, "维港");
  assert.ok(!list[0].track);
  assert.equal(journey(list[0], "en").url, "/en/map/track/?id=" + id);
  const record = await (await call("?id=" + id)).json();
  assert.deepEqual(record.track, track);
  assert.ok(!record.raw);
  assert.equal(record.story, "夜跑");
  assert.equal((await call("?id=../")).status, 400);
});
