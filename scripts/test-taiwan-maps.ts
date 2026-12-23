import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { googleRoute, googlePlace } from "../src/lib/taiwan-maps";
import { taiwanActual } from "../src/data/taiwan-actual-trip";
import { taiwanPlans } from "../src/data/taiwan-trip";
import { taiwanFood } from "../src/data/taiwan-food";

const west = taiwanPlans.filter((plan) => plan.journey === "west");
const text = (value: unknown) => JSON.stringify(value);
const weekday = (date: string) =>
  new Date(`2026/${date} 12:00:00 GMT`).getUTCDay();

test("every journey/date combination has eight consecutive days and seven nights", () => {
  assert.equal(
    new Set(taiwanPlans.map((p) => `${p.journey}-${p.departure}`)).size,
    4,
  );
  for (const plan of taiwanPlans) {
    assert.equal(plan.days.length, 8);
    assert.match(plan.days[0].date, new RegExp(`12/${plan.departure}$`));
    assert.equal(plan.days.filter((d) => !d.stay.startsWith("返程")).length, 7);
    for (let i = 1; i < 8; i++)
      assert.equal(
        new Date(`2026/${plan.days[i].date} GMT`).getTime() -
          new Date(`2026/${plan.days[i - 1].date} GMT`).getTime(),
        86400000,
      );
  }
});

test("west route retains 4/2/1 nights and all requested Taipei experiences", () => {
  for (const plan of west) {
    for (const [city, nights] of [
      ["台北", 4],
      ["台南", 2],
      ["高雄", 1],
    ] as const)
      assert.equal(
        plan.days.filter((d) => d.stay.startsWith(city)).length,
        nights,
      );
    const names = plan.days
      .flatMap((d) => d.stops.map((s) => s.name))
      .join(" ");
    for (const name of [
      "故宫",
      "凤梨酥",
      "101",
      "国父纪念馆",
      "惠安公园",
      "南丰天玥泉",
      "市场",
      "小潘",
      "龙虎塔",
    ])
      assert.ok(names.includes(name), `${plan.id}: ${name}`);
    assert.ok(!plan.days[4].stops.some((s) => /汤屋/.test(s.name)));
    assert.doesNotMatch(text(plan.days[4]), /九份|高铁板桥/);
    assert.ok(plan.days[4].legs.some((l) => l.label === "高铁台北 → 高铁台南"));
    assert.ok(plan.days[4].legs.some((l) => /小潘 → 台北车站/.test(l.label)));
    assert.ok(!plan.days[6].stops.some((s) => s.name.includes("龙虎塔")));
    assert.equal(
      plan.days[7].stops.find((s) => s.name.includes("龙虎塔"))!.priority,
      "optional",
    );
  }
});

test("Presidential Office is always on a weekday", () => {
  for (const plan of taiwanPlans) {
    const office = plan.days.find((d) =>
      d.stops.some((s) => s.mapQuery.includes("總統府")),
    );
    assert.ok(office, plan.id);
    assert.ok(
      weekday(office.date) >= 1 && weekday(office.date) <= 5,
      `${plan.id}: ${office.date}`,
    );
  }
});

test("both journeys switch D6 night market automatically for Wednesday", () => {
  for (const plan of taiwanPlans) {
    const d6 = plan.days[5];
    if (weekday(d6.date) === 3) {
      assert.ok(d6.stops.some((s) => s.name.includes("武圣")));
      assert.ok(!d6.stops.some((s) => s.mapQuery.includes("大東")));
      assert.match(text(d6), /大东休市|大东.*今晚休市/);
    } else {
      assert.ok(d6.stops.some((s) => s.name.includes("大东")));
      assert.equal(weekday(d6.date), 2);
    }
  }
});

test("all stops have an approach and explicit priority without binding hotels", () => {
  assert.doesNotMatch(
    text(taiwanPlans),
    /天雲|天云|康桥|康橋|開封街一段33號|建國二路295號/,
  );
  for (const p of taiwanPlans)
    for (const d of p.days)
      for (const s of d.stops) {
        assert.ok(s.approach.trim());
        assert.ok(["core", "optional"].includes(s.priority));
        assert.equal(
          new URL(googlePlace(s).embedUrl).searchParams.get("q"),
          s.mapQuery,
        );
      }
});

test("route embeds keep public-transport/walking modes and exact named endpoints", () => {
  for (const plan of taiwanPlans)
    for (const day of plan.days)
      for (const leg of day.legs) {
        if (!leg.url.startsWith("https://www.google.com/maps/dir/?")) continue;
        const route = googleRoute(leg.url);
        assert.ok(route, `${plan.id} D${day.id}: ${leg.label}`);
        const external = new URL(leg.url),
          embed = new URL(route.embedUrl);
        assert.equal(
          embed.searchParams.get("saddr"),
          external.searchParams.get("origin"),
        );
        assert.equal(
          embed.searchParams.get("daddr"),
          external.searchParams.get("destination"),
        );
        assert.equal(
          embed.searchParams.get("dirflg"),
          route.mode === "walking" ? "w" : "r",
        );
      }
  for (const url of [
    "invalid",
    "https://example.com/maps/dir/?api=1&origin=A&destination=B&travelmode=walking",
    "https://www.google.com/maps/dir/?api=1&origin=A&destination=B",
    taiwanPlans[0].days[0].previewUrl,
  ])
    assert.equal(googleRoute(url), undefined);
});

test("Cijin ferry connects piers, with walking separately to the coast", () => {
  for (const plan of taiwanPlans) {
    const day = plan.days[6];
    const ferry = new URL(
      day.legs.find((l) => l.label.includes("查渡轮"))!.url,
    );
    assert.equal(ferry.searchParams.get("origin"), "鼓山輪渡站 高雄市");
    assert.equal(ferry.searchParams.get("destination"), "旗津輪渡站 高雄市");
    assert.equal(ferry.searchParams.get("travelmode"), "transit");
    assert.equal(
      googleRoute(day.legs.find((l) => l.label === "旗津码头 → 海岸步行")!.url)
        ?.mode,
      "walking",
    );
  }
});

test("west southbound transfer distinguishes HSR Tainan, Shalun, downtown station", () => {
  for (const plan of west) {
    const routes = plan.days[4].legs.map((l) => new URL(l.url));
    assert.ok(
      routes.some(
        (u) =>
          u.searchParams.get("origin") === "高鐵台南站" &&
          u.searchParams.get("destination") === "沙崙車站" &&
          u.searchParams.get("travelmode") === "walking",
      ),
    );
    assert.ok(
      routes.some(
        (u) =>
          u.searchParams.get("origin") === "沙崙車站" &&
          u.searchParams.get("destination") === "臺鐵臺南站",
      ),
    );
  }
});

test("all nineteen foods are distinct, appear along the west route, and include required preparations", () => {
  assert.equal(taiwanFood.length, 19);
  assert.equal(new Set(taiwanFood.map((f) => f.id)).size, 19);
  for (const plan of west) {
    const areas = new Set(
      plan.days.flatMap((d) => d.stops.flatMap((s) => s.food?.areas ?? [])),
    );
    for (const food of taiwanFood)
      assert.ok(
        food.areas.some((area) => areas.has(area)),
        food.name,
      );
    const museum = plan.days.find((d) =>
      d.stops.some((s) => s.name.includes("DIY")),
    )!;
    const chifeng = museum.stops.find((s) => s.name.includes("赤峰街"))!;
    assert.ok(chifeng.food?.links?.some((l) => l.label.includes("金猪食堂")));
    const anping = plan.days[5].stops.find((s) => s.name.includes("安平老街"))!;
    assert.match(anping.food!.label!, /白糖粿/);
    const dinner = plan.days[6].stops.find((s) => s.name.includes("永心浮岛"))!;
    assert.equal(dinner.food?.standalone, true);
  }
  assert.match(
    taiwanFood.find((f) => f.id === "blood-cake")!.note,
    /加香菜与花生粉/,
  );
  assert.match(
    taiwanFood.find((f) => f.id === "bread")!.note,
    /葱花、肉松、菠萝/,
  );
  assert.match(
    taiwanFood.find((f) => f.id === "teppan")!.note,
    /高丽菜、豆芽菜/,
  );
});

test("east alternative preserves museum/workshop day and gates Blue train/airport detour", () => {
  for (const plan of taiwanPlans.filter((p) => p.journey === "east")) {
    assert.deepEqual(
      plan.days.slice(3, 7).map((d) => d.stay.split(" · ")[0]),
      ["花莲", "台东", "台南", "高雄"],
    );
    for (const term of ["故宫", "DIY"])
      assert.ok(
        plan.days[2].stops.some(
          (s) => s.name.includes(term) && s.priority === "core",
        ),
      );
    assert.match(plan.days[5].note, /默认上午搭台铁南回线常规班次/);
    assert.match(text(plan.days[5].sections), /通常安排在午后/);
    assert.match(text(plan.days[7].sections), /晚班机/);
    assert.match(text(plan.days[7].sections), /去回两班/);
  }
});

test("article leads with the interactive planner and keeps background notes below it", () => {
  const article = readFileSync(
    new URL("../src/content/blog/taiwan-seven-days-2026.mdx", import.meta.url),
    "utf8",
  );
  const planner = article.indexOf("<TaiwanTripPlanner />");
  assert.ok(planner > 0);
  assert.ok(planner < article.indexOf("这次住过的酒店"));
  assert.ok(planner < article.indexOf("行前联票参考"));
  assert.doesNotMatch(article, /现金怎么带|现金预算/);
  assert.doesNotMatch(article, /八天怎么走，先把重点留住|## D[1-8]/);
  const component = readFileSync(
    new URL("../src/components/TaiwanTripPlanner.astro", import.meta.url),
    "utf8",
  );
  assert.match(component, /leg.at === stop.mapQuery[\s\S]+data-stop-guide/);
  assert.ok(
    component.indexOf("data-shared-budget") <
      component.indexOf('class="tw-map-column"'),
  );
});

test("arrival only settles in and browses Ningxia, without Dihua/temple detours", () => {
  for (const p of taiwanPlans) {
    const d = p.days[0];
    assert.equal(d.stops.length, 3);
    assert.match(d.stops[2].name, /宁夏/);
    assert.ok(!d.stops.some((s) => /迪化|城隍|码头/.test(s.name)));
  }
});
test("north outing finishes at Tianyue after Tamsui, with Beitou reserved for the bath", () => {
  for (const p of west) {
    const museum = p.days.find((d) =>
      d.stops.some((s) => s.name.includes("故宫")),
    )!;
    assert.notEqual(weekday(museum.date), 1);
    const north = p.days.find((d) =>
      d.stops.some((s) => s.name.includes("南丰天玥泉")),
    )!;
    assert.equal(north.id, p.departure === "10" ? 3 : 4);
    assert.doesNotMatch(
      text(north),
      /龙山|龙门|龍山|瀧乃|北投公园|北投公園|地热谷|地熱谷|硫磺谷|夜逛/,
    );
    const bath = north.stops.at(-1)!;
    const tamsui = north.stops.findIndex((s) => s.name.includes("文化阿给"));
    assert.ok(tamsui >= 0 && tamsui < north.stops.length - 1);
    assert.match(bath.mapQuery, /南豐天玥泉.*中山路3號/);
    assert.match(bath.detail, /Klook.*候位/);
    assert.match(bath.period, /最后一站/);
    assert.match(
      north.stops.find((s) => s.name.includes("双连"))!.mapQuery,
      /民生西路45巷/,
    );
    assert.match(north.stops[tamsui].mapQuery, /中正路138號/);
    assert.ok(north.legs.some((l) => /淡水站 → 新北投/.test(l.label)));
    const bathWalk = north.legs.find((l) =>
      /新北投站 → 南丰天玥泉/.test(l.label),
    )!;
    const directions = new URL(bathWalk.url).searchParams;
    assert.equal(directions.get("destination"), bath.mapQuery);
    assert.equal(directions.get("travelmode"), "walking");
    const d2 = p.days[1];
    const idx = (n: string) => d2.stops.findIndex((s) => s.name.includes(n));
    assert.ok(idx("101登顶") < idx("虎林"));
    assert.ok(idx("惠安公园") >= 0 && idx("虎林") < idx("惠安公园"));
    assert.ok(idx("惠安公园") < idx("竹村"));
    assert.equal(d2.stops[idx("惠安公园")].priority, "optional");
  }
});
test("museum/workshop days continue to Chifeng and postcard options", () => {
  for (const p of taiwanPlans) {
    const d = p.days.find((d) => d.stops.some((s) => s.name.includes("故宫")))!;
    const idx = (n: string) => d.stops.findIndex((s) => s.name.includes(n));
    assert.ok(idx("DIY") >= 0 && idx("DIY") < idx("赤峰街"));
    assert.equal(idx("饶河街"), -1);
    assert.ok(d.legs.some((l) => /郭元益.*中山/.test(l.label)));
    assert.match(text(d.sections), /明信片.*NT\$6/);
  }
});
test("Kaohsiung dinner offers public booking information without private times", () => {
  for (const p of taiwanPlans) {
    const d = p.days[6];
    const dinner = d.stops.find((s) => s.name.includes("永心浮岛"))!;
    assert.doesNotMatch(text(d), /已订位|尚未订位/);
    assert.doesNotMatch(text(dinner), /\d{2}:\d{2}/);
    assert.match(dinner.detail, /户外港景/);
    assert.ok(d.legs.some((l) => /官方菜单与订位/.test(l.label)));
  }
});

test("west Anping lunch prefers Wenzhang with Acai as the optional backup", () => {
  for (const plan of west) {
    const d6 = plan.days[5];
    const primary = d6.stops.find((s) => s.name.includes("文章牛肉汤"))!;
    const backup = d6.stops.find((s) => s.name.includes("阿财"))!;
    assert.equal(primary.priority, "core");
    assert.equal(backup.priority, "optional");
    assert.match(backup.mapQuery, /古堡街5號/);
    if (weekday(d6.date) === 3) assert.match(backup.detail, /先看门店公告/);
  }
});

test("main southbound timing references the public train from Taipei", () => {
  assert.match(
    text(west[0].days[4].sections),
    /0637 次，台北站 12:21 出发、高铁台南站 14:06/,
  );
});

test("daily Google routes preserve waypoint order and keep transfers addressable", () => {
  function points(url: string) {
    const p = new URL(url).searchParams;
    return [
      p.get("origin"),
      ...(p.get("waypoints")?.split("|") ?? []),
      p.get("destination"),
    ];
  }
  for (const plan of [taiwanActual, ...taiwanPlans]) {
    for (const d of plan.days) {
      const url = new URL(d.previewUrl);
      assert.equal(url.searchParams.get("api"), "1");
      assert.ok(
        (url.searchParams.get("waypoints")?.split("|").length ?? 0) <= 9,
      );
      assert.ok(url.href.length <= 2048);
      assert.ok(
        d.legs
          .filter((leg) => leg.transfer)
          .every((leg) => googleRoute(leg.url)),
      );
    }
  }
  for (const plan of west) {
    const days = plan.days;
    assert.match(points(days[0].previewUrl)[1]!, /A1台北車站/);
    assert.match(
      points(days[3].previewUrl).at(-1)!,
      plan.departure === "10" ? /赤峰街/ : /天玥泉/,
    );
    assert.deepEqual(points(days[4].previewUrl).slice(0, 4), [
      "臺北車站",
      "高鐵台南站",
      "沙崙車站",
      "臺鐵臺南站",
    ]);
    const harbor = points(days[6].previewUrl).filter((p) =>
      /輪渡站|海岸/.test(p ?? ""),
    );
    assert.deepEqual(harbor, [
      "鼓山輪渡站 高雄市",
      "旗津輪渡站 高雄市",
      "旗津海岸公園 高雄市",
      "旗津輪渡站 高雄市",
      "鼓山輪渡站 高雄市",
    ]);
  }
});

test("actual trip retains the eight confirmed days and keeps archive options out of its mapped stops", () => {
  const { days } = taiwanActual;
  assert.deepEqual(
    days.map((day) => day.date),
    ["12/10", "12/11", "12/12", "12/13", "12/14", "12/15", "12/16", "12/17"],
  );
  for (const [id, pattern] of [
    [2, /总统府.*中正纪念堂.*鼎泰丰.*中正纪念堂.*竹村.*金猪食堂/],
    [3, /霞海城隍庙.*小白宫.*前清英国领事官邸.*南丰天玥泉/],
    [4, /慈諴宫.*故宫博物院.*郭元益.*西门町/],
    [5, /高铁台北站.*道达旅店.*安平树屋.*安平古堡.*文章牛肉汤.*林百货/],
    [6, /奇美博物馆.*渔光岛.*鱼金台湾鲜鱼汤/],
    [7, /台铁台南站.*台铁鼓山站.*高雄真爱馆.*旗后灯塔.*永心浮岛.*六合夜市/],
    [8, /高雄真爱馆.*高雄国际机场/],
  ] as const) {
    assert.match(days[id - 1].stops.map((s) => s.name).join(" / "), pattern);
  }
  assert.doesNotMatch(
    days.flatMap((day) => day.stops.map((stop) => stop.name)).join(" "),
    /盐埕天后宫|八里|龙虎塔|惠安公园|虎林|小潘|Bar TCRC/,
  );
  const harbor = days[6];
  assert.match(
    harbor.stops.find((s) => s.name === "旗津海边")!.detail,
    /码头名称待核对/,
  );
  assert.doesNotMatch(
    new URL(harbor.previewUrl).searchParams.get("waypoints") ?? "",
    /棧貳庫|輪渡站/,
  );
  assert.match(text(harbor.legs), /C18 鼓山 → C12 驳二大义/);
});

test("each actual route or reference appears beside a stop from the same day", () => {
  for (const day of taiwanActual.days) {
    const points = new Set(day.stops.map((stop) => stop.mapQuery));
    for (const leg of day.legs) {
      assert.ok(
        points.has(leg.at),
        `D${day.id}: ${leg.label} is missing a matching stop`,
      );
    }
  }
});
