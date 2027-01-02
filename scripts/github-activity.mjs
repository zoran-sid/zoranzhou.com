import { writeFile } from "node:fs/promises";

const day = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const end = iso(Date.now() + 8 * 3600000);
// Include today and exclude the date 18 months ago, clamped to month end.
const today = new Date(end);
const month = today.getUTCMonth() - 18;
const year = today.getUTCFullYear();
const cutoff = Math.min(
  Date.UTC(year, month, today.getUTCDate()),
  Date.UTC(year, month + 1, 0),
);
const start = iso(cutoff + day);
const counts = Array((Date.parse(end) - Date.parse(start)) / day + 1).fill(0);
const sizes = new Map();
const stars = [];
const totals = { commits: 0, issues: 0, pulls: 0, reviews: 0, repositories: 0 };

async function query(fields) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.GH_TOKEN,
      "Content-Type": "application/json",
      "User-Agent": "zoranzhou-activity",
    },
    body: JSON.stringify({
      query: 'query { user(login:"zoran-sid") { ' + fields + " } }",
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error("GitHub HTTP " + response.status);
  const { data, errors } = await response.json();
  if (errors || !data?.user)
    throw Error(errors?.[0]?.message || "GitHub data unavailable");
  return data.user;
}

function record(type, occurredAt, count = 1) {
  const i = (Date.parse(occurredAt.slice(0, 10)) - Date.parse(start)) / day;
  if (
    !Number.isInteger(i) ||
    i < 0 ||
    i >= counts.length ||
    !Number.isSafeInteger(count) ||
    count < 0
  )
    throw Error("Invalid contribution");
  counts[i] += count;
  totals[type] += count;
}

// Only retain aggregates from repositories explicitly marked PUBLIC.
// Split on calendar days when a connection exceeds GitHub's page size.
async function collect(left, right) {
  const from = iso(Date.parse(start) + left * day);
  const to = iso(Date.parse(start) + right * day);
  const { contributionsCollection: c } = await query(`
    contributionsCollection(from:"${from}T00:00:00Z",to:"${to}T23:59:59Z") {
      commits:commitContributionsByRepository(maxRepositories:100) {
        repository { visibility }
        contributions(first:100) { nodes { occurredAt commitCount } pageInfo { hasNextPage } }
      }
      issues:issueContributions(first:100) {nodes{occurredAt item:issue{repository{visibility}}} pageInfo{hasNextPage}}
      pulls:pullRequestContributions(first:100) {nodes{occurredAt item:pullRequest{repository{visibility}}} pageInfo{hasNextPage}}
      reviews:pullRequestReviewContributions(first:100) {nodes{occurredAt item:pullRequestReview{repository{visibility}}} pageInfo{hasNextPage}}
      repositories:repositoryContributions(first:100) {nodes{occurredAt repository{visibility}} pageInfo{hasNextPage}}
    }`);
  const kinds = ["issues", "pulls", "reviews", "repositories"];
  if (
    c.commits.length >= 100 ||
    c.commits.some((r) => r.contributions.pageInfo.hasNextPage) ||
    kinds.some((k) => c[k].pageInfo.hasNextPage)
  ) {
    if (left === right) throw Error("Incomplete activity");
    const mid = Math.floor((left + right) / 2);
    await collect(left, mid);
    await collect(mid + 1, right);
    return;
  }
  for (const { repository, contributions } of c.commits) {
    if (repository?.visibility !== "PUBLIC") continue;
    for (const node of contributions.nodes)
      record("commits", node.occurredAt, node.commitCount);
  }
  for (const kind of kinds) {
    for (const node of c[kind].nodes) {
      if ((node.repository ?? node.item?.repository)?.visibility === "PUBLIC")
        record(kind, node.occurredAt);
    }
  }
}
for (let i = 0; i < counts.length; i += 91)
  await collect(i, Math.min(i + 90, counts.length - 1));

let after = null;
do {
  const { repositories } = await query(`
    repositories(first:50,after:${JSON.stringify(after)},privacy:PUBLIC,ownerAffiliations:OWNER) {
      pageInfo { hasNextPage endCursor }
      nodes {
        isFork stargazerCount
        languages(first:100,orderBy:{field:SIZE,direction:DESC}) {
          pageInfo { hasNextPage }
          edges { size node { name } }
        }
      }
    }`);
  for (const { languages, isFork, stargazerCount } of repositories.nodes) {
    if (!Number.isSafeInteger(stargazerCount) || stargazerCount < 0)
      throw Error("Invalid star count");
    stars.push(stargazerCount);
    if (isFork) continue;
    if (languages.pageInfo.hasNextPage) throw Error("Incomplete languages");
    for (const { size, node } of languages.edges)
      sizes.set(node.name, (sizes.get(node.name) || 0) + size);
  }
  after = repositories.pageInfo.hasNextPage
    ? repositories.pageInfo.endCursor
    : null;
} while (after);
if (!sizes.size) throw Error("Missing language data");
const languages = [...sizes]
  .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
  .map(([name, bytes]) => ({ name, bytes }));
await writeFile(
  new URL("../src/data/github-activity.json", import.meta.url),
  JSON.stringify({
    start,
    end,
    counts,
    totals,
    stars: stars.sort((a, b) => b - a),
    languages,
  }) + "\n",
);
