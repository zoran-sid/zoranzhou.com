import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeShelf, parseShelf } from "./media/collection";
import { parseMediaList } from "../src/lib/media/list";
test("book editions retain curated fields and marks never duplicate", () => {
  const rows = parseShelf(
    '<li class="subject-item"><a href="https://book.douban.com/subject/123/"><img src="https://img3.doubanio.com/view/subject/s/public/a.jpg"></a><h2><a title="活着">活着</a></h2><div class="pub">余华 / 出版社</div><span class="rating5-t"></span><span class="date">2025-02-15</span></li>',
    "books",
  );
  const text =
    "## books\n| name | year | rating | status |\n| --- | --- | --- | --- |\n| 活着 / Alive | 1993 | 4 | read |\n";
  const updated = mergeShelf(text, "books", rows);
  assert.equal(mergeShelf(updated, "books", rows), updated);
  assert.equal(parseMediaList(updated).length, 1);
  assert.equal(parseMediaList(updated)[0].rating, 4);
  assert.equal(rows[0].author, "余华");
  assert.throws(() => parseShelf("login", "books"));
});
test("games use the personal rating, not the community score", () => {
  const [g] = parseShelf(
    '<li><a class="game-poster" href="https://www.douban.com/game/123/"><img alt="小岛" /></a><div class="game-meta">2024-01-01</div><strong>9.6</strong><span class="rating-star allstar40"></span></li>',
    "games",
  );
  assert.equal(g.rating, "4");
  assert.equal(g.year, "2024");
});
test("a series only appears in TV", () => {
  const table =
    "\n| id | name | year | status |\n| --- | --- | --- | --- |\n| douban:123 | First | 2020 | watched |\n";
  assert.deepEqual(
    parseMediaList("## movies" + table + "## tv" + table).map(
      (i) => i.category,
    ),
    ["tv"],
  );
});
