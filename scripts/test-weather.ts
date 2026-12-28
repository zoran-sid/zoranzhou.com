import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequestGet } from "../functions/api/weather";

test("Hong Kong weather uses only the observatory, never forwards visitor data and drops stale reports", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "caches");
  const store = new Map<string, Response>();
  Object.defineProperty(globalThis, "caches", {
    configurable: true,
    value: {
      default: {
        async match(key: string) {
          return store.get(key)?.clone();
        },
        async put(key: string, value: Response) {
          store.set(key, value);
        },
      },
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "caches", previous);
    else Reflect.deleteProperty(globalThis, "caches");
  });
  const now = Date.now();
  const report = {
    temperature: {
      recordTime: new Date(now).toISOString(),
      data: [
        { place: "Other", value: 30, unit: "C" },
        { place: "Hong Kong Observatory", value: 17, unit: "C" },
      ],
    },
    icon: [51],
  };
  const spy = t.mock.method(globalThis, "fetch", async () =>
    Response.json(report),
  );
  const get = () =>
    onRequestGet({
      request: new Request("https://zoranzhou.com/api/weather?extra=1", {
        headers: { Cookie: "private" },
      }),
      waitUntil: () => {},
    });
  const result = await get();
  assert.deepEqual(await result.json(), {
    temperature: 17,
    observed: now,
    icon: 51,
  });
  assert.deepEqual(await (await get()).json(), {
    temperature: 17,
    observed: now,
    icon: 51,
  });
  assert.equal(spy.mock.callCount(), 1);
  assert.equal(store.has("https://zoranzhou.com/api/weather"), true);
  assert.equal(spy.mock.calls[0].arguments[1]?.headers, undefined);
  store.clear();
  report.temperature.recordTime = new Date(now - 7200000).toISOString();
  assert.equal((await get()).status, 503);
  report.temperature.recordTime = new Date(now).toISOString();
  report.temperature.data.pop();
  assert.equal((await get()).status, 503);
  assert.equal(store.size, 0);
});
