/**
 * オフィスの「その日の ようす」（docs/design/00_全体設計.md §6.5）。
 * 同じ 部屋で 26の ステージを 遊ぶので、毎日 同じ 昼の 景色に ならない ように、
 * 台本の id・場面・日だけから 決める（でたらめに 変えない。同じ ステージは いつも 同じ ようす）。
 * 画面に よらない 計算だけ。形は office-day-parts.tsx、tests/office-day.test.ts が 確かめる。
 */

/** 窓の 外の 空。morning = 朝の 低い 光・clear = 昼・afternoon = 午後の 少し 金色の 光。 */
export type OfficeSky = "morning" | "clear" | "afternoon" | "cloudy" | "rain" | "sunset";
/** 季節の かざり。 */
export type OfficeDecor = "sakura" | "koinobori" | "wakaba" | "ajisai" | "momiji" | "tree";
/** みんなの 台に ある おみやげの お菓子。 */
export type OfficeSweets = "sakuramochi" | "yatsuhashi" | "kashiwamochi" | "cookie" | "manju";
/** 自分の 机に ふえて いく 物（置いた 順）。 */
export type DeskItem = "postcard" | "torii" | "castle" | "cactus" | "momiji-card";

export interface OfficeDay {
  sky: OfficeSky;
  decor: OfficeDecor | null;
  sweets: OfficeSweets | null;
  /** 名前の 無い 社員の いる 所の 組（0 = 前から ある 形）。 */
  crew: number;
  /** はじめに 立つ 所の 組（0 = 前から ある 形）。 */
  start: number;
  desk: DeskItem[];
}

/** 物語で 時間や 天気が 決まって いる ステージ。場面で 変わる 物は 場面ごとに 書く。 */
const SKY: Record<string, OfficeSky | Record<string, OfficeSky>> = {
  stage2: "clear",
  security: "clear",
  irai: "afternoon",
  // 退勤を 押すまでは 明るい（OfficeFloorScene が sunset に する）
  kintai: "afternoon",
  nippo: "sunset",
  toritsugi: "morning",
  review: "cloudy",
  yukyu: "clear",
  shitsumon: "morning",
  stage3: "morning",
  "stage3-adv": "afternoon",
  "shitsumon-adv": "cloudy",
  ticket: "morning",
  ticket2: {
    "s01-kiku": "morning",
    "s02-tsukuru": "clear",
    "s03-kawaru": "afternoon",
    "s04-naosu": "afternoon",
  },
  mittsu: {
    "s01-junban": "morning",
    "s02-naosu": "clear",
    "s03-tochu": "afternoon",
    "s04-kawari": "sunset",
  },
  // 大雨で 電車が おくれた 日
  ame: "rain",
  kyoto: "morning",
  nara: "clear",
  // 木曜日の 夕方
  hanami: "sunset",
  matsuri: "sunset",
  bonenkai: "sunset",
  kobe: "morning",
  denwa: "afternoon",
  mail: "afternoon",
  "aoba-seiri": "cloudy",
  "aoba-miseru": "clear",
  "aoba-kokai": "morning",
  // 午後 3時から。ヘンディさんが もどるのは 5時
  "denwa-adv": {
    "s01-denwa": "afternoon",
    "s02-memo": "afternoon",
    "s03-modoru": "sunset",
    // 次の 日の 午後 2時
    "s04-orikaeshi": "afternoon",
  },
  security2: "morning",
  sekkei: "clear",
  shogai: "cloudy",
  skillsheet: "morning",
  "ido-shiru": { "s01-chorei": "morning", "s03-kizuku": "afternoon" },
  kyuryo: "clear",
  keihi: "clear",
  kenshin: "morning",
  bosai: "afternoon",
};

/** 社員の いる 所を 変えない ステージ（人の 数・場所が 台本や ほかの 部品と つながって いる）。 */
const FIXED_CREW = new Set([
  "stage2",
  "nippo",
  "kintai",
  "toritsugi",
  "denwa",
  "denwa-adv",
  "security",
  "security2",
  "bosai",
]);

/** おみやげが 台に ある 日。京都の おみやげは、週末に 自分が 持って きた 物（kyoto の つぎの 日から）。 */
const SWEETS: Record<string, OfficeSweets> = {
  "04-05": "sakuramochi",
  "04-26": "kashiwamochi",
  "05-25": "yatsuhashi",
  "07-05": "cookie",
  "08-30": "cookie",
  "11-19": "manju",
};

/** 自分の 机に 物が ふえる 日（この日から ある）。 */
const DESK: [string, DeskItem][] = [
  ["04-14", "postcard"],
  // 京都の 小さい 鳥居（kyoto の 週末の あと）
  ["05-17", "torii"],
  ["07-05", "cactus"],
  // 大阪城の 絵はがき（ido-shiru で 行った あと）
  ["09-29", "castle"],
  ["11-01", "momiji-card"],
];

function hash(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** 入社式（4月）から 数えた 日の 順（1月〜3月は 次の 年）。 */
function order(day: string): number {
  const [m, d] = day.split("-").map(Number) as [number, number];
  return ((m + 8) % 12) * 100 + d;
}

export function decorOf(day: string): OfficeDecor | null {
  const n = order(day);
  if (n >= order("03-20") || n <= order("04-15")) return "sakura";
  if (n <= order("05-08")) return "koinobori";
  if (n <= order("05-31")) return "wakaba";
  if (n <= order("07-05")) return "ajisai";
  if (n >= order("10-15") && n <= order("11-30")) return "momiji";
  if (n >= order("12-01") && n <= order("12-25")) return "tree";
  return null;
}

export const CREWS = 4;
export const STARTS = 3;

export function officeDay(stageId: string, sectionId: string, day: string): OfficeDay {
  const h = hash(stageId);
  const fixed = SKY[stageId];
  const sky =
    typeof fixed === "string"
      ? fixed
      : (fixed?.[sectionId] ?? (["clear", "morning", "cloudy", "afternoon"] as const)[h % 4]!);
  return {
    sky,
    decor: decorOf(day),
    sweets: SWEETS[day] ?? null,
    crew: FIXED_CREW.has(stageId) ? 0 : 1 + (h % (CREWS - 1)),
    start: stageId === "bosai" ? 0 : (h >>> 3) % STARTS,
    desk: DESK.filter(([from]) => order(day) >= order(from)).map(([, item]) => item),
  };
}
