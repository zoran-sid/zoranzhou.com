import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, copyFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { activitySummary } from "../src/lib/activity.ts";

test("calendar includes partial weeks and streaks spanning month boundaries", () => {
  const input = Array(29).fill(0).concat([1, 2, 4, 1, 0, 3]);
  const s = activitySummary("2026-01-01", input);
  assert.equal(s.total, 11);
  assert.equal(s.active, 5);
  assert.equal(s.longest, 4);
  assert.equal(s.streak, "2026-01-30 → 02-02");
  assert.deepEqual(s.peakMonth, { month: "2026-02", count: 8 });
  assert.equal(s.peakWeekday, 0);
  assert.equal(s.weeks[0].offset, 4);
  assert.equal(s.weeks[0].range, "2026-01-01 – 01-03");
  assert.equal(
    s.weeks.reduce((sum, w) => sum + w.sum, 0),
    11,
  );
  assert.equal(activitySummary("2024-01-01", Array(366).fill(1)).longest, 366);
  assert.equal(activitySummary("2027-01-01", [0]).streak, "—");
});
test("rolling weeks and streaks cross New Year without merging months from different years", () => {
  const input = Array(549).fill(0);
  input[0] = 4;
  input[365] = 5;
  input.splice(-3, 3, 2, 3, 3);
  const s = activitySummary("2025-07-03", input);
  assert.equal(s.weeks.length, 79);
  assert.equal(s.weeks.at(-1).range, "2026-12-27 – 2027-01-02");
  assert.equal(s.streak, "2026-12-31 → 2027-01-02");
  assert.deepEqual(s.months[0], { month: "2025-07", count: 4 });
  assert.deepEqual(s.months[12], { month: "2026-07", count: 5 });
  assert.deepEqual(s.peakMonth, { month: "2027-01", count: 6 });
  assert.equal(s.total, 17);
});

test("18-month totals exclude private contributions, stars include public forks and languages exclude forks", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "activity-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "src/data"), { recursive: true });
  await mkdir(join(root, "scripts"));
  const file = join(root, "src/data/github-activity.json");
  const script = join(root, "scripts/github-activity.mjs");
  await copyFile(new URL("github-activity.mjs", import.meta.url), script);
  const url = pathToFileURL(script);
  const pageInfo = { hasNextPage: false };
  let incomplete = false;
  let chunks = 0;
  t.mock.method(globalThis, "fetch", async (_, request) => {
    const { query } = JSON.parse(request.body);
    const from = query.match(/from:"([^"]+)"/)?.[1];
    if (from) {
      chunks++;
      const contributions = {
        nodes: [{ occurredAt: from, commitCount: 3 }],
        pageInfo: { hasNextPage: incomplete },
      };
      const repos = ["PUBLIC", "PRIVATE", "INTERNAL"].map((visibility) => ({
        visibility,
      }));
      const items = {
        nodes: repos.map((repository) => ({
          occurredAt: from,
          item: { repository },
        })),
        pageInfo,
      };
      return Response.json({
        data: {
          user: {
            contributionsCollection: {
              commits: repos.map((repository) => ({
                repository,
                contributions,
              })),
              issues: items,
              pulls: items,
              reviews: items,
              repositories: {
                nodes: repos.map((repository) => ({
                  occurredAt: from,
                  repository,
                })),
                pageInfo,
              },
            },
          },
        },
      });
    }
    assert.match(query, /privacy:PUBLIC,ownerAffiliations:OWNER/);
    return Response.json({
      data: {
        user: {
          repositories: {
            pageInfo,
            nodes: [5, 8, 3].map((size, i) => ({
              isFork: i === 2,
              stargazerCount: i,
              languages: {
                pageInfo,
                edges: [{ size, node: { name: "Python" } }],
              },
            })),
          },
        },
      },
    });
  });
  const clock = t.mock.method(Date, "now", () =>
    Date.parse("2027-01-01T16:00:00Z"),
  );
  await import(url);
  const previous = await readFile(file, "utf8");
  const { counts, totals, stars, languages, start, end } = JSON.parse(previous);
  assert.equal(start, "2025-07-03");
  assert.equal(end, "2027-01-02");
  assert.equal(chunks, Math.ceil(counts.length / 91));
  assert.equal(
    counts.length,
    1 + (Date.parse(end) - Date.parse(start)) / 86400000,
  );
  assert.equal(counts[0], 7);
  assert.equal(
    counts.reduce((a, b) => a + b, 0),
    7 * chunks,
  );
  assert.equal(totals.commits, 3 * chunks);
  assert.deepEqual(stars, [2, 1, 0]);
  assert.deepEqual(languages, [{ name: "Python", bytes: 13 }]);
  incomplete = true;
  await assert.rejects(import(url + "?retry"), /Incomplete activity/);
  assert.equal(await readFile(file, "utf8"), previous);
  incomplete = false;
  for (const [date, expected] of [
    ["2025-08-28", "2024-02-29"],
    ["2025-08-31", "2024-03-01"],
    ["2026-08-31", "2025-03-01"],
    ["2027-01-03", "2025-07-04"],
  ]) {
    clock.mock.mockImplementation(() => Date.parse(date));
    await import(url + "?" + date);
    const snapshot = JSON.parse(await readFile(file, "utf8"));
    assert.equal(snapshot.end, date);
    assert.equal(snapshot.start, expected);
  }
});
