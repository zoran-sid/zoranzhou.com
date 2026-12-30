import assert from "node:assert/strict";
import test from "node:test";
import {
  findTranslation,
  hasReadableBody,
  isPublished,
  isArticle,
  writingSection,
  formatLabel,
  writingCategory,
  writingFormat,
  type ContentRecord,
} from "../src/lib/content-policy";
import { ARTICLE_PAGE_SIZE, paginateEntries } from "../src/lib/pagination";
const entry = (
  data: ContentRecord["data"] = {},
  collection = "blog",
  body = "A readable entry",
): ContentRecord => ({
  collection,
  slug: "source",
  body,
  data: { lang: "zh-CN", ...data },
});
test("unpublished and unfinished writing does not enter reading indexes", () => {
  assert.equal(isPublished(entry({ draft: true })), false);
  assert.equal(isPublished(entry({ published: false }, "routes")), false);
  assert.equal(
    hasReadableBody(entry({}, "essays", " \n<!-- to write -->\n")),
    false,
  );
  assert.equal(
    hasReadableBody(entry({}, "essays", "<!-- note -->\n正文")),
    true,
  );
});
test("language switching needs one public translation in the same collection", () => {
  const source = entry({ translationKey: "pair" });
  const translated = {
    ...entry({ lang: "en", translationKey: "pair" }),
    slug: "different-slug",
  };
  assert.equal(findTranslation([source, translated], source, "en"), translated);
  assert.equal(
    findTranslation([entry({ lang: "en" })], entry(), "en"),
    undefined,
  );
  assert.equal(
    findTranslation(
      [translated, { ...translated, slug: "duplicate" }],
      source,
      "en",
    ),
    undefined,
  );
  assert.equal(
    findTranslation(
      [{ ...translated, data: { ...translated.data, draft: true } }],
      source,
      "en",
    ),
    undefined,
  );
  assert.equal(
    findTranslation([{ ...translated, collection: "research" }], source, "en"),
    undefined,
  );
});
test("route translations use route identity even when the translation key differs", () => {
  const source = entry(
    { routeId: "route-0123456789ab", translationKey: "one" },
    "routes",
  );
  const translated = entry(
    { lang: "en", routeId: "route-0123456789ab", translationKey: "two" },
    "routes",
  );
  assert.equal(findTranslation([source, translated], source, "en"), translated);
});
test("life filters include essays and travel regardless of their collection", () => {
  assert.equal(writingCategory(entry({ tags: ["Travel"] })), "life");
  assert.equal(writingCategory(entry({}, "essays")), "life");
  assert.equal(writingCategory(entry({}, "research")), "research");
  assert.equal(writingCategory(entry({ tags: ["Linux"] })), "technology");
});
test("research analysis is classified from its metadata, not as a guide", () => {
  const analysis = entry({ categories: ["安全研究", "AI安全"] });
  assert.equal(writingCategory(analysis), "research");
  assert.equal(writingFormat(analysis), "research");
  assert.equal(
    writingFormat(entry({ categories: ["Security Research"] })),
    "research",
  );
  assert.equal(writingFormat(entry({}, "research")), "research");
  assert.equal(writingFormat(entry({ tags: ["Linux"] })), "guide");
  assert.equal(writingFormat(entry({ tags: ["Life"] })), "essay");
  assert.equal(writingFormat(entry({}, "essays")), "essay");
  // Explicit author choices always win over the fallback.
  assert.equal(
    writingFormat(entry({ format: "essay", categories: ["安全研究"] })),
    "essay",
  );
  assert.equal(formatLabel(analysis, "zh-CN"), "研究分析");
  assert.equal(formatLabel(entry({}, "essays"), "zh-CN"), "随笔");
  assert.equal(formatLabel(entry({ tags: ["Linux"] }), "en"), "Guides");
});
test("itineraries, everyday notes and technical guides keep distinct reading paths", () => {
  const trip = entry({ format: "travel", publication: "approved" });
  assert.equal(writingSection(trip), "travel");
  assert.equal(writingCategory(trip), "life");
  assert.equal(isArticle(trip), false);
  assert.equal(isPublished(trip), true);
  assert.equal(isPublished(entry({ format: "travel" })), false);
  assert.equal(formatLabel(trip, "zh-CN"), "旅行攻略");
  assert.equal(
    writingSection(entry({ format: "note", tags: ["Travel"] })),
    "note",
  );
  assert.equal(isArticle(entry({ format: "guide" })), true);
  assert.equal(writingFormat(entry({ tags: ["Travel"] })), "essay");
});
test("weekly posts and legacy writing are articles with separate archives", () => {
  assert.equal(writingSection(entry({ format: "essay", tags: ["周记"] })), "life");
  assert.equal(writingSection(entry({ tags: ["reading review"] }, "essays")), "library");
  assert.equal(writingSection(entry({ tags: ["Life"] })), "life");
  assert.equal(writingSection(entry({ format: "research" })), "writing");
  for (const post of [
    entry({ format: "essay", tags: ["周记"] }),
    entry({ format: "guide" }),
    entry({ format: "research" }),
    entry({}, "essays"),
    entry({}, "research"),
    entry({}),
  ]) {
    assert.equal(isArticle(post), true);
  }
});

test("blog pagination preserves all entries and valid return links", () => {
  const entries = Array.from({ length: ARTICLE_PAGE_SIZE * 2 + 1 }, (_, index) => index);
  const pages = paginateEntries(entries, "/blog", ARTICLE_PAGE_SIZE);
  assert.deepEqual(
    pages.flatMap((page) => page.entries),
    entries,
  );
  assert.equal(pages[0].page.prev, undefined);
  assert.equal(pages[1].page.prev, "/blog");
  assert.equal(pages[1].page.next, "/blog/3");
  assert.equal(pages[2].page.next, undefined);
  assert.equal(pages[2].page.total, entries.length);
  const empty = paginateEntries([], "/blog");
  assert.equal(empty.length, 1);
  assert.equal(empty[0].page.last, 1);
  assert.equal(empty[0].page.next, undefined);
});

test("new-format writing needs explicit approval while legacy publication stays compatible", () => {
  const entry = {
    collection: "blog",
    slug: "a-note",
    body: "Three sentences.",
    data: { lang: "zh-CN", format: "note" as const },
  };
  assert.equal(isPublished(entry), false);
  assert.equal(
    isPublished({ ...entry, data: { ...entry.data, publication: "approved" } }),
    true,
  );
  assert.equal(
    isPublished({
      ...entry,
      data: { ...entry.data, publication: "approved", draft: true },
    }),
    false,
  );
});
