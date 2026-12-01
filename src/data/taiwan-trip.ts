import { googleDayRoute } from "../lib/taiwan-maps";

export interface TaiwanStop {
  name: string;
  mapQuery: string;
  kind: string;
  detail: string;
  period: string;
  priority: "core" | "optional";
  approach: string;
  food?: TaiwanRouteFood;
}
interface TaiwanRouteFood {
  label?: string;
  standalone?: boolean;
  notes?: string[];
  links?: TaiwanSection["links"];
  areas?: string[];
}
export interface TaiwanSection {
  title: string;
  paragraphs: string[];
  links?: { label: string; url: string }[];
  collapsible?: boolean;
}
export interface TaiwanDay {
  id: number;
  date: string;
  base: string;
  name: string;
  route: string;
  note: string;
  stops: TaiwanStop[];
  previewUrl: string;
  legs: { label: string; url: string; transfer?: boolean }[];
  culture: {
    title: string;
    body: string;
    source: { title: string; url: string };
  };
  sections: TaiwanSection[];
  stay: string;
  pace: string;
}
export interface TaiwanPlan {
  id: string;
  journey: "west" | "east";
  departure: "10" | "11";
  label: string;
  range: string;
  nights: string;
  summary: string;
  days: TaiwanDay[];
  budget: { flight: number; hotel: number; food: number };
}
// Budget estimates per person for the public itinerary.
export const TAIWAN_BUDGET_RESERVE = 8000;
const place = {
  airport: "桃園國際機場",
  a1: "桃園機場捷運 A1台北車站",
  taipei: "臺北車站",
  zhongshan: "捷運中山站 臺北市",
  minquan: "捷運民權西路站 臺北市",
  market: "東三水街市場 臺北市萬華區三水街",
  longshan: "艋舺龍山寺 臺北市廣州街211號",
  office: "總統府三號門 寶慶路 博愛路 臺北市",
  ximen: "西門紅樓 臺北市成都路10號",
  cks: "中正紀念堂 臺北市",
  dihua: "迪化街一段 臺北市大同區",
  xiahai: "台北霞海城隍廟 臺北市迪化街一段61號",
  wharf: "大稻埕碼頭 臺北市",
  ningxia: "寧夏夜市 臺北市",
  raohe: "饒河街觀光夜市 臺北市",

  museum: "國立故宮博物院 臺北市士林區至善路二段221號",
  shilin: "捷運士林站 臺北市",
  diy: "郭元益糕餅博物館 士林館 臺北市文林路546號4樓",
  memorial: "國父紀念館 臺北市仁愛路四段505號",
  tower: "台北101觀景台 臺北市信義路五段7號",
  huiAn: "惠安公園 臺北市信義區吳興街320巷65號",
  linjiang: "臨江街觀光夜市 臺北市大安區",
  dinTai101: "鼎泰豐 101店 臺北市信義路五段7號",
  dinTaiA4: "鼎泰豐 新光三越A4店 臺北市松高路19號",
  shinYeh: "欣葉台菜 信義A9店 臺北市松壽路9號8樓",
  shuangcheng: "雙城街夜市 臺北市中山區",
  chifeng: "赤峰街 臺北市大同區",
  eslite: "誠品生活南西 臺北市南京西路14號",
  goldPig: "金豬食堂 臺北市南京東路一段29號",
  leechi: "台北犁記 臺北市長安東路二段67號",
  beitou: "捷運新北投站 臺北市",
  bath: "北投南豐天玥泉溫泉會館 臺北市北投區中山路3號",
  banqiao: "板橋車站 新北市",
  bakery: "小潘蛋糕坊 中正店 新北市板橋區中正路135巷11之1號",
  hsrTainan: "高鐵台南站",
  shalun: "沙崙車站",
  tainan: "臺鐵臺南站",
  oldtown: "赤崁樓 臺南市中西區",
  temple: "鹽埕天后宮 臺南市南區鹽埕路291巷15號",
  dadong: "大東夜市 臺南市東區林森路一段276號",
  dadongdong: "大東東夜市 臺南市東區林森路一段",
  wusheng: "武聖夜市 臺南市中西區武聖路69巷42號",
  tree: "安平樹屋 臺南市安平區古堡街108號",
  fort: "安平古堡 臺南市安平區國勝路82號",
  anping: "安平老街 延平街 臺南市",
  confucius: "臺南孔廟 臺南市中西區南門路2號",
  fuzhong: "府中街 臺南市中西區",
  art: "臺南國家美術館籌備處 臺南市中西區忠義路二段1號",
  guohua: "國華街三段 永樂市場 臺南市",
  shennong: "神農街 海安路口 臺南市",
  zuoying: "新左營車站 高鐵左營站 高雄市",
  dragon: "蓮池潭龍虎塔 高雄市左營區蓮潭路9號",
  spring: "蓮池潭春秋閣 高雄市",
  formosa: "捷運美麗島站 高雄市",
  pier2: "駁二藝術特區 高雄市",
  pierDayi: "輕軌駁二大義站 C12 高雄市",
  hamasen: "哈瑪星 高雄市",
  sizihwan: "西子灣觀景平台 高雄市",
  gushan: "鼓山輪渡站 高雄市",
  cijin: "旗津輪渡站 高雄市",
  beach: "旗津海岸公園 高雄市",
  khh: "高雄國際機場",
  toucheng: "頭城車站 宜蘭縣",
  waiao: "外澳車站 宜蘭縣",
  waiaoBeach: "外澳沙灘 宜蘭縣",
  hualien: "花蓮車站",
  qixingtan: "七星潭 花蓮縣",
  hualienCity: "東大門夜市 花蓮市",
  taitung: "臺東車站",
  tiehua: "臺東鐵道藝術村 鐵花商圈",
  taitungCoast: "臺東海濱公園",
  fangliao: "枋寮車站",
  taimali: "太麻里車站",
  kaohsiung: "高雄車站",
  history: "國立歷史博物館 臺北市中正區南海路49號",
  shuanglian: "雙連朝市 臺北市中山區民生西路45巷 文昌宮",
  hulin: "虎林街黃昏市場 臺北市信義區虎林街 永春市場",
  takemura: "竹村居酒屋 松仁總店 臺北市信義區松仁路253巷1弄2號",
  tamsui: "捷運淡水站 新北市",
  agei: "老街文化阿給 新北市淡水區中正路138號",
  tamsuiPier: "淡水渡船碼頭 新北市",
  baliPier: "八里渡船頭 新北市",
  bali: "八里渡船頭老街 新北市",

  tcrc: "Bar TCRC 臺南市中西區新美街117號",
  danDan: "丹丹漢堡 成功店 臺南市北區成功路380號",
  wenZhang: "文章牛肉湯 安平路 臺南市安平區",
  preserves: "林永泰興蜜餞行 臺南市安平區延平街84號",
  winterMelon: "林義豐冬瓜茶 赤崁樓 臺南市中西區",
  ljus: "霜花亭 Ljus Kaffe 臺南市中西區",
  herbalTea: "友愛青草茶 臺南市中西區",
  hayashi: "林百貨 臺南市中西區忠義路二段63號",
  yancheng: "捷運鹽埕埔站 O2 高雄市",
  harborBridge: "大港橋 高雄市",
  danDanHarbor: "丹丹漢堡 西子灣店 高雄市鼓山區",
  laoChiang: "老江紅茶牛奶 南台總店 高雄市新興區",
  acai: "阿財牛肉湯 古堡老店 臺南市安平區古堡街5號",
  fudopia: "永心浮島 高雄市鼓山區蓬萊路6之6號 大港倉七庫",
};
type P = keyof typeof place;
const nav = (
  label: string,
  from: P,
  to: P,
  mode: "walking" | "transit" = "transit",
) => ({
  label,
  url: `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin: place[from], destination: place[to], travelmode: mode })}`,
});
const transfer = (...args: Parameters<typeof nav>) => ({
  ...nav(...args),
  transfer: true,
});
const link = (label: string, url: string) => ({ label, url });
const sources = {
  president: "https://www.president.gov.tw/Page/124",
  diy: "https://www.kuos.com/zh-TW/pages/pineapple-cake-diy-introduction",
  palace: "https://www.npm.gov.tw/",
  memorial: "https://www.travel.taipei/zh-tw/attraction/details/24",
  huiAn:
    "https://health.gov.taipei/cp.aspx?n=4099c431a571415e&s=9EA3D85C4D80AB51",
  postcard:
    "https://www.post.gov.tw/post/internet/Postal/index.jsp?ID=2020204&c_id_temp_tabs=41",
  tcrc: "https://inline.app/booking/-MBhmifjhvmPrQTt8LoP:inline-live-1/-MBhmijlj6lQnZhdIksN",
  traCard:
    "https://www.railway.gov.tw/tra-tip-web/tip/tip00C/tipC21/view?subCode=8ae4cac290f06c930190f390e6930537",
  bathPublic:
    "https://www.nf-hotels.com.tw/beitou-hot-spring-resort/%E5%A4%A7%E7%9C%BE%E6%B9%AF/",
  bathNews:
    "https://www.nf-hotels.com.tw/latest-news/%E5%A4%A9%E7%8E%A5%E6%B3%89%E6%9C%80%E6%96%B0%E6%B6%88%E6%81%AF/",
  bathVoucher:
    "https://www.klook.com/zh-TW/activity/48602-beitou-hot-spring-resort-experience-taipei/",
  bakery: "https://www.facebook.com/ThePansCake/",
  festival: "https://www.tainanoutlook.com/activities/426988834",
  temple: "https://www.twtainan.net/zh-tw/attractions/detail/987/",
  art: "https://tainanbiennial.org/venues/",
  night:
    "https://data.tainan.gov.tw/Resource/611e74b4-d09a-4712-b421-aa062fd02854",
  lotus: "https://khh.travel/zh-tw/attractions/detail/11/",
  tra: "https://www.railway.gov.tw/tra-tip-web/tip",
  blue: "https://event.liontravel.com/zh-tw/railtour/breezyblue/products",
  weather: "https://climate.cwa.gov.tw/SeasonalClimate?subpage=Winter",
  ferry: "https://kcs.kcg.gov.tw/",
  hsr: "https://www.thsrc.com.tw/",
  hsrBooking: "https://irs.thsrc.com.tw/IMINT/",
  hsrTimetable:
    "https://www.thsrc.com.tw/ArticleContent/a3b630bb-1066-4352-a1ef-58c7b4e8ef7c",
  hsrEarlyBird:
    "https://www.thsrc.com.tw/ArticleContent/7039d17d-1463-4c14-ad93-4d491dedcad5",
  hsrTainanTransfer:
    "https://www.thsrc.com.tw/ArticleContent/9c5ac6ca-ec89-48f8-aab0-41b738cb1814",
  palaceFare: "https://www.npm.gov.tw/Articles.aspx?l=1&sno=02007004",
  hsrPass: "https://pass.thsrc.com.tw/oatsb2c/home.do",
  hsrPairOffer:
    "https://www.kkday.com/zh-hk/product/100299-foreigners-only-taiwan-high-speed-rail-ticket-taiwan",
  airportRail:
    "https://www.tymetro.com.tw/tymetro-new/tw/_pages/travel-guide/road.php",
  baliFerry:
    "https://www.traffic.ntpc.gov.tw/userfiles/1130901/files/%281150518%E6%9B%B4%E6%96%B0%E5%B1%80%E7%B6%B2%29%E8%97%8D%E8%89%B2%E5%85%AC%E8%B7%AF%E5%9F%BA%E6%9C%AC%E8%B3%87%E8%A8%8A.pdf",
  flagFerry:
    "https://kcs.kcg.gov.tw/Content_List.aspx?Create=1&n=2EDF685BBC9D2857",
};
const routeFood: Partial<Record<P, TaiwanRouteFood>> = {
  ningxia: {
    label: "宁夏夜市小吃",
    notes: ["挑两三样分着吃。住民权西路附近，落地晚可以就近去双城街。"],
    links: [nav("民权西路 → 双城街夜市", "minquan", "shuangcheng", "walking")],
    areas: ["宁夏夜市"],
  },
  hulin: { label: "虎林街熟食摊", areas: ["虎林黄昏市场"] },
  takemura: {
    label: "信义区晚餐",
    notes: [
      "想吃小笼包可以去鼎泰丰，想坐下来吃台菜可去欣叶。临江街夜市适合边走边挑。",
    ],
    links: [
      nav("竹村巷口 → 鼎泰丰 101 店", "takemura", "dinTai101", "walking"),
      nav("竹村巷口 → 鼎泰丰 A4 店", "takemura", "dinTaiA4", "walking"),
      nav("竹村巷口 → 欣叶台菜 A9 店", "takemura", "shinYeh", "walking"),
      nav("竹村巷口 → 临江街夜市", "takemura", "linjiang"),
    ],
  },
  shuanglian: { label: "双连早市早餐", areas: ["双连早市"] },
  xiahai: { label: "迪化街小吃与烘焙", areas: ["大稻埕"] },
  agei: {
    standalone: true,
    links: [nav("淡水站 → 文化阿给", "tamsui", "agei", "walking")],
  },
  diy: { label: "凤梨酥伴手礼", areas: ["士林手作"] },
  chifeng: {
    label: "中山晚餐与汉饼",
    notes: [
      "金猪食堂先查当天候位或订位方式。买传统汉饼可到长安东路二段的台北犁记，有余量再去。",
    ],
    links: [
      nav("中山站 → 金猪食堂", "zhongshan", "goldPig", "walking"),
      nav("中山站 → 台北犁记", "zhongshan", "leechi"),
      link("台北犁记门市", "https://taipeileechi.com.tw/"),
    ],
    areas: ["捷运沿线"],
  },
  raohe: { label: "饶河夜市小吃", areas: ["饶河夜市"] },
  bakery: {
    standalone: true,
    links: [
      nav("板桥站 → 小潘中正店", "banqiao", "bakery", "walking"),
      link("小潘中正店公告", sources.bakery),
    ],
    areas: ["板桥"],
  },
  tcrc: {
    standalone: true,
    links: [
      nav("赤崁楼周边 → Bar TCRC", "oldtown", "tcrc", "walking"),
      link("Bar TCRC 订位", sources.tcrc),
    ],
  },
  danDan: {
    standalone: true,
    links: [nav("中西区 → 丹丹汉堡成功店", "oldtown", "danDan")],
  },
  anping: {
    label: "白糖粿与蜜饯",
    notes: ["沿延平街找现炸白糖粿，想买蜜饯就顺路逛林永泰兴。"],
    links: [nav("延平街 → 林永泰兴蜜饯行", "anping", "preserves", "walking")],
  },
  wenZhang: {
    standalone: true,
    links: [nav("安平老街 → 文章牛肉汤", "anping", "wenZhang", "walking")],
  },
  acai: {
    standalone: true,
    links: [nav("安平古堡 → 阿财牛肉汤", "fort", "acai", "walking")],
  },
  oldtown: {
    label: "赤崁楼附近的茶饮与咖啡",
    notes: ["林义丰买冬瓜茶。想坐一会儿，可以去霜花亭。"],
    links: [
      nav("赤崁楼 → 林义丰冬瓜茶", "oldtown", "winterMelon", "walking"),
      nav("赤崁楼 → 霜花亭", "oldtown", "ljus", "walking"),
    ],
  },
  confucius: {
    label: "府中街茶饮、点心与文创",
    notes: [
      "孔庙有「至圣点心面」。喝杯友爱青草茶，或去林百货看文创、写明信片。",
    ],
    links: [
      nav("孔庙 → 友爱青草茶", "confucius", "herbalTea", "walking"),
      nav("孔庙 → 林百货", "confucius", "hayashi", "walking"),
      link(
        "孔庙 · 至圣点心面",
        "https://www.tn-confucius.org.tw/page.asp?mainid=DD30162E-A1FA-4376-B953-DEE28A090F76",
      ),
    ],
  },
  dadong: {
    label: "大东／大东东夜市晚餐",
    notes: ["先选一份主食，再挑炸物或甜品。两片摊区相邻，走一片就够。"],
    links: [nav("大东 → 大东东", "dadong", "dadongdong", "walking")],
  },
  wusheng: {
    label: "武圣夜市晚餐",
    notes: ["先选一份主食，再挑炸物或甜品。临时营业情况看当天公告。"],
    links: [nav("中西区 → 武圣夜市", "oldtown", "wusheng")],
  },
  guohua: {
    standalone: true,
    notes: ["碗粿、润饼或牛肉汤，选开着的摊店就好。"],
    links: [nav("中西区 → 永乐市场", "oldtown", "guohua", "walking")],
  },
  pier2: {
    label: "哈玛星附近的丹丹汉堡",
    notes: ["想吃南部汉堡就去西子湾店，出发前看当天公休。"],
    links: [
      nav("哈玛星 → 丹丹汉堡西子湾店", "hamasen", "danDanHarbor", "walking"),
    ],
  },
  fudopia: {
    standalone: true,
    notes: ["饭后还想走一站，可去美丽岛看光之穹顶，顺路买杯老江红茶牛奶。"],
    links: [
      nav("鼓山码头 → 永心浮岛", "gushan", "fudopia"),
      link("永心浮岛菜单与订位", "https://linktr.ee/yonshinfudopia"),
      nav("美丽岛站 → 老江红茶牛奶南台总店", "formosa", "laoChiang", "walking"),
    ],
  },
};
function stop(
  key: P,
  name: string,
  period: string,
  kind: string,
  detail: string,
  approach: string,
  optional = false,
): TaiwanStop {
  return {
    name,
    mapQuery: place[key],
    period,
    kind,
    detail,
    approach,
    food: routeFood[key],
    priority: optional ? "optional" : "core",
  };
}
function section(
  title: string,
  paragraphs: string[],
  links?: TaiwanSection["links"],
  collapsible = false,
): TaiwanSection {
  return { title, paragraphs, links, collapsible };
}
function culture(
  title: string,
  body: string,
  sourceTitle: string,
  url: string,
): TaiwanDay["culture"] {
  return { title, body, source: { title: sourceTitle, url } };
}
function day(
  id: number,
  start: number,
  base: string,
  name: string,
  note: string,
  stops: TaiwanStop[],
  legs: TaiwanDay["legs"],
  stay: string,
  sections: TaiwanSection[],
  local: TaiwanDay["culture"],
): TaiwanDay {
  const date = new Date(Date.UTC(2026, 11, start + id - 1));
  const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][
    date.getUTCDay()
  ];
  return {
    id,
    date: `12/${date.getUTCDate()}`,
    base,
    name,
    note,
    stops,
    legs,
    stay,
    sections,
    culture: local,
    pace: weekday,
    route: stops.map((s) => s.name).join(" → "),
    previewUrl: googleDayRoute(stops.map((s) => s.mapQuery)),
  };
}
const dadi = () => [
  stop(
    "dihua",
    "迪化街南段",
    "午后／抵达较早时",
    "老街",
    "从南北货、布行和药材铺看老城生活。第一晚若已天黑，留到老城日再来。",
    "从台北车站或中山站周边前往迪化街一段南端，再沿街向北慢走。",
    true,
  ),
  stop(
    "xiahai",
    "台北霞海城隍庙",
    "散步途中",
    "信仰",
    "看街屋与庙口往来，跟随现场参拜动线。",
    "沿迪化街一段走到61号庙口；小街人多，停下来拍照时让出门口。",
    true,
  ),
  stop(
    "wharf",
    "大稻埕码头",
    "傍晚／赶得上日落时",
    "河岸",
    "天气好就到河边坐一会儿。冬季天黑早，晚班抵达直接删掉这一站。",
    "从迪化街向西往民生西路方向，按导航经水门进入河岸；遇施工改走开放入口。",
    true,
  ),
  stop(
    "ningxia",
    "宁夏夜市",
    "晚餐",
    "小吃",
    "选两三样分着吃，排队太长就换一摊。它在迪化街生活圈的东侧，适合散步后收尾。",
    "从码头或迪化街向东回宁夏路；吃完按台北车站／中山站方向返程。",
    true,
  ),
];
const arrival = (start: number) =>
  day(
    1,
    start,
    "香港 → 台北",
    "D1 香港 → 台北",
    "今天先入境、到市区放行李。晚餐留给宁夏夜市或住处附近。",
    [
      stop(
        "airport",
        "桃园机场 → A1 台北车站",
        "抵达后",
        "入境与换乘",
        "入境取箱后，从第一航厦 A12 或第二航厦 A13 搭往 A1 台北车站。紫色直达车停站较少，普通车也能到 A1。机捷单程 NT$160，可用悠游卡。",
        "跟随机场捷运指示进站，搭往台北方向至A1。机场捷运A1与台铁／高铁台北站不是同一处站厅，出站后按实际住宿地址选出口。",
      ),
      stop(
        "taipei",
        "台北车站／中山／民权西路周边安顿",
        "抵达后",
        "住宿参考区",
        "先到住处放行李，再出门吃饭。台北车站是换乘参考点。",
        "住台北车站附近可从 A1 步行。住民权西路附近，就跟着台北捷运指示接红线，往淡水方向坐到 R13 民权西路，按实际地址选出口。",
      ),
      stop(
        "ningxia",
        "宁夏夜市随便逛逛",
        "晚餐可选",
        "抵达日散步",
        "宁夏路适合抵达后短逛。迪化街和霞海城隍庙留给老城那天。",
        "从台北车站／中山站周边放好行李再步行或搭车到宁夏路，按实际住宿位置决定来回走法。",
        true,
      ),
    ],
    [
      transfer("桃园机场 → A1 机场捷运", "airport", "a1"),
      transfer("A1 → 台北车站周边步行", "a1", "taipei", "walking"),
      transfer("A1 → 民权西路站", "a1", "minquan"),
      nav("台北车站 → 中山站周边", "taipei", "zhongshan", "walking"),
      nav("台北车站 → 宁夏夜市", "taipei", "ningxia", "walking"),
      nav("宁夏夜市 → 中山站", "ningxia", "zhongshan", "walking"),
      nav("民权西路 → 双城街夜市（可选）", "minquan", "shuangcheng", "walking"),
    ],
    "台北 · 第1晚",
    [
      section(
        "先订哪些，哪些可以到了再说",
        [
          "先核对航厦和航空公司的报到截止时间，再按换城日订高铁。郭元益手作课按订单报到，景点的公共导航以车站和街区为起点。",
          "日期均为2026年。主方案12/10—12/17，备选12/11—12/18；切换日期后，总统府会移到工作日上午，台南夜市也随星期更换。一般景点只分上午、午后和傍晚。",
          "选了顺路可选的支线，就给它留时间。每天把核心体验走完，剩下的看天气和脚力；当天路线按顺序串起地点。机捷、跨城铁路和渡轮的换乘单独列出。",
        ],
        [
          link("台湾高铁官方订票", sources.hsrBooking),
          link("台铁时刻与订票", sources.tra),
        ],
        true,
      ),
      section(
        "落地先把悠游卡准备好",
        [
          "一人一张悠游卡，落地可先把余额补到约 NT$1,000。机捷、捷运、公车、可刷卡的台铁班次和旗鼓渡轮按次扣款，高铁另买。想少留余额，也可以先充 NT$500，再按需要加值。",
        ],
        [link("桃园机场捷运路线与车种", sources.airportRail)],
        true,
      ),
    ],
    culture(
      "从吃饭开始认识台北",
      "宁夏夜市先选两三样分着吃，排队长就换一摊。抵达日把行李安顿好、吃一顿晚饭，已经足够。",
      "台北旅游网 · 宁夏夜市",
      "https://www.travel.taipei/en/attraction/details/1689/",
    ),
  );

const oldCity = (id: number, start: number) =>
  day(
    id,
    start,
    "台北 · 万华／大稻埕",
    `D${id} 台北 · 早市、龙山寺与老城`,
    "上午留给早市、龙山寺和总统府。总统府有入场窗口，先守住这一项；午后大稻埕与中正纪念堂二选一，或回住处休息。",
    [
      stop(
        "market",
        "东三水早市",
        "上午",
        "市井早餐",
        "早点到能看见较完整的出摊。吃润饼、面线或买一份熟食，两个人分着尝。",
        "从台北车站搭板南线到龙山寺站，再按三水街方向步行入市场。东三水与旁边的新富市场是不同场所，摊位营业各自为准。",
      ),
      stop(
        "longshan",
        "艋舺龙山寺",
        "上午",
        "信仰与建筑",
        "沿参拜动线看屋脊、雕刻和庙埕，留意正在礼拜的人。",
        "从三水街走向广州街，至龙山寺正面入口；离开后前往总统府三号门。",
      ),
      stop(
        "office",
        "总统府三号门",
        "工作日上午",
        "有开放窗口",
        "一般开放日09:00—12:00，11:30最后入府；少于15人个人参观通常无需预约，带有照片的身份证件。临时活动会调整开放。",
        "从龙山寺搭捷运到西门站再步行，或依体力步行过去。认宝庆路与博爱路口的三号门，现场安检入内。",
      ),
      stop(
        "ximen",
        "西门町／西门红楼周边",
        "午餐与休息",
        "顺路短逛",
        "参观后往西门方向吃午餐、喝杯东西。红楼展馆按当天开放，街区可短走。",
        "从三号门沿宝庆路向西走，过中华路路口到西门红楼周边；过街走人行道和斑马线。",
        true,
      ),
      ...dadi(),
      stop(
        "cks",
        "中正纪念堂",
        "午后替换项",
        "建筑与广场",
        "若更想看纪念性建筑，就用这里替换大稻埕下午。",
        "从西门搭捷运或公交至中正纪念堂站，逛完就近回程，不再横穿市区追另一组景点。",
        true,
      ),
    ],
    [
      nav("台北车站 → 东三水市场", "taipei", "market"),
      nav("东三水 → 龙山寺", "market", "longshan", "walking"),
      nav("龙山寺 → 总统府三号门", "longshan", "office"),
      link("总统府开放与证件要求", sources.president),
      nav("三号门 → 西门红楼周边", "office", "ximen", "walking"),
      nav("西门 → 迪化街南段", "ximen", "dihua"),
      nav("迪化街 → 霞海城隍庙", "dihua", "xiahai", "walking"),
      nav("霞海城隍庙 → 大稻埕码头", "xiahai", "wharf", "walking"),
      nav("码头 → 宁夏夜市", "wharf", "ningxia", "walking"),
      nav("西门 → 中正纪念堂（替换）", "ximen", "cks"),
    ],
    `台北 · 第${id}晚`,
    [
      section(
        "午后留一组就好",
        [
          "大稻埕若已在第一晚走过，今天可以只逛南北货店、补一份豆花，或改去中正纪念堂。想让朋友带着吃饭，就把下午交给朋友。饶河夜市另留在信义区那天作为晚餐替换项。",
        ],
        undefined,
        true,
      ),
    ],
    culture(
      "庙口与早市",
      "这里的重点是早餐、买菜、参拜和街屋之间的日常联系。入庙放低音量，不从正在参拜的人前面穿过；市场拍摊主先征求同意。",
      "总统府 · 参观须知",
      sources.president,
    ),
  );

const museumDay = (id: number, start: number) =>
  day(
    id,
    start,
    "台北 · 士林／中山",
    `D${id} 故宫、凤梨酥手作 → 中山与赤峰街`,
    "上午看故宫，午后去士林做凤梨酥。傍晚到中山吃饭，逛赤峰街或诚品南西，有喜欢的明信片就写一张寄出去。",
    [
      stop(
        "museum",
        "国立故宫博物院",
        "上午",
        "核心看展",
        "第一展览馆常规周二至周日 09:00—17:00，16:30 停售及兑换。留好史博馆当年票根，到人工窗口买 NT$280 的八折票。大件背包先寄存，按当期展览挑重点。",
        "红线到士林站，从 1 号出口到中正路转红 30 等往故宫的公交，认至善路二段 221 号北部院区。",
      ),
      stop(
        "shilin",
        "士林午餐与休息",
        "午间",
        "换乘街区",
        "看完故宫先回士林站一带吃午饭，为公车和课前报到留余量。",
        "从故宫原路搭车回士林站，再沿文林路往郭元益。",
        true,
      ),
      stop(
        "diy",
        "郭元益凤梨酥 DIY · 士林馆",
        "午后 · 按预约时段",
        "需要预约",
        "文林路 546 号 4 楼。按课程确认信息准备凭证，建议提前 15 分钟到场。",
        "从士林站周边沿文林路到 546 号，认郭元益糕饼博物馆士林馆，再按指示上楼。",
      ),
      stop(
        "chifeng",
        "中山／赤峰街 · 晚餐与文创",
        "傍晚至晚上",
        "街边晚餐与小店",
        "从赤峰街巷子逛到诚品生活南西，挑文创、写明信片。早点到还有小店开着，吃完想多坐一会儿，就在商圈找甜品店或酒吧。",
        "从士林搭红线到中山站，接赤峰街。手上东西多，可在民权西路放好再回来。",
      ),
    ],
    [
      transfer("中山站 → 故宫北部院区", "zhongshan", "museum"),
      transfer("故宫 → 士林站午餐", "museum", "shilin"),
      nav("士林站 → 郭元益士林馆", "shilin", "diy", "walking"),
      transfer("郭元益 → 中山站", "diy", "zhongshan"),
      nav("中山站 → 赤峰街", "zhongshan", "chifeng", "walking"),
      nav("赤峰街 → 诚品生活南西", "chifeng", "eslite", "walking"),
      link("故宫展览与参观", sources.palace),
      link("故宫票价与史博馆票根八折", sources.palaceFare),
      link(
        "故宫展厅、摄影与寄存规定",
        "https://www.npm.gov.tw/Articles.aspx?sno=02007005",
      ),
      link(
        "故宫公交接驳",
        "https://www.npm.gov.tw/Articles.aspx?l=1&sno=03009216",
      ),
      link("郭元益 DIY 课程与预约", sources.diy),
    ],
    `台北 · 第${id}晚`,
    [
      section(
        "在中山写张明信片",
        [
          "寄香港的航空明信片邮资为 NT$6。周日可提前备邮票，贴好后按邮筒的国际邮件标示投递；需要买邮票或核对地址，也可以留到下一个营业日去邮局。",
        ],
        [link("中华邮政 · 国际明信片邮资", sources.postcard)],
        true,
      ),
    ],
    culture(
      "做一份带走的点心",
      "上午看器物，午后自己动手做点心。到了中山，晚饭和小店都在步行范围内，可以慢慢逛。",
      "郭元益 · 凤梨酥手作介绍",
      sources.diy,
    ),
  );

const skyline = (id: number, start: number) =>
  day(
    id,
    start,
    "台北 · 信义／松山",
    `D${id} 台北 · 国父园区、101与惠安公园`,
    "今天集中在信义区。先走国父纪念馆园区，能见度好再上 101 标准观景台，傍晚可在惠安公园附近短走。",
    [
      stop(
        "memorial",
        "国父纪念馆园区与建筑外观",
        "上午",
        "园区散步",
        "馆体整修中，先按开放的园区与建筑外观安排；能否入馆看最新公告。",
        "从台北车站／中山周边转板南线至国父纪念馆站，按开放入口进入园区，遇围挡沿外围步行。",
      ),
      stop(
        "tower",
        "台北101登顶 · 观景台",
        "午后／预约时段",
        "高处看城市",
        "标准全票 NT$600，按当天能见度决定是否登楼，临时入口以办公大楼一楼公告和现场指引为准。",
        "从纪念馆园区往信义商圈步行，或搭车到台北101／世贸站，按观景台售票与电梯指示报到。",
      ),
      stop(
        "huiAn",
        "惠安公园附近看 101",
        "傍晚可选",
        "街边视角",
        "在吴兴街一侧找视角，想歇脚就只停在公园近入口处。",
        "从 101 步行或搭车至吴兴街 320 巷附近。",
        true,
      ),
      stop(
        "raohe",
        "饶河夜市",
        "晚餐替换项",
        "夜市",
        "想逛夜市可以去饶河吃胡椒饼、面线或热甜品，也可以就地在信义区吃。",
        "从信义区搭车至松山站，按慈祐宫方向走到夜市入口；吃完可搭松山新店线回中山站。",
        true,
      ),
    ],
    [
      nav("台北车站 → 国父纪念馆园区", "taipei", "memorial"),
      nav("国父纪念馆 → 101", "memorial", "tower", "walking"),
      nav("101 → 惠安公园", "tower", "huiAn", "walking"),
      nav("惠安公园 → 饶河夜市（可选）", "huiAn", "raohe"),
      nav("饶河 → 中山站", "raohe", "zhongshan"),
      link("纪念馆开放状态", sources.memorial),
      link("惠安公园入口", sources.huiAn),
      link("101观景台票种", "https://www.taipei-101.com.tw/"),
    ],
    `台北 · 第${id}晚`,
    [],
    culture(
      "天气决定看多远",
      "高处看远景，街边看楼群和日常。云层低时就在吴兴街走一小段。",
      "台北市政府 · 惠安公园",
      sources.huiAn,
    ),
  );

const festivalSection = () =>
  section(
    "盐埕天后宫 · 五朝建醮",
    [
      "这次台南想留一点时间给真实发生的民俗活动。地点在台南市南区盐埕路291巷15号，别与高雄盐埕区混淆。今晚精神够就去，或留到明天傍晚，约留1—1.5小时看醮坛、牌楼与公开科仪。",
      "这是一场十二年一科的庆成祈安建醮。公开科仪表列 12/14 起鼓，五朝清醮延续至 12/18。到庙口可先看牌楼、灯篙与醮坛，开放旁观的科仪和时段以庙方当天公告为准。",
      "旁观时站在工作人员指引的区域，给参拜、道士团与供桌留出空间。清醮期间的供品与饮食习俗遵循现场要求，拍摄先询问，不默认每个时段都有可观看的节目。",
    ],
    [
      link("庙宇地点 · 台南旅游网", sources.temple),
      link("科仪日期表转载 · 出发前向庙方复核", sources.festival),
    ],
  );
const nightSection = (start: number, id: number) => {
  const wed = new Date(Date.UTC(2026, 11, start + id - 1)).getUTCDay() === 3;
  return section(
    wed ? "今晚周三：改去武圣夜市" : "今晚去大东／大东东夜市",
    [
      wed
        ? "这组日期的台南第二晚是12/16周三。大东与相邻的大东东常规营业为周一、二、五，今晚休市，改去周三营业的武圣夜市。"
        : "大东与相邻的大东东在周一、二、五营业。主方案12/14周一和12/15周二都适用；第二晚只选一片摊区慢慢吃，不必两边全部走完。",
      "晚餐从一份主食、一道炸物和一份甜品开始。建醮与夜市同晚都想去，就缩短白天可选古迹；走累了可在中西区吃晚饭收尾。临时停业、雨天与活动调整看当天公告。",
    ],
    [
      nav(
        wed ? "中西区 → 武圣夜市" : "中西区 → 大东夜市",
        "oldtown",
        wed ? "wusheng" : "dadong",
      ),
      ...(wed
        ? []
        : [nav("大东 → 相邻大东东步行", "dadong", "dadongdong", "walking")]),
      link("台南市夜市营业日资料", sources.night),
    ],
  );
};
const tainanDay = (start: number) =>
  day(
    6,
    start,
    "台南 · 安平／中西区",
    "D6 台南 · 安平、旧城与建醮",
    "上午在安平看树屋、古堡，午饭留给牛肉汤。午后回中西区选一两处慢走，晚上按当天营业日去夜市。",
    [
      ...(start === 10
        ? [
            stop(
              "danDan",
              "丹丹汉堡成功店",
              "早餐可选",
              "南部早餐",
              "可以买汉堡配面线羹，临时公休看门店公告。",
              "从中西区走或搭车到北区成功路 380 号，吃完再搭车去安平。",
              true,
            ),
          ]
        : []),
      stop(
        "tree",
        "安平树屋",
        "上午",
        "历史与自然",
        "安平树屋常规 08:30—17:30，成人 NT$70，入口在德记洋行旁。树屋、古堡和老街相邻，上午只走这一片。",
        "从中西区搭公交或计程车到安平树屋，按入口购票；从台南站出发也使用下方分段导航。",
      ),
      stop(
        "fort",
        "安平古堡",
        "上午",
        "历史街区",
        "古堡成人 NT$70，与树屋分别买票。2026 年古迹漫游券公告销售至 8/31，这趟按现场单买两处 NT$140／人。",
        "从树屋沿古堡街方向步行到古堡入口，路口按人行道走。",
      ),
      stop(
        "anping",
        "安平老街 · 延平街与剑狮",
        "午餐前后",
        "巷弄与午餐",
        "沿延平街看门楣上的剑狮。巷子里有住家，轻声走过。",
        "从古堡走到延平街，逛完去安平路喝牛肉汤。",
      ),
      stop(
        "wenZhang",
        "文章牛肉汤 · 安平总店",
        "午餐",
        "安平午餐首选",
        "走完老街去安平路喝一碗牛肉汤。队伍长就看古堡旁的阿财是否营业；两家都要等，就在老街就近吃。",
        "从延平街步行往安平路，地图选安平总店。",
      ),
      stop(
        "acai",
        "阿财牛肉汤 · 古堡老店",
        "午餐备选",
        "就近吃饭",
        "离古堡近，可在文章人多时替换。备选日期是周三，公开资料对当天营业标示不一致，先看门店公告或致电 06-2261252 确认。",
        "从安平古堡走回古堡街 5 号。",
        true,
      ),
      stop(
        "oldtown",
        "赤崁楼",
        "午后可选",
        "旧城古迹",
        "喜欢历史建筑就选这里。修复、围挡与可入内范围看现场；不要求与孔庙、美术馆全走完。",
        "从安平搭车回赤崁楼周边。",
        true,
      ),
      stop(
        "confucius",
        "台南孔子庙与府中街",
        "午后可选",
        "庭院与街道",
        "留一段时间给庭院和府中街的老店。",
        "从赤崁楼方向步行或搭车往南门路孔庙；出庙后接府中街，不必专程绕神农街。",
        true,
      ),
      stop(
        "art",
        "台南国家美术馆筹备处（原南美馆2馆）",
        "午后可选",
        "展览／建筑",
        "2026台南艺术双年展官方使用这一名称，地址忠义路二段1号。进馆看当期票券与开放信息，只看建筑外观也可以。",
        "从孔庙／府中街走往忠义路二段1号；认原2馆白色建筑，不走到南门路的原1馆。",
        true,
      ),
      stop(
        "temple",
        "盐埕天后宫建醮（两晚选一）",
        "傍晚二选一",
        "民俗",
        "若昨晚还没去，今天留1—1.5小时；去过就按兴致休息或直接夜市吃饭。",
        "从中西区搭车去南区盐埕路291巷，散场后按当天夜市地址另搭一段车。",
        true,
      ),
      stop(
        start === 10 ? "dadong" : "wusheng",
        start === 10 ? "大东／大东东夜市" : "武圣夜市（周三替换）",
        "晚餐",
        "按星期选夜市",
        start === 10
          ? "今天12/15周二，大东与大东东正常营业日。两片夜市相邻，挑一片吃就好。"
          : "今天12/16周三，大东休市，自动改去武圣夜市。临时天气停业看当天公告。",
        "从庙会或中西区搭公交／计程车到夜市外围下车，再步行入内；吃完回中西区休息。",
        true,
      ),
    ],
    [
      ...(start === 10
        ? [nav("中西区 → 丹丹汉堡成功店", "oldtown", "danDan")]
        : []),
      transfer("中西区 → 安平树屋", "oldtown", "tree"),
      nav("安平树屋 → 安平古堡", "tree", "fort", "walking"),
      nav("古堡 → 延平街老街", "fort", "anping", "walking"),
      nav("安平老街 → 文章牛肉汤", "anping", "wenZhang", "walking"),
      nav("安平古堡 → 阿财牛肉汤（备选）", "fort", "acai", "walking"),
      transfer("文章牛肉汤 → 赤崁楼", "wenZhang", "oldtown"),
      nav("安平老街 → 赤崁楼", "anping", "oldtown"),
      link(
        "文章牛肉汤 · 台南旅游网",
        "https://twtainan.net/zh-tw/shop/consume/6505/",
      ),
      link(
        "阿财牛肉汤 · 台南旅游网",
        "https://www.twtainan.net/zh-tw/shop/consume/6481/",
      ),
      nav("赤崁楼 → 孔庙", "oldtown", "confucius", "walking"),
      nav("孔庙 → 府中街", "confucius", "fuzhong", "walking"),
      nav("府中街 → 原南美馆2馆", "fuzhong", "art", "walking"),
      nav("赤崁楼 → 神农街街口（路过可选）", "oldtown", "shennong", "walking"),
      transfer("中西区 → 盐埕天后宫", "oldtown", "temple"),
      nav(
        start === 10 ? "盐埕天后宫 → 大东夜市" : "盐埕天后宫 → 武圣夜市",
        "temple",
        start === 10 ? "dadong" : "wusheng",
      ),
      nav("夜市 → 中西区", start === 10 ? "dadong" : "wusheng", "oldtown"),
    ],
    "台南 · 第2晚",
    [
      section(
        "旧城下午，留一段坐下的时间",
        [
          "安平午餐后回市区，赤崁楼、孔庙与美术馆按兴趣挑一两处。神农街只在白天路过海安路街口时看看，不再专程安排夜游。",
          "国华街三段与永乐市场偏早午市，想吃碗粿、润饼或牛肉汤，留给明天出发前的早餐；上午若更想吃旧城小吃，也可用它替换安平整组。",
        ],
        [
          nav(
            "中西区 → 国华街三段／永乐市场（上午替换）",
            "oldtown",
            "guohua",
            "walking",
          ),
          link("双年展场馆名称、地址与票务", sources.art),
        ],
      ),
      festivalSection(),
      nightSection(start, 6),
    ],
    culture(
      "在巷口看见的剑狮",
      "安平的剑狮是住家门面上的辟邪装饰。它们散在日常街巷里，看见一两处就足够，不需要把住家门口围成拍照点。",
      "台南旅游网",
      "https://www.twtainan.net/zh-tw/",
    ),
  );

const portStops = () => [
  stop(
    "pier2",
    "驳二与哈玛星",
    "午后",
    "港区慢走",
    "仓库、旧轨道和咖啡馆挑几处走，不追完整个展区。想去旗津，就把这段缩短。",
    "从市区搭橘线到盐埕埔／哈玛星，再按所选入口步行进港区。",
  ),
  stop(
    "beach",
    "旗津渡轮与海岸",
    "午后至傍晚",
    "港边主线",
    "走鼓山与旗津之间的旗鼓航线，每人各刷一张电子票证。先看停航公告，晚餐前为候船、返航和步行留时间。风大时沿近处海岸走一小段就好。",
    "从哈玛星走到鼓山轮渡站，搭船到旗津轮渡站，再走向海岸；回程原路搭船，给餐厅订位留余量。",
  ),
  stop(
    "fudopia",
    "永心浮岛 · 户外港景座位",
    "傍晚／预约时段",
    "港边晚餐候选",
    "想坐外面，订位时向店家确认户外港景席；风雨大就问能否改室内。若下午去了旗津，尽量在用餐约一小时前回到鼓山码头。",
    "旗津回鼓山后，步行到轻轨 C14 哈玛星，搭到 C12 驳二大义，或沿港区步道去大港仓七库。认蓬莱路 6 之 6 号；遇大港桥管制按开放通路绕行。",
    true,
  ),
  stop(
    "sizihwan",
    "西子湾（替换旗津）",
    "傍晚替换项",
    "留在本岛",
    "风浪大或不想等船，就留本岛看海，再去永心浮岛；今天不同时追两个夕阳点。",
    "从哈玛星去开放观景点，之后搭车或按步行导航回大港仓，按晚餐预约时间返程。",
    true,
  ),
];
const portLegs = () => [
  nav("美丽岛 → 驳二", "formosa", "pier2"),
  nav("驳二 → 哈玛星", "pier2", "hamasen", "walking"),
  nav("哈玛星 → 鼓山轮渡站", "hamasen", "gushan", "walking"),
  transfer("鼓山 → 旗津码头查渡轮", "gushan", "cijin"),
  nav("旗津码头 → 海岸步行", "cijin", "beach", "walking"),
  nav("旗津海岸 → 码头返程", "beach", "cijin", "walking"),
  transfer("旗津 → 鼓山返程渡轮", "cijin", "gushan"),
  nav("鼓山码头 → 永心浮岛", "gushan", "fudopia"),
  nav("驳二 → 永心浮岛（不渡海）", "pier2", "fudopia", "walking"),
  nav("哈玛星 → 西子湾（替换旗津）", "hamasen", "sizihwan", "walking"),
  nav("西子湾 → 永心浮岛", "sizihwan", "fudopia"),
  nav("永心浮岛 → 美丽岛周边", "fudopia", "formosa"),
  link("永心浮岛官方菜单与订位入口", "https://linktr.ee/yonshinfudopia"),
];
const lotus = () => [
  stop(
    "dragon",
    "莲池潭龙虎塔",
    "上午",
    "民俗与水岸",
    "整修后已重新开放。按龙口入、虎口出的现场动线走；塔内以17:30前结束参观为参考，临时开放仍看现场。",
    "到新左营／高铁左营站先找寄物柜，满位则问有人服务。轻装搭公交或计程车到龙虎塔；台铁旧左营站与新左营不是同一站，不按步行十分钟误算。",
  ),
  stop(
    "spring",
    "春秋阁与潭边",
    "上午顺路",
    "湖畔散步",
    "沿潭边走一段看亭阁。想坐下来，就删掉继续环湖，不追完整一圈。",
    "从龙虎塔沿莲潭路与开放湖岸步道往春秋阁，之后搭车回新左营取箱。",
    true,
  ),
];
const kaohsiungDay = (start: number) =>
  day(
    7,
    start,
    "台南 → 高雄",
    "D7 台南 → 高雄 · 驳二与旗津",
    "在台南吃完早餐，搭台铁到高雄站，再去盐埕／驳二一带放行李。午后走驳二和哈玛星，天色与船班合适就去旗津，晚点回港边吃饭。",
    [
      stop(
        "guohua",
        "国华街三段／永乐市场早餐",
        "上午可选",
        "早午市",
        "挑两三家开着的摊店，吃完回中西区拿行李。",
        "从赤崁楼周边走到国华街三段，早餐后去台南站。",
        true,
      ),
      stop(
        "kaohsiung",
        "台铁台南站 → 高雄站",
        "上午",
        "台铁南下",
        "区间车、区间快车可刷悠游卡。一般自强号也有开放电子票证的班次；EMU3000 新自强、普悠玛和太鲁阁要另外购票，辨不清就选区间快。",
        "从中西区前往台南站，坐到台铁高雄站。转捷运红线到美丽岛，再转橘线。",
      ),
      stop(
        "yancheng",
        "盐埕埔／驳二周边放行李",
        "抵达后",
        "港区起点",
        "在盐埕或驳二附近先放好行李，再轻装逛港区。寄物位置按当天住宿与柜位选。",
        "橘线到 O2 盐埕埔，再步行去驳二。靠近轻轨的目的地可接 C12 驳二大义。",
      ),
      ...portStops(),
    ],
    [
      nav("中西区 → 国华街早餐", "oldtown", "guohua", "walking"),
      nav("中西区 → 台铁台南站", "oldtown", "tainan"),
      transfer("台南站 → 台铁高雄站", "tainan", "kaohsiung"),
      transfer("高雄站 → 盐埕埔站", "kaohsiung", "yancheng"),
      nav("盐埕埔 → 驳二", "yancheng", "pier2", "walking"),
      ...portLegs(),
      link("台铁电子票证适用车种", sources.traCard),
      link("渡轮航线与停航公告", sources.ferry),
    ],
    "高雄 · 第1晚",
    [
      section(
        "从驳二慢慢走到渡轮码头",
        [
          "驳二走到大港桥附近，刚好赶上官方公告的 15:00 旋转时段就停一会儿。想上旗津，就别为等转桥耽误渡轮。雨大时在驳二室内展馆或大港仓找地方坐。",
        ],
        [
          nav("驳二 → 大港桥", "pier2", "harborBridge", "walking"),
          link("旗鼓渡轮票价、班次及刷卡规则", sources.flagFerry),
          link(
            "大港桥旋转与开放",
            "https://khh.travel/zh-tw/attractions/detail/1147/",
          ),
        ],
        true,
      ),
    ],
    culture(
      "港边下午",
      "从驳二的仓库一路走到哈玛星，沿途能看到旧铁道、港口和今天还在载客的渡轮。旗津回来后还有时间在码头边坐一会儿。",
      "高雄旅游网 · 驳二艺术特区",
      "https://khh.travel/zh-tw/attractions/detail/24/",
    ),
  );

const seaA1 = section(
  "Plan B · A1 南回看海往返（仅晚班机候选）",
  [
    "住宿不变的重一点改法：D8若已确认是晚班机，可考虑高雄站经枋寮往太麻里，出站短看海再原路回高雄取箱。精华车窗区间在枋山—多良—金仑—太麻里一带，列车也会频繁进隧道，多良不是一般旅客可下车的营业车站。",
    "这项暂不列入当天默认路线。往返纯车程要按实际快慢车预留约4—6小时，另加等车、出站步行、取行李和赴机场时间，整段出游至少按大半天考虑。确认去回两班都有座位，并保留航司要求的机场报到余量与列车延误余地后再启用。",
    "太麻里站到海边仍要步行；知本站位于内陆，不能当作一下车就看海的替代站。任一条件不合适，今天留在高雄早餐、采买和返程，或在D7港边多坐一会儿。",
  ],
  [
    nav("高雄站 → 太麻里站（先查当天班次）", "kaohsiung", "taimali"),
    nav("太麻里站 → 高雄站返程", "taimali", "kaohsiung"),
    nav("高雄站 → 小港机场", "kaohsiung", "khh"),
    link("台铁时刻与余票", sources.tra),
  ],
  true,
);
const departure = (start: number, west = false) =>
  day(
    8,
    start,
    "高雄 → 香港",
    "D8 高雄 → 香港",
    west
      ? "时间够就在盐埕吃早午餐，或早上去一趟龙虎塔。退房取箱后搭捷运去小港；先按航班留出进机场的时间。"
      : "早餐、退房、取行李，再去小港机场。按实际航班倒推，上午航班直接赴机场；看海往返只留给晚班机。",
    [
      stop(
        west ? "yancheng" : "formosa",
        west ? "盐埕早午餐与退房" : "早餐与退房",
        "返程前",
        "市区参考点",
        "住处附近吃早餐、买最后一点东西。离开前点齐护照、行李和伴手礼。",
        "盐埕从 O2 进站最方便，其他街区选最近的捷运站或叫车。",
      ),
      ...(west
        ? [
            stop(
              "dragon",
              "莲池潭龙虎塔",
              "上午可选",
              "潭边散步",
              "航班够晚、来回时间宽裕再去。塔内按现场开放情况参观，传统走法是龙口入、虎口出。",
              "从盐埕轻装搭车到莲池潭，沿潭边短走，再回港区取箱去机场。",
              true,
            ),
          ]
        : []),
      stop(
        "khh",
        "高雄国际机场 · 小港",
        "按航班倒推",
        "返程",
        "搭捷运红线往小港方向，在高雄国际机场站下车，跟随国际航厦标识。报到截止与到机场时间按航空公司要求。",
        "住驳二可从盐埕埔 O2 搭橘线，经美丽岛转红线往小港。靠近港边 C12 驳二大义，也可坐轻轨往 C11 方向到 C3 前镇之星，步行转 R6 凯旋，再搭红线到 R4 高雄国际机场。大件行李多或早班机可直接搭计程车。",
      ),
    ],
    [
      ...(west
        ? [
            nav("盐埕埔 → 莲池潭龙虎塔（可选）", "yancheng", "dragon"),
            nav("龙虎塔 → 盐埕埔（取箱）", "dragon", "yancheng"),
            transfer(
              "盐埕埔 → 高雄国际机场（美丽岛转红线）",
              "yancheng",
              "khh",
            ),
            link("龙虎塔开放与交通", sources.lotus),
          ]
        : []),
      transfer("美丽岛站 → 高雄国际机场", "formosa", "khh"),
      transfer("驳二大义站 → 高雄国际机场", "pierDayi", "khh"),
      transfer("左营站 → 高雄国际机场（住宿备选）", "zuoying", "khh"),
      link(
        "前镇之星 C3 与凯旋 R6 换乘",
        "https://www.krtc.com.tw/Service/faq_more?id=dadec737e1d14ac6931194ab8a2d755d",
      ),
    ],
    "返程 · 不再住宿",
    [seaA1],
    culture(
      "最后一天留一点余量",
      "航班确定之后再决定早餐和采买。住处到车站的步行、取箱、候车和机场安检都要计入返程，港边的风景不必靠最后一趟车补齐。",
      "高雄国际机场",
      "https://www.kia.gov.tw/",
    ),
  );

const yilan = section(
  "Plan B · A2 头城／外澳轻旅行（替换午后）",
  [
    "想补一段东岸海景，要从台北的某一天另腾完整半天，从台北站搭往头城或外澳的台铁，选一站落脚。区间车时长随直达、待避与换乘变化，出发前查去回车次。D5 正午南下，上午只保留市区早餐或轻量采购。",
    "南下出草岭隧道后，海岸大致在行进方向左侧，可看龟山岛方向；北上反过来。海景会受列车、隧道、天气和座位遮挡影响。头城老街偏人文，外澳偏沙滩，半天只选其一。",
    "台北和宜兰天气可能不同，先分别看沿线预报。东北季风强、沿岸下雨就留台北走大稻埕，不到海边硬撑；已买指定班次车票时，退改仍按台铁规则处理。",
  ],
  [
    nav("台北站 → 头城站", "taipei", "toucheng"),
    nav("台北站 → 外澳站（另一选择）", "taipei", "waiao"),
    nav("外澳站 → 沙滩步行", "waiao", "waiaoBeach", "walking"),
    nav("外澳站 → 台北站返程", "waiao", "taipei"),
    link("台铁当天班次", sources.tra),
    link("气象署冬季气候", sources.weather),
  ],
  true,
);

function eastPlans(start: number): TaiwanDay[] {
  const officeOnMonday = start === 11;
  const d1 = arrival(start);
  d1.stops[1].detail =
    "台北连住三晚，订房后把车站或中山参考点换成实际地址，先放行李再散步。";
  d1.stay = "台北 · 第1晚（车站／中山周边待选）";
  const d2 = officeOnMonday ? skyline(2, start) : oldCity(2, start);
  // Spread the Taipei core across days: exhibition and workshop keep a whole day.
  if (!officeOnMonday) {
    const skylineStops = skyline(2, start).stops;
    d2.name = "D2 台北 · 总统府与信义区";
    d2.stops = [...d2.stops.slice(0, 4), ...skylineStops.slice(0, 3)];
    d2.note =
      "上午总统府，午后101与国父园区；市场、龙山寺和惠安公园按体力取舍。今天取消大稻埕下午，把跨区后的时间留给信义区。";
    d2.stops[0].priority = "optional";
    d2.stops[1].priority = "optional";
    d2.stops.at(-1)!.priority = "optional";
    d2.legs = [
      ...d2.legs.slice(0, 5),
      transfer("西门 → 国父纪念馆", "ximen", "memorial"),
      ...skyline(2, start).legs.slice(1, 3),
    ];
    d2.sections = [
      section(
        "半环岛的台北取舍",
        [
          "今天把总统府与信义区放在同一天。东三水早市、龙山寺能早起就去；午后有体力再去惠安公园。大稻埕、淡水、北投与小潘采购在这条候补路线中让出。主方案完整保留它们。",
        ],
        undefined,
        true,
      ),
    ];
    d2.culture = skyline(2, start).culture;
  } else {
    d2.sections = [
      section(
        "周六的旧城可选项",
        [
          "今天总统府没有一般工作日参观，先走信义区。若愿意早起，可用东三水早餐与龙山寺替换上午园区，再午后去101；总统府移到D4周一上午。国父园区与惠安公园按精力取舍。",
        ],
        [
          nav("台北站 → 东三水市场", "taipei", "market"),
          nav("东三水 → 龙山寺", "market", "longshan", "walking"),
          nav("龙山寺 → 国父园区", "longshan", "memorial"),
        ],
        true,
      ),
    ];
  }
  const d3 = museumDay(3, start);
  d3.sections.push(
    section(
      "明天沿海出发",
      [
        "今晚整理好行李。半环岛从明天开始几乎每天换住宿，轻装比多带一只箱子更有用；故宫和手作课都保留完整半天，晚上在中山和赤峰街吃饭、散步。北投与板桥采购留给西线主方案。",
      ],
      undefined,
      true,
    ),
  );
  const d4 = day(
    4,
    start,
    "台北 → 花莲",
    "D4 台北 → 花莲 · 北回线看海",
    officeOnMonday
      ? "今天周一，先参观总统府再搭午后火车南下。下午能留多少海边时间取决于实际到站，晚到就只逛市区。"
      : "上午或午后搭台铁南下，不为凑景点赶早车。抵达后先放行李，七星潭与市区只选一个。",
    [
      ...(officeOnMonday
        ? [
            oldCity(4, start).stops[2],
            stop(
              "ximen",
              "西门红楼周边午餐",
              "参观后可选",
              "顺路短逛",
              "周一红楼展馆可能休馆，午餐和街区短逛仍可按店家营业安排。",
              "从总统府三号门沿宝庆路走向西门，午餐后回实际寄物处拿箱，再到台北站。",
              true,
            ),
          ]
        : []),
      stop(
        "hualien",
        "台北站 → 花莲站",
        "上午／午后",
        "北回线",
        "南下选行进方向左侧靠窗。清水断崖一带有海景窗口，也有大量隧道，不能理解为一路贴海或必见完整断崖。",
        "台北站按车次上车，到花莲后先寄箱或入住。车票开售、行车状态与天气出发前再查。",
      ),
      stop(
        "qixingtan",
        "七星潭或花莲市区",
        "午后可选",
        "海边替换",
        "天气好、到站尚早就去七星潭看海；风大、晚到则在市区吃饭。这里是观海点，勿靠近浪线。",
        "花莲站到七星潭另搭公交或计程车，住宿在市区则先放箱；看完回市区，不临时再加太鲁阁。",
        true,
      ),
    ],
    [
      ...(officeOnMonday
        ? [
            nav("台北站 → 总统府三号门", "taipei", "office"),
            link("总统府参观规则", sources.president),
            nav("三号门 → 西门周边", "office", "ximen", "walking"),
            nav("西门 → 台北站取车", "ximen", "taipei"),
          ]
        : []),
      transfer("台北站 → 花莲站", "taipei", "hualien"),
      transfer("花莲站 → 七星潭", "hualien", "qixingtan"),
      nav("花莲站 → 市区（天气替换）", "hualien", "hualienCity"),
    ],
    "花莲 · 第1晚（车站／市区待选）",
    [],
    culture(
      "把火车当作风景的一部分",
      "车窗里能看到山靠近海的地形。隧道间隙不长，坐下看就好；北回线与太鲁阁园区的开放是不同事情，这条路线不安排峡谷步道。",
      "台铁 · 时刻与行车资讯",
      sources.tra,
    ),
  );
  const d5 = day(
    5,
    start,
    "花莲 → 台东",
    "D5 花莲 → 台东 · 花东纵谷",
    "这段以纵谷、田地与山景为主，海景留给明天南回。抵达台东后只选铁花商圈或海滨公园，留时间吃饭。",
    [
      stop(
        "taitung",
        "花莲站 → 台东站",
        "上午／午后",
        "纵谷铁路",
        "南下沿花东线看纵谷，左右两边都有山与田野。这里不是东海岸公路，不按整段看海选座。",
        "从花莲站上预订班次，台东站下车后再转往市区；车站不在铁花商圈旁边。",
      ),
      stop(
        "tiehua",
        "铁花商圈／铁道艺术村",
        "午后至傍晚",
        "市区散步",
        "原铁花音乐聚落已结束原有营运，今天按铁道艺术村和周边街区散步；演出与市集看当日公告。",
        "台东站搭公交或计程车进市区，认铁道艺术村周边；先放行李再散步。",
        true,
      ),
      stop(
        "taitungCoast",
        "台东海滨公园",
        "傍晚替换项",
        "海风",
        "与铁花商圈二选一，天气好就看海，风雨大则吃晚饭休息。",
        "从市区按步行或短程搭车导航到海滨公园，沿开放步道散步，不靠近浪区。",
        true,
      ),
    ],
    [
      transfer("花莲站 → 台东站", "hualien", "taitung"),
      transfer("台东站 → 铁花商圈", "taitung", "tiehua"),
      nav("铁花商圈 → 海滨公园（替换）", "tiehua", "taitungCoast", "walking"),
    ],
    "台东 · 第1晚（市区待选）",
    [],
    culture(
      "纵谷也有自己的节奏",
      "从花莲到台东，铁路多数时间在山与田之间。今天让沿途风景占掉一部分行程，到站后不再补一串海岸景点。",
      "台东观光旅游网",
      "https://tour.taitung.gov.tw/zh-tw/",
    ),
  );
  const d6 = day(
    6,
    start,
    "台东 → 台南",
    "D6 台东 → 枋寮 → 台南",
    "默认上午搭台铁南回线常规班次，车窗看海后转车去台南。抵达先安顿，建醮与夜市按到站时间留一项或两项。",
    [
      stop(
        "fangliao",
        "台东站 → 枋寮 · 南回线",
        "上午",
        "海景铁路",
        "行进方向左侧看太平洋。经太麻里、金仑、多良与枋山一带有沿海窗口，隧道很多，列车停站依班次。",
        "从台东市区返回台东站，上已订好的台铁常规班次往枋寮；不要把蓝皮解忧号当成早班车。",
      ),
      stop(
        "tainan",
        "枋寮 → 台南站／中西区",
        "午后至傍晚",
        "换乘与住宿",
        "常规列车到枋寮后北上台南，是否直达与换乘按实际班次。先把箱子放下，再决定晚间活动。",
        "在枋寮按订票方案转车往台南，到站再去中西区；给转乘留余量，避开最后一班能接上的组合。",
      ),
      stop(
        "temple",
        "盐埕天后宫五朝建醮",
        "傍晚可选",
        "民俗",
        "两种日期均遇上五朝清醮期间。到台南早、还有精神就去；晚到直接吃饭。",
        "从中西区搭车到南区盐埕路291巷，最后一段步行入巷，按现场公开区域旁观。",
        true,
      ),
      stop(
        start === 10 ? "dadong" : "wusheng",
        start === 10 ? "大东／大东东夜市" : "武圣夜市（周三替换）",
        "晚餐可选",
        "日期已联动",
        start === 10
          ? "今天12/15周二，大东营业；搭常规早班车抵达才有较多弹性。"
          : "今天12/16周三，大东休市，改武圣。",
        "从住处或庙会现场按当晚夜市导航搭车，吃完回中西区。",
        true,
      ),
    ],
    [
      transfer("台东站 → 枋寮站", "taitung", "fangliao"),
      transfer("枋寮站 → 台南站", "fangliao", "tainan"),
      nav("台南站 → 中西区参考点", "tainan", "oldtown"),
      transfer("中西区 → 盐埕天后宫", "oldtown", "temple"),
      nav(
        start === 10 ? "盐埕天后宫 → 大东夜市" : "盐埕天后宫 → 武圣夜市",
        "temple",
        start === 10 ? "dadong" : "wusheng",
      ),
    ],
    "台南 · 第1晚（中西区待选）",
    [
      section(
        "蓝皮解忧号 · 另订的替换体验",
        [
          "想坐复古开窗列车，可以另查蓝皮解忧号台东至枋寮单程产品。它是预约制观光行程，台东往枋寮通常安排在午后，具体发车与营运日以营运商当期订单为准；若选蓝皮，这一天就按午后出发重排。",
          "改坐蓝皮后，枋寮抵达和台南入住都会推迟，今天就把建醮与夜市从保证项目中拿掉。若最想看台南科仪，选台铁常规班次上午出发更合适。开窗、停靠与导览安排按营运规则，不写成全程贴海。",
        ],
        [link("蓝皮解忧号 · 营运商产品与预约", sources.blue)],
        true,
      ),
      festivalSection(),
      nightSection(start, 6),
    ],
    culture(
      "南回线不是一整面海",
      "太平洋、隧道、聚落和山坡交替出现，左侧座位适合南下看海，花东纵谷那段则以山景为主。把行李放稳，留一段安静看窗外的时间。",
      "台铁 · 行车与订票",
      sources.tra,
    ),
  );
  const d7 = day(
    7,
    start,
    "台南 → 高雄",
    "D7 台南古迹 → 高雄港边",
    "半环岛只住台南一晚，今天上午在安平或中西区选一组；午后到高雄后，莲池潭与港区也选一组。两座城市都留一点遗憾，比一路赶场合适。",
    [
      stop(
        "tree",
        "安平树屋＋古堡，或中西区赤崁楼",
        "上午二选一",
        "古迹取舍",
        "安平组看树屋、古堡与老街午餐；旧城组则早餐后看赤崁楼、孔庙一带。只选一片，不跨区补全。",
        "住中西区想轻松就步行旧城；选安平则另搭车往返，之后回住处拿箱到台南站。",
      ),
      stop(
        "zuoying",
        "台南站 → 新左营／市区寄箱",
        "午后",
        "跨城",
        "想看塔就在新左营寄箱；想港边夕阳则先去实际住宿处放行李，直接进港区。",
        "台南站搭停靠新左营的台铁，再按住宿与所选景区决定寄物点；不要为了寄柜多来回一趟。",
      ),
      ...lotus().map((s) => ({
        ...s,
        period: "午后替换项",
        priority: "optional" as const,
      })),
      ...portStops().map((s) => ({ ...s, priority: "optional" as const })),
    ],
    [
      transfer("中西区 → 安平树屋（古迹方案一）", "oldtown", "tree"),
      nav("树屋 → 古堡", "tree", "fort", "walking"),
      nav("古堡 → 安平老街", "fort", "anping", "walking"),
      nav("中西区 → 孔庙（古迹方案二）", "oldtown", "confucius", "walking"),
      nav("中西区 → 台南站", "oldtown", "tainan"),
      transfer("台南站 → 新左营", "tainan", "zuoying"),
      nav("新左营 → 龙虎塔（高雄方案一）", "zuoying", "dragon"),
      nav("龙虎塔 → 春秋阁", "dragon", "spring", "walking"),
      transfer("新左营 → 美丽岛取放行李", "zuoying", "formosa"),
      ...portLegs(),
    ],
    "高雄 · 第1晚（交通节点待选）",
    [
      section(
        "今天明确舍弃的部分",
        [
          "安平与中西区的完整一日游、莲池潭与港边的完整半日游，都保留在西线主方案。半环岛把时间让给三段铁路，台南和高雄就按上面的二选一走，不再把所有古迹与夕阳点塞回一天。",
        ],
        undefined,
        true,
      ),
    ],
    culture(
      "最后一段留给喜欢的街区",
      "喜欢庙塔就去莲池潭，喜欢港边就去旗津与哈玛星。下车后选一片慢慢走，今天不再增加另一趟长距离交通。",
      "高雄旅游网 · 莲池潭",
      sources.lotus,
    ),
  );
  const days = [d1, d2, d3, d4, d5, d6, d7, departure(start)];
  // Recompute route summaries when a template's stops were changed.
  for (const d of days) {
    d.route = d.stops.map((s) => s.name).join(" → ");
  }
  return days;
}

const officeStop = () => ({
  ...oldCity(2, 10).stops.find((s) => s.mapQuery === place.office)!,
  approach:
    "从上一站搭车到西门站周边，再步行到宝庆路与博爱路口的三号门。带有照片的证件，留出安检余量。",
});
const bathStop = () =>
  stop(
    "bath",
    "北投南丰天玥泉 · 泡汤收尾",
    "傍晚至晚上 · 最后一站",
    "白磺泉",
    "大众汤男女分开，是裸汤。会馆通常营业至 22:00；持 Klook 券在柜台出示电子凭证，依现场顺序候位。部分票种含茶点，先核对兑换、适用日和最后收客时间。泡完直接回住处。",
    "从淡水站搭红线到北投站，转新北投支线。新北投站 1 号出口出站，过路口走到中山路 3 号，约 3 分钟。",
  );
const northLinks = () => [
  nav("淡水站 → 老街文化阿给", "tamsui", "agei", "walking"),
  nav("文化阿给 → 淡水渡船码头", "agei", "tamsuiPier", "walking"),
  transfer("淡水 → 八里码头查渡轮", "tamsuiPier", "baliPier"),
  nav("八里码头 → 渡船头老街", "baliPier", "bali", "walking"),
  nav("八里老街 → 码头返程", "bali", "baliPier", "walking"),
  transfer("八里 → 淡水返程渡轮", "baliPier", "tamsuiPier"),
  nav("淡水码头 → 淡水站", "tamsuiPier", "tamsui", "walking"),
  transfer("淡水站 → 新北投站（北投站换乘）", "tamsui", "beitou"),
  nav("新北投站 → 南丰天玥泉", "beitou", "bath", "walking"),
  transfer("南丰天玥泉 → 民权西路站（泡完返程）", "bath", "minquan"),
  link("淡水八里渡轮与末班公告", "https://www.shuf168.com.tw/"),
];
function cityAndNorth(id: number, start: number, office: boolean) {
  return day(
    id,
    start,
    "台北老城 → 淡水 → 北投",
    `D${id} 双连、迪化街 → 淡水 → 北投泡汤`,
    office
      ? "上午逛双连、霞海和总统府，在西门午餐后去淡水。八里看船班，最后到南丰天玥泉泡汤。"
      : "双连吃早餐，沿迪化街南段走到霞海城隍庙。午后去淡水吃阿给、逛河岸，船班合适再去八里。晚饭后到南丰天玥泉泡汤，泡完回住处。",
    [
      stop(
        "shuanglian",
        "双连露天早市 · 文昌宫旁",
        "上午",
        "早餐与菜市场",
        "民生西路45巷露天市集，官方列07:00—14:00。先吃早餐看买菜，公有双连市场的地址与这里不同。",
        "从双连站2号出口走进民生西路45巷，沿文昌宫旁市场慢走，再往霞海城隍庙方向。",
      ),
      stop(
        "xiahai",
        "霞海城隍庙与迪化街南段",
        "上午",
        "庙口短走",
        "看看庙口，开门的南北货铺顺路逛几家。上午在这一带走完就往淡水。",
        "从双连沿民生西路向西，再到迪化街一段61号；若当天还参观总统府，就短停后搭车去三号门。",
      ),
      ...(office
        ? [
            officeStop(),
            stop(
              "ximen",
              "西门午餐与红楼外观",
              "午间",
              "顺路吃饭",
              "总统府出来后在附近吃午饭，顺路看红楼外观。",
              "从三号门沿宝庆路走往西门，午餐后搭捷运接红线去淡水。",
            ),
          ]
        : []),
      stop(
        "agei",
        "淡水老街 · 文化阿给",
        "午后",
        "老街小吃",
        "到淡水先吃阿给和鱼丸汤，店家营业与售完情况按当天为准。",
        "到淡水站后沿中正路走到 138 号，认老街文化阿给。吃完再往渡船码头。",
      ),
      stop(
        "tamsuiPier",
        "淡水码头与河岸",
        "午后至傍晚",
        "河口散步",
        "沿河岸走走，早一点在老街或码头附近吃晚饭。想去八里，先看回程船班和泡汤候位余量。",
        "从阿给店步行去淡水渡船码头。准备去泡汤时，沿河岸步行回淡水站。",
      ),
      stop(
        "bali",
        "八里渡船头老街",
        "午后可选 · 按船班",
        "渡船与小吃",
        "搭船去对岸逛渡船头老街。来回含等船和散步，预留 1–1.5 小时。遇到排队、风浪停航或回程船太晚，就在淡水多走一段。",
        "在淡水渡船码头问清回程船班，同一个码头往返。回到淡水后步行至捷运站，接红线去北投。",
        true,
      ),
      bathStop(),
    ],
    [
      nav("台北车站 → 双连露天早市", "taipei", "shuanglian"),
      nav("双连早市 → 霞海城隍庙", "shuanglian", "xiahai", "walking"),
      ...(office
        ? [
            nav("霞海城隍庙 → 总统府三号门", "xiahai", "office"),
            nav("三号门 → 西门午餐", "office", "ximen", "walking"),
            transfer("西门 → 淡水站", "ximen", "tamsui"),
            link("总统府工作日上午开放", sources.president),
          ]
        : [transfer("霞海城隍庙 → 淡水站", "xiahai", "tamsui")]),
      ...northLinks(),
    ],
    `台北 · 第${id}晚`,
    [
      section(
        "淡水回程与天玥泉兑券",
        [
          "从淡水码头到会馆，含步行、候车和转乘先留 45–60 分钟，再给现场候位留些余量。晚饭在淡水吃，饭后搭车正好缓一缓。船班或排队拖长就略过八里。",
          "建议傍晚前离开淡水。大众汤现场候位，茶点兑换也可能有自己的截止时间。当天可打 02-2898-8661，问候位、最后收客和券种条件。",
          start === 10
            ? "12/12 是周六，又在会馆的旺季内。用平日券的人先问清当天能否补差价入场，别把泡汤排到快关门。"
            : "12/14 是周一，仍在会馆的旺季内。兑券条件按所持方案核对。",
          "住宿可自带牙刷、牙膏与惯用的洗漱用品；泡汤时带换洗衣物，浴巾和沐浴用品按会馆与票种确认。入池前先冲澡，分段短泡、记得补水。晚归先查新北投支线和红线末班。",
        ],
        [
          link("天玥泉现场候位与会馆公告", sources.bathNews),
          link("天玥泉大众汤开放时间", sources.bathPublic),
          link(
            "环境部 · 旅宿一次性用品说明",
            "https://sup.moenv.gov.tw/faq/17ad4b43-ebb3-45b3-8c0d-b2793b2cedef?item=SUPQA07&page=2",
          ),
          link("Klook 天玥泉公开票券页面", sources.bathVoucher),
          link(
            "新北投支线班距与末班",
            "https://www.metro.taipei/cp.aspx?n=ead981369a065968&s=1CC297E1D0B4C7B1",
          ),
          link(
            "台北市卫生局 · 泡汤须知",
            "https://health.gov.taipei/News_Content.aspx?n=BB5A41BA1E6CA260&s=BD3BBFD7FC8E7BE6&sms=72544237BBE4C5F6",
          ),
          link("淡水与八里渡船航线及末班", sources.baliFerry),
          link(
            "双连露天市集资料",
            "https://www.tcma.gov.taipei/News_Content.aspx?n=FAC14AD2DE4E01A4&s=64409AADB4FA491D&sms=32F7BA052C5CA548",
          ),
          link(
            "文化阿给新址报道",
            "https://money.udn.com/money/story/5648/9537731",
          ),
        ],
        true,
      ),
    ],
    culture(
      "在温泉收尾",
      "淡水留给老街和河风，北投留给一池白磺泉。从新北投站走几分钟就到会馆，泡完沿原路回站。",
      "北投南丰天玥泉会馆",
      sources.bathNews,
    ),
  );
}
function newSkyline(start: number) {
  const office = start === 10;
  return day(
    2,
    start,
    "台北 · 城南 → 信义",
    "D2 史博馆 → 101、虎林市场与巷口夜景",
    office
      ? "今天周五，把总统府入内移到上午，再看史博馆。午后去信义区，101先登楼，虎林市场留午后，竹村巷口留到傍晚或入夜。"
      : "今天周六，上午史博馆，午后信义区。总统府改到D4周一上午；今天把时间留给 101、虎林市场与惠安公园一带。",
    [
      ...(office ? [officeStop()] : []),
      stop(
        "history",
        "国立历史博物馆 · 南海路",
        "上午／午间",
        "城南看展",
        "南海路49号的史博馆，与士林的故宫是两个馆。周二至周日10:00—18:00，周一休馆，成人全票 NT$80。留好当年票根，去故宫时可以在人工窗口买八折票。若总统府排队久，史博只挑重点展览。离馆后先吃午餐，再去信义区。",
        "从总统府搭车到南海路49号；未排总统府时从台北车站搭车至小南门／中正纪念堂一带，再步行入馆。",
      ),
      stop(
        "cks",
        "中正纪念堂广场",
        "上午顺路可选",
        "建筑外观",
        "从史博往信义区出发前，可短走广场；今天若参观耗时，就把这站删掉，保留下午市场。",
        "从史博馆走向南海路、南昌路再到中正纪念堂；后续搭淡水信义线去信义区，不再把这站挤到故宫手作那天。",
        true,
      ),
      stop(
        "memorial",
        "国父纪念馆园区与外观",
        "午后顺路",
        "原有保留项目",
        "馆体整修，按开放园区和建筑外观安排，中山文化园区可散步。",
        "从城南搭车到纪念馆开放入口，短走后往101；若预约时段靠前，可先101再看园区。",
      ),
      stop(
        "tower",
        "台北101登顶 · 观景台",
        "午后／预约时段",
        "白天俯瞰城市",
        "看当天能见度，天清就买 NT$600 的标准观景票，上 88、89 楼；低云遮住远景，在国父园区或商圈散步也合适。",
        "从国父纪念馆园区走到 101 办公大楼 1 楼，按楼下观景台临时入口指引报到。把逛市场的时间留在午后。",
      ),
      stop(
        "hulin",
        "虎林街黄昏市场",
        "午后至傍晚",
        "市井与小吃",
        "这里选永春公有市场外围、虎林街一带的黄昏摊群。官方调查列下午15点后营业，想看买菜和熟食摊，就在午后过去。",
        "从101搭车或步行接永春站，再按虎林街、永春市场周边摊群逛；室内永春市场与外围街市营业各自为准。",
      ),
      stop(
        "huiAn",
        "惠安公园 · 吴兴街视角",
        "傍晚",
        "街边看 101",
        "从吴兴街一带看楼群和 101。想省力，停在公园近入口或街边就好，园内部分路段有坡和台阶。",
        "从虎林市场搭车到吴兴街 320 巷，认 65 号附近的公园入口；之后接松仁路 253 巷。",
        true,
      ),
      stop(
        "takemura",
        "竹村居酒屋旁 · 101夜景机位",
        "晚上",
        "巷口拍照收尾",
        "选晚上，灯笼与101同框更贴近这次想拍的氛围。松仁总店门牌是松仁路253巷1弄2号，拍照可以在 1 弄巷口的公共街面完成。",
        "从惠安公园或虎林市场搭车／步行到松仁路253巷，再进入1弄寻找公开街面的视角。巷道窄，拍完让开车道与店门，不站车流中。",
      ),
    ],
    [
      ...(office
        ? [
            nav("台北站 → 总统府三号门", "taipei", "office"),
            link("总统府开放须知", sources.president),
            nav("总统府 → 史博馆", "office", "history"),
          ]
        : [nav("台北车站 → 史博馆", "taipei", "history")]),
      nav("史博馆 → 中正纪念堂（可选）", "history", "cks", "walking"),
      transfer("史博馆 → 国父纪念馆", "history", "memorial"),
      nav("国父园区 → 101", "memorial", "tower", "walking"),
      nav("101 → 虎林街黄昏市场", "tower", "hulin"),
      nav("虎林市场 → 惠安公园", "hulin", "huiAn"),
      nav("惠安公园 → 竹村巷口", "huiAn", "takemura", "walking"),
      nav("虎林市场 → 竹村巷口（直接去）", "hulin", "takemura"),
      nav("竹村 → 临江街夜市（晚餐可选）", "takemura", "linjiang"),
      nav("竹村 → 台北车站返程", "takemura", "taipei"),
      link("史博馆开放时间", "https://www.nmh.gov.tw/cp.aspx?n=7145"),
      link(
        "虎林市场时段 · 台北市官方调查",
        "https://www-ws.gov.taipei/001/Upload/407/relfile/20232/9434655/efbcd1a3-9b27-4edf-b12f-d9f7ce5d139c.pdf",
      ),
      link("惠安公园入口", sources.huiAn),
      link(
        "台北101楼层与票价",
        "https://www.taipei-101.com.tw/en/observatory/ticket/information",
      ),
    ],
    "台北 · 第2晚",
    [
      section(
        "信义区的白天与傍晚",
        [
          "101 留白天，市场开摊后去虎林街，再从惠安公园接竹村巷口。走累了就从市场直接去竹村，拍完在信义区吃晚饭。",
        ],
        undefined,
        true,
      ),
    ],
    culture(
      "把夜景留给街道",
      "白天上101看城市的尺度，晚上回到巷口看楼群与日常街景。竹村白天也能拍，但这次以灯笼亮起后的街面为收尾，不用拍两遍。",
      "竹村松仁店地点",
      "https://www.facebook.com/434372476721130/",
    ),
  );
}
function newSouthbound(start: number) {
  return day(
    5,
    start,
    "台北 → 台南",
    "D5 台北 → 台南 · 建醮与旧城夜晚",
    "早上吃完早餐、取箱，从台北车站搭高铁。到了台南先在中西区安顿，傍晚去盐埕天后宫，回旧城吃饭。想小酌再接新美街。",
    [
      stop(
        "taipei",
        "台北车站 · 取箱与进站",
        "上午至正午",
        "高铁起点",
        "早餐后取好行李，往台北车站。需要现场取票就多留时间。",
        "进站后跟高铁标示走；从捷运或机捷转过来，另外留站内步行时间。",
      ),
      stop(
        "bakery",
        "板桥小潘蛋糕坊",
        "上午可选",
        "伴手礼",
        "早出门还有余量时，可以轻装去中正店买凤凰酥、凤梨酥或台式面包。先查当天营业，排队长就直接回台北。",
        "从台北站搭板南线到板桥，步行或搭车去中正路 135 巷。买完回台北车站取箱、进站。",
        true,
      ),
      stop(
        "hsrTainan",
        "高铁台南站 → 沙仑线 → 台南站",
        "正午出发",
        "跨城",
        "高铁从台北站出发，到台南后转沙仑线进市区。大件行李多，也可以从高铁站直接搭计程车。",
        "沿高铁台南站二楼连通道到沙仑车站，搭台铁区间车往台南站，下车后往中西区安顿。",
      ),
      stop(
        "temple",
        "盐埕天后宫 · 五朝建醮",
        "傍晚",
        "民俗",
        start === 10
          ? "今天是公开科仪表上的起鼓日。放好行李后赴庙口看醮坛与灯篙，能观看哪些科仪按庙方公告。晚到就留到 D6。"
          : "五朝清醮已起鼓。在中西区安顿后再去，公开科仪以庙方当日公告为准。",
        "从中西区搭车到台南市南区盐埕路 291 巷 15 号，看完回中西区吃饭。",
      ),
      stop(
        "tcrc",
        "新美街 · Bar TCRC",
        "晚餐后可选",
        "旧城小酌",
        "在中西区吃完晚饭，想再坐一会儿就去新美街。TCRC 可先查线上订位，满了就在新美街、神农街找开着的老屋酒吧。",
        "从赤崁楼附近步行到新美街 117 号。",
        true,
      ),
    ],
    [
      nav("台北车站 → 板桥站（采购可选）", "taipei", "banqiao"),
      nav("板桥站 → 小潘中正店", "banqiao", "bakery", "walking"),
      nav("小潘 → 台北车站（取箱、搭高铁）", "bakery", "taipei"),
      transfer("高铁台北 → 高铁台南", "taipei", "hsrTainan"),
      transfer("高铁台南 → 沙仑站步行", "hsrTainan", "shalun", "walking"),
      transfer("沙仑 → 台铁台南站", "shalun", "tainan"),
      nav("台南站 → 中西区参考点", "tainan", "oldtown"),
      transfer("中西区 → 盐埕天后宫", "oldtown", "temple"),
      nav("盐埕天后宫 → 中西区晚餐", "temple", "oldtown"),
      nav("赤崁楼周边 → Bar TCRC", "oldtown", "tcrc", "walking"),
      link("Bar TCRC · 店家订位", sources.tcrc),
    ],
    "台南 · 第1晚（中西区）",
    [
      section(
        "高铁怎么订，到了台南怎么接",
        [
          start === 10
            ? "12/14 可查 0637 次，台北站 12:21 出发、高铁台南站 14:06 抵达。要留早一点的备选，可查同日正午前后停靠台南的车次。"
            : "12/15 建议选台北站正午前后出发、明确停靠高铁台南的班次，以当天查询结果为准。",
          "台湾高铁标准车厢对号座原价 NT$1,350。两人都符合短期入境旅客资格时，可查 KKday 同区间的同行优惠；限量，买到兑换码后还要到高铁周游券网站划位。也可以比较官网早鸟及境外旅客 8.5 折单程。",
          "需要兑换纸票时，带齐票种要求的有效旅行证件和入境证明，预留取票时间。到高铁台南后，换乘沙仑线进市区通常预留约 45—60 分钟，包含候车和站内步行。",
        ],
        [
          link("台湾高铁官方购票", sources.hsrBooking),
          link("高铁日期、车次与票价查询", sources.hsrTimetable),
          link("高铁早鸟票价与适用车次", sources.hsrEarlyBird),
          link("境外旅客 85 折单程及兑换划位", sources.hsrPass),
          link("KKday 两人同行优惠与资格", sources.hsrPairOffer),
          link("高铁台南站 · 沙仑线与接驳", sources.hsrTainanTransfer),
          link("台铁沙仑线时刻", sources.tra),
        ],
      ),
      festivalSection(),
    ],
    culture(
      "进城以后去庙口",
      "盐埕天后宫在台南南区，逛完回中西区吃饭。两晚都有机会看建醮，先按当天的科仪和到站时间选。",
      "台南旅游网 · 盐埕天后宫",
      sources.temple,
    ),
  );
}

function addEastAcai(days: TaiwanDay[], start: number) {
  // Avoid the conflicting Wednesday listings instead of assuming the shop is open.
  const id = start === 10 ? 6 : 7;
  const d = days[id - 1];
  const lunch = id === 7;
  const meal = stop(
    "acai",
    "阿财牛肉汤 · 古堡老店",
    lunch ? "午餐" : "晚餐优先",
    "指定要吃",
    "古堡街5号这家列为本次要吃的一顿，先来碗牛肉汤，再按胃口加饭或一道热炒。资料多列中午至晚间营业，周三休息信息不一致，路线先安排在周二或周四；出发前看店家公告或致电06-2261252确认。",
    lunch
      ? "从安平树屋、古堡走到古堡街5号，吃完再接延平街老街与白糖粿。看见队伍就给午餐多留一点时间，下午古迹可以少选一处。"
      : "台南到站后先放好行李，再搭车到安平古堡街5号。晚餐后回中西区，建醮与夜市按余力选择。",
  );
  if (lunch) {
    d.stops[0].name = "安平树屋、古堡与老街";
    d.stops[0].detail =
      "今天选安平组，走树屋、古堡与老街，午餐留给阿财。中西区其他古迹让出，饭后取箱去高雄。";
    d.stops[0].approach =
      "从中西区搭车到安平树屋，再步行去古堡与古堡街午餐；之后回实际住宿处取箱，到台南站南下。";
    d.note =
      "上午只走安平，午餐阿财牛肉汤。饭后回中西区取箱南下，午后高雄的莲池潭与港边择一，不再把两城古迹全走完。";
    d.stops.splice(1, 0, meal);
  } else {
    const i = d.stops.findIndex((s) => s.mapQuery === place.temple);
    d.stops.splice(i < 0 ? d.stops.length : i, 0, meal);
  }
  d.legs.push(
    ...(lunch
      ? [
          nav("安平古堡 → 阿财午餐", "fort", "acai", "walking"),
          nav("阿财 → 安平老街白糖粿", "acai", "anping", "walking"),
        ]
      : [
          nav("中西区 → 阿财牛肉汤晚餐", "oldtown", "acai"),
          nav("阿财 → 中西区返程", "acai", "oldtown"),
        ]),
    link(
      "阿财门店地址与营业参考",
      "https://www.twtainan.net/zh-tw/shop/consume/6481/",
    ),
    link(
      "阿财店家公告",
      "https://www.facebook.com/TaiNanAnPingACaiNiuRouTang/",
    ),
  );
  d.sections.unshift(
    section(
      "阿财这一顿，按日期保留",
      [
        lunch
          ? "这天按安平午餐安排阿财古堡老店，树屋、古堡走完就近吃饭。白糖粿留作饭后小点，两人分着吃。"
          : "这组日期把阿财提前到抵达台南的晚餐，避开周三营业不确定。当天优先及时南下，入住后去安平吃饭，再按时间决定是否逛夜市。",
        "台南旅游网的时段表与旧介绍文字不完全一致，本文按午餐／晚餐窗口规划，不套用旧文的24小时说法。门店、公休与临时调整向店家确认；确认后若营业改变，只调整这一餐，不更换成另一家牛肉汤。",
      ],
      [
        link(
          "阿财店家公告与联系",
          "https://www.facebook.com/TaiNanAnPingACaiNiuRouTang/",
        ),
      ],
      true,
    ),
  );
}
function buildPlan(start: 10 | 11, journey: "west" | "east"): TaiwanPlan {
  const east = journey === "east";
  const days = east
    ? eastPlans(start)
    : [
        arrival(start),
        newSkyline(start),
        start === 10 ? cityAndNorth(3, start, false) : museumDay(3, start),
        start === 10 ? museumDay(4, start) : cityAndNorth(4, start, true),
        newSouthbound(start),
        tainanDay(start),
        kaohsiungDay(start),
        departure(start, true),
      ];
  if (east) addEastAcai(days, start);
  const westRoutes = [
    "桃园机场 → 台北车站安顿 → 宁夏夜市随便逛逛",
    "史博馆 → 国父园区、101 → 虎林市场 → 惠安公园、竹村巷口",
    "双连早市 → 霞海 → 淡水（八里可选） → 南丰天玥泉泡汤",
    "故宫 → 郭元益凤梨酥 DIY → 中山／赤峰街晚餐与文创",
    "台北车站搭高铁 → 台南安顿 → 盐埕天后宫、旧城晚餐",
    "安平树屋、古堡、老街 → 文章牛肉汤 → 旧城与夜市",
    "台南 → 高雄站、盐埕 → 驳二／旗津 → 港边晚餐",
    "盐埕早午餐／龙虎塔可选 → 取箱 → 小港机场",
  ];
  const eastRoutes = [
    westRoutes[0],
    "台北核心浓缩；惠安公园看体力，101看天气",
    "故宫 → 郭元益手作 → 中山、赤峰街",
    "台北 → 花莲；七星潭与市区择一",
    "花莲 → 花东纵谷 → 台东市区",
    "台东 → 南回线 → 枋寮 → 台南；晚间按到站时间选择",
    "台南古迹择一 → 高雄；莲池潭与港边择一",
    "早餐、退房 → 小港机场；晚班机看海另查条件",
  ];
  days.forEach((d, index) => {
    const westIndex =
      start === 11 && (index === 2 || index === 3) ? 5 - index : index;
    d.route = east ? eastRoutes[index] : westRoutes[westIndex];
    if (!east && start === 10 && index === 1) d.route = "总统府 → " + d.route;
  });
  const detours = new Set([
    place.cks,
    place.bali,
    place.bakery,
    place.danDan,
    place.acai,
    place.art,
    place.temple,
    place.sizihwan,
    place.dragon,
    place.hualienCity,
    place.taitungCoast,
  ]);
  for (const d of days) {
    const points = d.stops
      .filter((s) => s.priority === "core" || !detours.has(s.mapQuery))
      .map((s) => s.mapQuery);
    if (d.id === 1) points.splice(1, 0, place.a1);
    if (!east && d.id === 5)
      points.splice(
        points.indexOf(place.hsrTainan) + 1,
        0,
        place.shalun,
        place.tainan,
      );
    if (!east && d.id === 7) {
      points.splice(points.indexOf(place.kaohsiung), 0, place.tainan);
      const coast = points.indexOf(place.beach);
      points.splice(coast + 1, 0, place.cijin, place.gushan);
      points.splice(coast, 0, place.gushan, place.cijin);
    }
    if (east && d.id === 4)
      points.splice(points.indexOf(place.hualien), 0, place.taipei);
    if (east && d.id === 5) points.unshift(place.hualien);
    d.previewUrl = googleDayRoute(points, d.id === 8 ? "transit" : undefined);
  }
  if (!east) {
    days[0].sections.push(yilan);
  }
  return {
    id: east ? `east-${start}` : start === 10 ? "comfort" : "later",
    journey,
    departure: String(start) as "10" | "11",
    label: `12/${start}出发`,
    range: `2026 · 12/${start}—12/${start + 7}`,
    days,
    nights: east
      ? "台北3晚 · 花莲1晚 · 台东1晚 · 台南1晚 · 高雄1晚"
      : "台北4晚 · 台南2晚 · 高雄1晚",
    summary: east
      ? "顺时针半环岛候补：北回、纵谷、南回三段铁路，减少城市停留，北投与板桥采购让出。"
      : "西线慢游，从台北的市场与巷口夜景，到台南建醮和高雄港边。",
    budget: { flight: 1800, hotel: east ? 11500 : 10000, food: 4000 },
  };
}
export const taiwanPlans: TaiwanPlan[] = [
  buildPlan(10, "west"),
  buildPlan(11, "west"),
  buildPlan(10, "east"),
  buildPlan(11, "east"),
];
export const taiwanDays = taiwanPlans[0].days;
export const taiwanRailNotes = {
  title: "东海岸看海铁道候补方案",
  paragraphs: [
    "主方案先走西线。想补海景有两种力度：保持住宿的A1／A2短途替换，或改成台北3晚、花莲1晚、台东1晚、台南1晚、高雄1晚的顺时针半环岛。后者每天搬箱次数更多，适合把坐火车本身当作旅行的人。",
    "选座按列车实际行进方向：台北→宜兰→花莲→台东→枋寮南下，沿海段优先左侧靠窗；反向北上优先右侧。花莲→台东走纵谷，多数时间看田地与山；隧道、车厢布局和遮挡都会影响海景，座号不直接等于看海侧。",
    "12月东北季风下，宜兰与北回线常有阴雨。南回线部分区间在屏东侧较干，台东海岸仍可能有风雨，不能用背风面概括整条线；当天能否见蓝海，看沿途预报与能见度。",
    "轻量 A2 需要在台北另腾半天，头城与外澳选一处，D5 中午换城按原计划走。A1 只留给晚班机，确认往返班次和机场余量后再选。半环岛用三晚走台北，故宫与手作各留半天，淡水、北投和板桥采购留到下一次。",
  ],
  links: [
    link("台铁时刻、车票与行车状态", sources.tra),
    link("气象署 · 冬季气候", sources.weather),
    link("蓝皮解忧号 · 当期产品", sources.blue),
  ],
};
