import { googleDayRoute, googlePlace } from "../lib/taiwan-maps";
import type { TaiwanDay, TaiwanPlan, TaiwanStop } from "./taiwan-trip";

type ActualDay = Omit<
  TaiwanDay,
  "date" | "pace" | "previewUrl" | "route" | "legs" | "culture"
> & {
  route?: string;
  legs: (TaiwanDay["legs"][number] & { at: string })[];
  culture?: TaiwanDay["culture"];
};
type ActualPlan = Omit<TaiwanPlan, "journey" | "budget" | "days"> & {
  days: (Omit<ActualDay, "route"> &
    Pick<TaiwanDay, "date" | "pace" | "previewUrl" | "route">)[];
  journey: "actual";
  budget?: never;
};

const p = {
  t2: "桃園國際機場第二航廈",
  a1: "桃園機場捷運 A1台北車站",
  taipei: "高鐵台北站",
  santos: "三德大飯店 台北市大同區承德路三段49號",
  ningxia: "寧夏夜市 台北",
  douhua: "豆花莊 台北市大同區寧夏路49號",
  office: "總統府三號門 寶慶路 博愛路 台北",
  cks: "國立中正紀念堂 台北",
  dtf: "鼎泰豐 101店 台北市信義路五段7號",
  xinyi: "捷運信義安和站 台北",
  takemura: "竹村居酒屋 台北信義區松仁路253巷1弄2號",
  gold: "金豬食堂 台北市南京東路一段29號",
  zhongshan: "心中山線形公園 台北",
  xiahai: "台北霞海城隍廟 迪化街",
  du: "度小月擔仔麵 台北迪化店 迪化街一段112號",
  tamsui: "捷運淡水站 新北",
  agei: "老街文化阿給 新北市淡水區中正路138號",
  white: "淡水小白宮 新北",
  consulate: "前清英國領事官邸 淡水紅毛城 新北",
  bath: "北投南豐天玥泉溫泉會館 台北",
  shilin: "士林慈諴宮 台北",
  palace: "國立故宮博物院 北部院區 台北",
  diy: "郭元益糕餅博物館 士林館 台北",
  ximen: "西門町 台北",
  fried: "師園鹽酥雞 西門店 台北市成都路32號",
  noodles: "薦豪牛肉麵 台北市洛陽街69號",
  hsrTainan: "高鐵台南站",
  tainan: "臺鐵臺南車站",
  dd: "道達旅店 D.D HOTEL 台南市中西區",
  tree: "安平樹屋 台南",
  fort: "安平古堡 台南",
  beef: "文章牛肉湯 安平路590號 台南",
  hayashi: "林百貨 台南市忠義路",
  chimei: "奇美博物館 台南",
  yuguang: "漁光島 台南",
  fish: "魚金台灣鮮魚湯 台南市海安路一段113號",
  gushanTrain: "臺鐵鼓山車站 高雄",
  c18: "輕軌鼓山站 C18 高雄",
  c12: "輕軌駁二大義站 C12 高雄",
  citySuites: "城市商旅高雄真愛館 高雄市鹽埕區大義街1號",
  pier2: "駁二藝術特區 大義倉庫群 高雄",
  sea: "旗津海水浴場 高雄",
  lighthouse: "高雄燈塔 旗后燈塔 高雄",
  fudopia: "永心浮島 高雄",
  formosa: "捷運美麗島站 高雄",
  liuhe: "六合觀光夜市 高雄",
  lao: "老江紅茶牛奶 南台總店 高雄市南台路51號",
  khh: "高雄國際機場 國際航廈",
  shrimp: "周氏蝦捲 高雄國際機場",
};

const source = (label: string, url: string) => ({ label, url });
const reference = (at: string, label: string, url: string) => ({
  at,
  label,
  url,
});
const poi = (label: string, mapQuery: string) =>
  source(label, googlePlace({ mapQuery }).url);
const connection = (
  label: string,
  origin: string,
  destination: string,
  travelmode = "transit",
  at = origin,
) => ({
  at,
  label,
  url: `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", origin, destination, travelmode })}`,
  transfer: true,
});

function stop(
  mapQuery: string,
  name: string,
  period: string,
  kind: string,
  detail: string,
  approach: string,
  food?: TaiwanStop["food"],
): TaiwanStop {
  return {
    name,
    mapQuery,
    kind,
    detail,
    period,
    approach,
    priority: "core",
    food,
  };
}

function meal(
  mapQuery: string,
  name: string,
  period: string,
  detail: string,
  approach: string,
) {
  return stop(mapQuery, name, period, "餐饮", detail, approach, {
    standalone: true,
  });
}

const note = (title: string, body: string, linkLabel: string, url: string) => ({
  title,
  body,
  source: { title: linkLabel, url },
});

const stays = {
  taipei: "台北 · 三德大饭店",
  tainan: "台南 · 道达旅店",
  kaohsiung: "高雄 · 城市商旅高雄真爱馆",
};

const actualDays: ActualDay[] = [
  {
    id: 1,
    base: "香港 → 台北",
    name: "抵达台北，宁夏夜市",
    note: "香港航空 HX262 落地桃园机场第二航厦。领电话卡、买交通卡后坐机捷进城，放下行李再去宁夏路。",
    stay: stays.taipei,
    stops: [
      stop(
        p.t2,
        "桃园机场第二航厦",
        "抵达",
        "电话卡与机捷",
        "预订的台湾大哥大电话卡在提取行李、出关后领取。这次在公共入境大厅左侧靠边的门市取卡。",
        "在 T2 搭桃园机捷普通车到 A1 台北车站，蓝色普通车与紫色直达车共用同一条线路。",
      ),
      stop(
        p.a1,
        "A1 台北车站",
        "抵达后",
        "换乘",
        "机场的景点套票当时没买到，在机捷入口买实体交通卡就进城。",
        "A1 到三德大饭店可接捷运红线至民权西路，再步行。",
      ),
      stop(
        p.santos,
        "三德大饭店",
        "傍晚",
        "住宿",
        "在民权西路站附近，进出方便。客房设施偏旧，介意房况可以提前看看同样靠捷运的新一点的酒店。",
        "民权西路站 1 号出口沿承德路三段走到 49 号。",
      ),
      stop(
        p.ningxia,
        "宁夏夜市",
        "晚上",
        "夜市",
        "放下行李后打车到宁夏路，在夜市一带散步。",
        "豆花庄在宁夏路 49 号，和夜市一起走。",
        {
          label: "豆花庄 · 台式甜豆花",
          notes: ["在宁夏路吃一碗甜豆花再回去。"],
          links: [poi("豆花庄", p.douhua)],
        },
      ),
    ],
    route: "桃园机场 T2 → A1 台北车站 → 三德大饭店 → 宁夏夜市、豆花庄",
    legs: [
      connection("桃园机场 T2 → A1 台北车站", p.t2, p.a1),
      connection("A1 台北车站 → 三德大饭店", p.a1, p.santos),
      reference(
        p.t2,
        "台湾大哥大 · 机场取卡位置",
        "https://telecom.taiwanmobile.com/emyfone/action/prepayTraveler.do?language=zh_CN&method=reserveIndex",
      ),
    ],
    sections: [],
  },
  {
    id: 2,
    base: "台北 · 城南、信义和中山",
    name: "总统府、仪队与 101 夜景",
    note: "在饭店附近吃了蛋饼。上午去总统府和中正纪念堂，午饭在 101 商场，下午又折返补看一楼常设展。下次可以看完展再去信义区。",
    stay: stays.taipei,
    stops: [
      stop(
        p.office,
        "总统府",
        "上午",
        "参观",
        "平日通常 09:00–12:00 开放，11:30 前报到。个人现场排队，从三号门入场并接受安检。这次参观带了护照原件，入台证电子版也有在现场出示。持类似证件赴台时可先核对要求，另备一份纸本。",
        "入口在宝庆路与博爱路交口，留出排队和安检时间。",
      ),
      stop(
        p.cks,
        "中正纪念堂 · 仪队",
        "上午",
        "户外展示",
        "仪队巡查及训练展示在主堂正面阶梯下方。平常 09:00–17:00 整点各一场，约十五分钟，遇临时调整看现场。",
        "从广场走向主堂正面，在民主大道一侧看展示。",
      ),
      meal(
        p.dtf,
        "鼎泰丰 101 店",
        "午后",
        "在 101 商场 B1 吃小笼包和牛肉面，观景台留给下次。",
        "到台北 101 后按商场 B1 的指示走。",
      ),
      stop(
        p.cks,
        "中正纪念堂 · 一楼常设展",
        "午后",
        "展览",
        "午饭后回来补看史料、服饰和文物。上午第一次到这里的时候就留出展厅时间，会少一次折返。",
        "从主堂入口依展厅指示到一楼。",
      ),
      stop(
        p.xinyi,
        "信义安和一带",
        "傍晚",
        "街区散步",
        "这一段在附近走了走、找圣诞树，之后打车去松仁路。",
        "以信义安和捷运站作为街区定位。",
      ),
      stop(
        p.takemura,
        "竹村居酒屋巷口",
        "入夜",
        "拍 101 夜景",
        "巷口机位通常要等。排队时先设好焦距和曝光，轮到再确认对焦，拍完放大看一眼。巷子有车辆和行人。",
        "到松仁路 253 巷 1 弄口，在公共街面排队拍摄。",
      ),
      meal(
        p.gold,
        "金猪食堂",
        "晚餐",
        "在南京东路一段 29 号吃韩式烤肉。热门时段可先查候位。",
        "从信义区打车到中山商圈一带。",
      ),
      stop(
        p.zhongshan,
        "心中山线形公园",
        "晚餐后",
        "季节布置",
        "这次在中山站附近拍到宝可梦圣诞树，其他日期可以当作夜间散步。",
        "从金猪食堂步行到中山站周边找公园入口。",
      ),
    ],
    legs: [
      reference(
        p.office,
        "总统府 · 平日入场与证件须知",
        "https://www.president.gov.tw/Page/284/1477",
      ),
      reference(
        p.cks,
        "中正纪念堂 · 仪队与展厅资料",
        "https://file.moc.gov.tw/Download.ashx?n=W%2BS4reato%2Be0gOW%2FteWggl0g6Jed5paH5rS75YuV57Ch6KiKXzEwLTEy5pyI5Lu9X%2Bmbu%2BWtkOaqlC5wZGY%3D&u=LzAwMS9VcGxvYWQvNTMxL3JlbGZpbGUvMTQ0MjQvMjI0MTEyLzM2MzdlNDhjLWY1NTAtNGJiMS05OTk5LWIyZjEyYjY5NzA3Ny5wZGY%3D#page=6",
      ),
    ],
    sections: [],
    culture: note(
      "在纪念堂多留一会儿",
      "仪队结束后可以直接转进一楼。只在广场和四楼停留，很容易漏掉常设展。",
      "中正纪念堂",
      "https://www.cksmh.gov.tw/",
    ),
  },
  {
    id: 3,
    base: "大稻埕 → 淡水 → 北投",
    name: "迪化街庙会、淡水古迹与北投泡汤",
    note: "早上在霞海城隍庙碰上山边妈祖贊境。午后沿淡水老街往高处走了两座官邸，搭公交回淡水站，晚上在新北投泡汤。",
    stay: stays.taipei,
    stops: [
      stop(
        p.xiahai,
        "迪化街与霞海城隍庙",
        "上午",
        "大稻埕",
        "12 月 12 日遇到苗栗后龙山边妈祖的「大台北怀古感恩贊境之旅」。",
        "从迪化街一段南侧走到霞海城隍庙。",
      ),
      meal(
        p.du,
        "度小月担仔面 · 迪化店",
        "午餐",
        "在迪化街吃担仔面，饭后再搭捷运去淡水。",
        "沿迪化街一段走到 112 号。",
      ),
      meal(
        p.agei,
        "老街文化阿给",
        "午后",
        "从淡水站步行到店。吃过阿给，再往淡水中学方向走。",
        "沿中正路至 138 号。",
      ),
      stop(
        p.white,
        "小白宫",
        "午后",
        "淡水古迹",
        "前清淡水关税务司官邸，和红毛城园区的英国领事官邸是两处建筑。",
        "从老街往淡水中学方向上坡，按小白宫入口入园。",
      ),
      stop(
        p.consulate,
        "前清英国领事官邸",
        "午后",
        "红毛城园区",
        "红砖洋楼在红毛城园区里，安排在小白宫之后。从古迹区乘公交回淡水捷运站时刷了实体交通卡。",
        "从小白宫沿古迹区步行到红毛城园区。",
      ),
      stop(
        p.bath,
        "北投南丰天玥泉",
        "晚上",
        "泡汤",
        "淡水之后把晚上留给泡汤，天玥泉走完就回饭店。温泉票种、候位和最后收客时间先向会馆核对。",
        "淡水搭红线往市区到北投，转新北投支线，出站步行到会馆。",
      ),
    ],
    legs: [
      connection("迪化街 → 淡水站", p.du, p.tamsui),
      connection("红毛城园区 → 淡水站（公交）", p.consulate, p.tamsui),
      connection(
        "淡水站 → 天玥泉（北投站转乘）",
        p.tamsui,
        p.bath,
        "transit",
        p.bath,
      ),
      reference(
        p.consulate,
        "新北交通局 · 交通乘车码",
        "https://www.traffic.ntpc.gov.tw/home.jsp?act=be4f48068b2b0031&dataserno=50696489fbd7510c56f6cd81b3503b72&id=54fa46e9e522dde4",
      ),
      reference(
        p.bath,
        "南丰天玥泉 · 泡汤须知",
        "https://www.nf-hotels.com.tw/latest-news/%E5%A4%A9%E7%8E%A5%E6%B3%89%E6%9C%80%E6%96%B0%E6%B6%88%E6%81%AF/",
      ),
      reference(
        p.white,
        "小白宫",
        "https://newtaipei.travel/zh-tw/Attractions/Detail/110071",
      ),
      reference(
        p.consulate,
        "前清英国领事官邸",
        "https://www.tshs.ntpc.gov.tw/xmdoc/cont?sid=0G256572147454082193&xsmsid=0G245655848901208901",
      ),
    ],
    sections: [],
    culture: note(
      "偶遇山边妈祖",
      "当天的队伍从大龙峒保安宫出发，经过霞海城隍庙，再从大稻埕渡河前往八里、淡水。本次在霞海城隍庙遇见队伍，自己的淡水行程走的是古迹区。",
      "山边妈祖宫 · 当日活动",
      "https://shanbianma.tw/news/detail/94",
    ),
  },
  {
    id: 4,
    base: "台北 · 士林与西门",
    name: "故宫、凤梨酥手作与西门町",
    note: "士林附近吃过早餐，再叫车上故宫。午后到郭元益做凤梨酥，晚餐和逛街都放在西门町。",
    stay: stays.taipei,
    stops: [
      stop(
        p.shilin,
        "士林慈諴宫一带",
        "早餐",
        "庙口街区",
        "早上许多夜市摊还没开，最后在庙口附近吃了猪肝汤面。",
        "从士林站步行到慈諴宫，早餐可先找早市摊或传统早餐店。",
      ),
      stop(
        p.palace,
        "国立故宫博物院 · 北院",
        "上午",
        "展览",
        "看了肉形石、毛公鼎及其他展品。翠玉白菜当时在嘉义南院，想看特定展品就先查当期展讯。",
        "这次由文林路叫车到至善路的北部院区。",
      ),
      stop(
        p.diy,
        "郭元益糕饼博物馆 · 士林馆",
        "午后",
        "凤梨酥 DIY",
        "从故宫下山接手作课，给交通与报到留出时间。",
        "叫车至文林路 546 号，再上四楼。",
      ),
      stop(
        p.ximen,
        "西门町",
        "晚上",
        "逛街",
        "手作结束后把傍晚留给西门町，两家餐厅可以一路走过去。",
        "从士林搭红线转板南线到西门站。",
        {
          label: "师园盐酥鸡与荐豪牛肉面",
          notes: ["师园盐酥鸡西门店在成都路 32 号，荐豪牛肉面在洛阳街 69 号。"],
          links: [
            poi("师园盐酥鸡西门店", p.fried),
            poi("荐豪牛肉面", p.noodles),
          ],
        },
      ),
    ],
    legs: [
      connection("士林庙口 → 国立故宫博物院", p.shilin, p.palace, "driving"),
      connection("故宫 → 郭元益士林馆（叫车参考）", p.palace, p.diy, "driving"),
      connection("郭元益士林馆 → 西门町", p.diy, p.ximen),
      reference(p.palace, "故宫 · 当期展览", "https://www.npm.gov.tw/"),
      reference(
        p.diy,
        "郭元益凤梨酥 DIY",
        "https://www.kuos.com/zh-TW/pages/pineapple-cake-diy-introduction",
      ),
    ],
    sections: [],
    culture: note(
      "士林早上与晚上",
      "早上在士林找早餐，先看庙口早市或开门的早餐店。故宫与手作连在同一天时，叫车接驳也省下等公交的时间。",
      "台北旅游网 · 士林夜市",
      "https://www.travel.taipei/zh-tw/attraction/details/1536",
    ),
  },
  {
    id: 5,
    base: "台北 → 台南安平",
    name: "到台南，当天下午逛安平",
    note: "这次把安平树屋、安平古堡和牛肉汤排在抵达当天，第二天便可以完整留给奇美博物馆。若高铁到得晚，可以只挑一座古迹。",
    stay: stays.tainan,
    stops: [
      stop(
        p.taipei,
        "高铁台北站",
        "中午",
        "南下",
        "搭高铁 0637 次，12:21 从台北出发，14:06 抵达高铁台南站。",
        "从台北车站站内跟随高铁标示进站。",
      ),
      stop(
        p.hsrTainan,
        "高铁台南站",
        "午后",
        "抵达",
        "先去中西区放行李，再到安平。高铁站在沙仑，要进市区可查台铁沙仑线或叫车。",
        "步行接沙仑站，再按当日班次进市区。",
      ),
      stop(
        p.dd,
        "道达旅店",
        "午后",
        "住宿",
        "住在台南中西区，对这两晚的住宿很满意。吃过晚饭，可以沿旧城街道散步回去。",
        "从旅店叫车去安平树屋一带。",
      ),
      stop(
        p.tree,
        "安平树屋",
        "午后",
        "古迹",
        "抵达后先走树屋，留出古堡的入场时间。",
        "从树屋沿古堡街步行往安平古堡。",
      ),
      stop(
        p.fort,
        "安平古堡",
        "午后",
        "古迹",
        "和树屋连着走，两处之间不用另搭车。",
        "出了古堡往安平路方向吃晚饭。",
      ),
      meal(
        p.beef,
        "文章牛肉汤 · 安平总店",
        "晚餐",
        "推荐大份牛肉汤、牛肉卷饼，再配一份热炒牛肉。",
        "从安平古堡步行到安平路 590 号。",
      ),
      stop(
        p.hayashi,
        "林百货",
        "晚上",
        "旧城散步",
        "到店后留意老电梯「流笼」，天气合适可以上顶楼看看建筑和街景。",
        "从安平叫车回中西区，到忠义路二段的林百货，逛完步行回旅店。",
      ),
    ],
    legs: [
      connection("高铁台北站 → 高铁台南站", p.taipei, p.hsrTainan),
      connection("高铁台南站 → 台南中西区（接驳参考）", p.hsrTainan, p.dd),
      reference(p.taipei, "台湾高铁 · 时刻与票价", "https://www.thsrc.com.tw/"),
      reference(
        p.tree,
        "安平树屋开放资讯",
        "https://www.twtainan.net/zh-tw/attractions/detail/806/",
      ),
    ],
    sections: [],
    culture: note(
      "林百货的流笼",
      "逛林百货可以搭一次老电梯，再到顶楼绕一圈。时间留到闭店前，走出百货还能沿中西区的街道慢慢回去。",
      "林百货 · 馆内看点",
      "https://www.hayashi.com.tw/highlight.php",
    ),
  },
  {
    id: 6,
    base: "台南 · 奇美、渔光岛",
    name: "在奇美博物馆待了六小时",
    note: "上午叫车去奇美，常设展和《埃及之王：法老》一起看。傍晚去渔光岛走了一段，再回中西区吃鲜鱼汤。",
    stay: stays.tainan,
    stops: [
      stop(
        p.chimei,
        "奇美博物馆",
        "上午至午后",
        "常设展与特展",
        "在馆内留了约六小时。看完法老特展，常设展里可以继续找《音乐的寓意》《时间的房间》和《奥赛罗》。",
        "从中西区叫车到仁德区。自驾、公交或台铁抵达都可以从官方参观指南核对进馆步行距离。",
      ),
      stop(
        p.yuguang,
        "渔光岛",
        "傍晚",
        "海边散步",
        "在博物馆出来后叫车去渔光岛，留一小段时间给海边，再回中西区。",
        "以渔光岛海边为定位，离开前给等车留一点余量。",
      ),
      meal(
        p.fish,
        "鱼金台湾鲜鱼汤",
        "晚餐",
        "从渔光岛回来后喝了鲜鱼汤，饭后喝甜又鲜的奶茶。",
        "鱼金在海安路一段 113 号。",
      ),
      stop(
        p.dd,
        "中西区",
        "晚上",
        "住宿街区",
        "晚饭后回道达旅店。",
        "以旅店为当天回程参考。",
        {
          label: "甜又鲜与下次的台南餐饮备选",
          notes: [
            "这晚喝了甜又鲜的奶茶。下次可以把丹丹汉堡、六千泓佐土产牛肉放在早午餐名单里。葡吉可买罗宋、奶露面包，晚些时候想喝酒可去 Bar TCRC。",
            "喝茶还可考虑瑪黑家、宣福居或阿美嬷开山店。",
          ],
          links: [
            source("甜又鲜门市", "https://www.sweetandfreshdrinks.com/"),
            poi("丹丹汉堡成功店", "丹丹漢堡成功店 台南"),
            poi("葡吉面包店", "葡吉麵包店 台南市成功路200號"),
            poi("Bar TCRC", "Bar TCRC 台南新美街117號"),
            poi("瑪黑家", "瑪黑家紅茶專賣店 台南"),
            poi("宣福居", "宣福居 台南市民生路二段125號"),
            poi("六千泓佐土产牛肉", "六千泓佐土產牛肉 台南市海安路一段63號"),
            poi("阿美嬷红茶奶开山店", "阿美嬤紅茶奶 開山店 台南"),
          ],
        },
      ),
    ],
    route: "奇美博物馆 → 渔光岛 → 中西区鱼金鲜鱼汤、甜又鲜",
    legs: [
      connection(
        "奇美博物馆 → 渔光岛（叫车参考）",
        p.chimei,
        p.yuguang,
        "driving",
      ),
      connection("渔光岛 → 中西区（叫车参考）", p.yuguang, p.dd, "driving"),
      reference(
        p.chimei,
        "奇美博物馆 · 参观与交通",
        "https://www.chimeimuseum.org/index.php/visit",
      ),
    ],
    sections: [
      {
        title: "奇美馆内的三件事",
        paragraphs: [
          "《音乐的寓意》是汉斯·马卡特在 1871–1873 年间为维也纳一栋宅邸创作的天井画。战时被希特勒购得，1956 年回到奥地利，奇美在 1996 年经由佳士得购藏。",
          "《时间的房间》用八分钟讲这组画的来历，投影铺在四壁与天花板。常设展里可以留时间等一场。",
          "《奥赛罗》出自意大利雕塑家 Pietro Calvi。青铜的面容、大理石衣袍和手中的手帕，可以就近细看。",
        ],
        links: [
          source(
            "台湾师大 · 《音乐的寓意》史料",
            "https://pr.ntnu.edu.tw/ntnunews/index.php?id=18591&mode=data&type_id=74",
          ),
          source(
            "奇美博物馆 · 《时间的房间》",
            "https://www.chimeimuseum.org/news/60dbeedde5cb4/detail",
          ),
          source(
            "《奥赛罗》典藏资料",
            "https://collections.culture.tw/chimei_collectionsweb/collection.aspx?GID=MB0WM6",
          ),
        ],
        collapsible: true,
      },
    ],
    culture: note(
      "把半天以上留给奇美",
      "常设展、特展和光影体验连着看，半天很容易过去。特展票先看指定日期，入场前也记得核对寄物和拍摄规则。",
      "奇美博物馆 · 《埃及之王：法老》",
      "https://www.chimeimuseum.org/special-exhibition/68a68f0a422a6/6947544686c17",
    ),
  },
  {
    id: 7,
    base: "台南 → 高雄港与旗津",
    name: "台铁到鼓山，轻轨进驳二",
    note: "台南搭台铁区间车到鼓山，转轻轨去驳二寄行李。下午坐渡轮去旗津，晚上回港边吃饭，再到美丽岛和六合夜市。",
    stay: stays.kaohsiung,
    stops: [
      stop(
        p.tainan,
        "台铁台南站",
        "上午",
        "台铁区间车",
        "从中西区叫车到台南车站，搭南下区间车直达高雄鼓山站。",
        "出发前查台铁当天停靠鼓山的区间车。",
      ),
      stop(
        p.gushanTrain,
        "台铁鼓山站 → 轻轨 C18",
        "上午",
        "换乘",
        "台铁出站后按轻轨标示走到 C18 鼓山站，搭环状轻轨至 C12 驳二大义。",
        "车站名称同为鼓山，地图上可分别查看台铁和轻轨入口。",
      ),
      stop(
        p.citySuites,
        "城市商旅高雄真爱馆",
        "午间",
        "住宿与寄物",
        "下午才能办理入住，先寄行李，再去附近买凤梨酥、逛驳二。",
        "从 C12 驳二大义下车，步行往大义街 1 号。",
      ),
      stop(
        p.pier2,
        "驳二 · 大义仓库群",
        "午后",
        "港区散步",
        "逛了趣活 in STAGE 文创仓库。港区有不止一条船线，到码头后再核对回程。",
        "从饭店步行到驳二仓库一带。",
      ),
      stop(
        p.sea,
        "旗津海边",
        "午后",
        "渡轮与海边",
        "这次乘船到旗津，先走海边，再往旗后山上走。往返使用的港区码头名称待核对。",
        "下船后步行往海岸。下方有棧贰库与鼓山两条航线的参考链接。",
      ),
      stop(
        p.lighthouse,
        "旗后灯塔",
        "傍晚",
        "港口视野",
        "从旗津海边上旗后山，在灯塔看港湾。下坡走回码头时留出候船时间。",
        "沿旗后山步道往高雄灯塔，再步行返回旗津码头。",
      ),
      meal(
        p.fudopia,
        "永心浮岛",
        "晚餐",
        "从旗津回到港区，在永心浮岛吃晚饭，餐后接捷运去美丽岛。",
        "从驳二一带步行往永心浮岛。",
      ),
      stop(
        p.liuhe,
        "美丽岛与六合夜市",
        "晚上",
        "捷运与夜市",
        "11 号出口通常接六合夜市。本次碰上施工封闭，从 9 号出口上去过马路。施工公告列为 2026/11/30—12/28，之后按站内指示。",
        "搭捷运至美丽岛，再步行前往六合路。",
      ),
      meal(
        p.lao,
        "老江红茶牛奶 · 南台总店",
        "夜间",
        "在这里喝了奶茶，当时店家收现金。喝完搭捷运回驳二。",
        "从六合夜市步行至南台路 51 号。",
      ),
    ],
    legs: [
      connection("台铁台南站 → 台铁鼓山站", p.tainan, p.gushanTrain),
      connection(
        "台铁鼓山站 → 轻轨 C18（步行换乘）",
        p.gushanTrain,
        p.c18,
        "walking",
      ),
      connection(
        "轻轨 C18 鼓山 → C12 驳二大义",
        p.c18,
        p.c12,
        "transit",
        p.gushanTrain,
      ),
      connection("港区 → 美丽岛", p.fudopia, p.formosa),
      reference(
        p.gushanTrain,
        "C18 鼓山 · 高雄轻轨",
        "https://www.krtc.com.tw/KLRT/station_info?n=C18",
      ),
      reference(
        p.gushanTrain,
        "C12 驳二大义 · 高雄轻轨",
        "https://www.krtc.com.tw/KLRT/station_info?n=C12",
      ),
      reference(
        p.sea,
        "棧贰库—旗津船线参考",
        "https://www.kw2.com.tw/post/kw2-cijin-ferry",
      ),
      reference(p.sea, "高雄轮船 · 鼓山—旗津等航线", "https://kcs.kcg.gov.tw/"),
      reference(
        p.liuhe,
        "美丽岛站出口及施工公告",
        "https://www.krtc.com.tw/Guide/station_info?n=O5",
      ),
    ],
    sections: [],
    culture: note(
      "在鼓山把铁路接上轻轨",
      "住驳二附近，台铁到鼓山后换 C18，能一路接到大义仓库。寄好行李再走港区和旗津会轻松一些。",
      "驳二 · 趣活 in STAGE",
      "https://pier2.khcc.gov.tw/stores/info/23/",
    ),
  },
  {
    id: 8,
    base: "高雄 → 香港",
    name: "小港机场返港",
    note: "上午从真爱馆附近叫车到小港机场，吃过午餐后搭香港快运 UO133 返港。",
    stay: "返程",
    stops: [
      stop(
        p.citySuites,
        "城市商旅高雄真爱馆",
        "上午",
        "退房",
        "退房取行李后直接叫车，大义街到机场这次约半小时。",
        "以饭店或 C12 驳二大义站附近作为港区起点。",
      ),
      stop(
        p.khh,
        "高雄国际机场 · 小港",
        "午间",
        "返程",
        "小港机场就是高雄国际机场（KHH）。返港班次原定 14:55 起飞。",
        "叫车时选国际航厦，按航司当天通知安排报到。",
        {
          label: "机场午餐 · 周氏虾卷",
          links: [poi("周氏虾卷机场门店", p.shrimp)],
        },
      ),
    ],
    legs: [
      connection(
        "高雄真爱馆 → 高雄国际机场（叫车参考）",
        p.citySuites,
        p.khh,
        "driving",
      ),
    ],
    sections: [],
    culture: note(
      "高雄出境少一次折返",
      "最后一晚住港边，隔天直接去小港。若需要改搭捷运，可从橘线接美丽岛，再转红线去机场。",
      "高雄国际机场",
      "https://www.kia.gov.tw/",
    ),
  },
];

export const taiwanActual: ActualPlan = {
  id: "actual",
  journey: "actual",
  departure: "10",
  label: "实走路线",
  range: "2026 · 12/10—12/17",
  nights: "台北4晚 · 台南2晚 · 高雄1晚",
  summary: "从桃园进、高雄出。八天的实际路线、住过的酒店和一路吃过的店。",
  days: actualDays.map((day) => {
    const points = day.stops.map((s) => s.mapQuery);
    if (day.id === 1) points.push(p.douhua);
    if (day.id === 3) points.splice(2, 0, p.tamsui);
    if (day.id === 3) points.splice(-1, 0, p.tamsui);
    if (day.id === 4) points.push(p.fried, p.noodles);
    if (day.id === 7) {
      points.splice(2, 0, p.c12);
    }
    return {
      ...day,
      date: `12/${day.id + 9}`,
      pace: ["周四", "周五", "周六", "周日", "周一", "周二", "周三", "周四"][
        day.id - 1
      ],
      route: day.route ?? day.stops.map((s) => s.name).join(" → "),
      previewUrl: googleDayRoute(points),
    };
  }),
};

export const actualOverview = googleDayRoute([
  p.t2,
  p.santos,
  p.dd,
  p.citySuites,
  p.khh,
]);
