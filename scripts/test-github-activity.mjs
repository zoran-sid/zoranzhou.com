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
  assert.equal(s.streak, "01-30 → 02-02");
  assert.equal(s.peakMonth, 1);
  assert.equal(s.peakWeekday, 0);
  assert.equal(s.weeks[0].offset, 4);
  assert.equal(s.weeks[0].range, "01-01 – 01-03");
  assert.equal(
    s.weeks.reduce((sum, w) => sum + w.sum, 0),
    11,
  );
  assert.equal(activitySummary("2024-01-01", Array(366).fill(1)).longest, 366);
  assert.equal(activitySummary("2027-01-01", [0]).streak, "—");
});
test("annual totals exclude private contributions, stars include public forks and languages exclude forks", async (t) => {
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
  await import(url);
  const previous = await readFile(file, "utf8");
  const { counts, totals, stars, languages, start, end } = JSON.parse(previous);
  assert.equal(start, end.slice(0, 4) + "-01-01");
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
});
