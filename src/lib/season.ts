import stage1Json from "@content/stages/stage1.json";
import { usePlay } from "@/stages/play-store";

/**
 * ゲームの中の日と季節。日は2種類ある。
 * - gameDate: 入社式の日（4月1日。tomy さん 2026-11-23「入社式は4月1日にして、その日は桜の多い季節にしましょう」）。
 *   ゲームの中の年・定期券・NMChat の入社式の知らせなど「入社の日」が要る所と、ステージ選択の季節が使う。
 * - sceneDate: いま遊んでいるステージの日（content/stages/*.json の day。runner が play-store に入れる）。
 *   3D の場面の季節（木・花びら・窓の外）と、カレンダーが使う。11月の地震のステージで桜が咲かないようにする。
 */

export type Season = "spring" | "summer" | "autumn" | "winter";
export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];

/**
 * 3D の場面の季節。春と夏のあいだを細かく分ける。
 *   spring    桜（3月25日〜4月15日）
 *   hazakura  葉桜（4月16日〜4月25日。若葉の間に花が少しのこる）
 *   fresh     新緑（4月26日〜5月31日。明るい若葉）
 *   summer    こい緑（6月〜9月。6月はあじさい）
 *   autumn    紅葉（10月〜12月10日）
 *   winter    葉の落ちた木（12月11日〜3月24日）
 */
export type SceneSeason = Season | "hazakura" | "fresh";
export const SCENE_SEASONS: SceneSeason[] = [
  "spring",
  "hazakura",
  "fresh",
  "summer",
  "autumn",
  "winter",
];

/** 入社式の日（MM-DD）。ステージの外（ステージ選択など）も、この日にする。 */
export const HIRE_DAY = (stage1Json as { day?: string }).day ?? "04-01";

function monthDay(md: string): [number, number] {
  return md.split("-").map(Number) as [number, number];
}

/** ゲームの中の入社式の日（今日から見て、次に来る その日。今日がその日なら今日）。 */
export function gameDate(now = new Date()): Date {
  const [m, d] = monthDay(HIRE_DAY);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(now.getFullYear(), m - 1, d);
  return day < today ? new Date(now.getFullYear() + 1, m - 1, d) : day;
}

/** 入社式から1年の間の MM-DD の日（4月1日〜12月31日は入社の年、1月〜3月は次の年）。 */
export function dateOfDay(md: string, now = new Date()): Date {
  const hire = gameDate(now);
  const [m, d] = monthDay(md);
  const day = new Date(hire.getFullYear(), m - 1, d);
  return day < hire ? new Date(hire.getFullYear() + 1, m - 1, d) : day;
}

/** いま遊んでいるステージの日（MM-DD）。ステージの外では入社式の日。 */
export function sceneDay(): string {
  return usePlay.getState().stageDay ?? HIRE_DAY;
}

/** いま遊んでいるステージの日。 */
export function sceneDate(now = new Date()): Date {
  return dateOfDay(sceneDay(), now);
}

/** YYYY-MM-DD（その土地の日付で）。 */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 月から季節（3〜5月 春・6〜8月 夏・9〜11月 秋・12〜2月 冬）。 */
export function seasonOf(d: Date): Season {
  const m = d.getMonth() + 1;
  if (m >= 3 && m <= 5) return "spring";
  if (m >= 6 && m <= 8) return "summer";
  if (m >= 9 && m <= 11) return "autumn";
  return "winter";
}

/** 日（MM-DD）から、3D の場面の季節（大阪の木の様子に合わせる）。 */
export function sceneSeasonOf(md: string): SceneSeason {
  const [m, d] = monthDay(md);
  const n = m * 100 + d;
  if (n >= 325 && n <= 415) return "spring";
  if (n > 415 && n <= 425) return "hazakura";
  if (n > 425 && n < 601) return "fresh";
  if (n >= 601 && n < 1001) return "summer";
  if (n >= 1001 && n <= 1210) return "autumn";
  return "winter";
}

/** URL の ?season=autumn（見た目を確かめるため）。無い・知らない値なら null。 */
function seasonQuery(): SceneSeason | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("season");
  return q && (SCENE_SEASONS as string[]).includes(q) ? (q as SceneSeason) : null;
}

/** 細かい季節を、4つの季節にまとめる（葉桜は春・新緑は夏の緑）。 */
export function broadSeason(s: SceneSeason): Season {
  return s === "hazakura" ? "spring" : s === "fresh" ? "summer" : s;
}

/** ステージの外の季節（ステージ選択・町の地図）。入社式の日の春。URL に ?season=autumn を付けると、その季節で見られる。 */
export function currentSeason(): Season {
  const q = seasonQuery();
  return q ? broadSeason(q) : seasonOf(gameDate());
}

/** いま遊んでいるステージの季節（日を渡すと、その日の季節）。URL の ?season= があれば、それを先に使う。 */
export function sceneSeason(md = sceneDay()): SceneSeason {
  return seasonQuery() ?? sceneSeasonOf(md);
}

/** 部品の中で使う sceneSeason。続けて別のステージに移ったときも、描き直される。 */
export function useSceneSeason(): SceneSeason {
  const day = usePlay((s) => s.stageDay);
  return sceneSeason(day ?? HIRE_DAY);
}
