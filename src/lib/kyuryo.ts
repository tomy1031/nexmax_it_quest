import kyuryoJson from "@content/kyuryo.json";
import type { KyuryoFile, Payslip } from "@/content/schema";
import { t, type UiKey } from "@/lib/t";

/**
 * 給料明細の 計算と 判定（docs/design/08_ランチと飲み会.md §5-8）。画面に よらない 形（tests/kyuryo.test.ts）。
 * 明細の 金額は 全部 例（content/kyuryo.json）。合計は ここで 計算する（データに 合計を 書かない ＝ ずれない）。
 */

export const KYURYO = kyuryoJson as KyuryoFile;

export function slipOf(id: string): Payslip {
  return KYURYO.slips.find((s) => s.id === id) ?? KYURYO.slips[0]!;
}

export interface SlipTotals {
  shikyu: number;
  kojo: number;
  tedori: number;
}

export function totals(slip: Payslip): SlipTotals {
  const shikyu = slip.shikyu.reduce((a, r) => a + r.yen, 0);
  const kojo = slip.kojo.reduce((a, r) => a + r.yen, 0);
  return { shikyu, kojo, tedori: shikyu - kojo };
}

/** 明細の 行（合計の 行も）の 名前と 金額。勤怠の 行は 金額が 無い（null）。 */
export function rowOf(
  slip: Payslip,
  id: string,
): { label: string; yen: number | null; value?: string } | null {
  const tt = totals(slip);
  if (id === "total-shikyu") return { label: t("kyuryo.totalShikyu"), yen: tt.shikyu };
  if (id === "total-kojo") return { label: t("kyuryo.totalKojo"), yen: tt.kojo };
  if (id === "tedori") return { label: t("kyuryo.tedori"), yen: tt.tedori };
  const money = [...slip.shikyu, ...slip.kojo].find((r) => r.id === id);
  if (money) return { label: money.label, yen: money.yen };
  const k = slip.kintai.find((r) => r.id === id);
  if (k) return { label: k.label, yen: null, value: `${k.value}${k.unit}` };
  return null;
}

/** 1,234円 の 形（3けたごとに コンマ）。 */
export function yen(n: number): string {
  return `${n.toLocaleString("ja-JP")}${t("kyuryo.yen")}`;
}

/** 学生が 入れた 金額を 数に する（全角・コンマ・円・空白は 問わない）。数で なければ null。 */
export function parseYen(text: string): number | null {
  const s = text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，、\s\u3000]/g, "")
    .replace(/円$/, "");
  if (!/^\d+$/.test(s)) return null;
  return Number(s);
}

/** 手取りの 計算の 判定。まちがえた ときは 次に する こと 1つ（ui.json の キー）。 */
export type KeisanResult = { ok: true } | { ok: false; fix: UiKey | null };
export function checkKeisan(slip: Payslip, text: string): KeisanResult {
  const n = parseYen(text);
  const tt = totals(slip);
  if (n === null) return { ok: false, fix: "kyuryo.keisan.number" };
  if (n === tt.tedori) return { ok: true };
  if (n === tt.shikyu) return { ok: false, fix: "kyuryo.keisan.isShikyu" };
  if (n === tt.shikyu + tt.kojo) return { ok: false, fix: "kyuryo.keisan.plus" };
  // データの ng（「総支給額 − 控除合計 を もう 一度」）を 出す
  return { ok: false, fix: null };
}

/** 予算の 合計と 残り（手取り − 合計）。残りが マイナスなら 足りない。 */
export function budgetLeft(tedori: number, values: Record<string, number>): number {
  return tedori - Object.values(values).reduce((a, v) => a + v, 0);
}

/**
 * 今月の 予算を 1文で 書く（選択式に しない。必ず守るルール3）。
 * 1. 何に（家賃・仕送り など） 2. 金額（数字と 円 か 万） 3. 「ます」「です」で 終わる、の 3つ。
 * 足りない こと 1つを 上から 返す（無ければ null）。ことばの 組は ui.json の kyuryo.check.*（／で 区切る）。
 */
export type YosanMiss = "what" | "money" | "end";
export const YOSAN_MISS_KEY: Record<YosanMiss, UiKey> = {
  what: "kyuryo.yosan.miss.what",
  money: "kyuryo.yosan.miss.money",
  end: "kyuryo.yosan.miss.end",
};
export function yosanMiss(text: string): YosanMiss | null {
  const s = text
    .replace(/[\s\u3000]/g, "")
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const words = (k: UiKey) =>
    t(k)
      .split("／")
      .map((w) => w.trim())
      .filter(Boolean);
  // 決まった 使い道の 言葉でなくても、「（言葉）に／を／は ＋ 金額」の 形なら 使い道を 書いて いる
  const named =
    /([^\d\s、。]{1,12}?)(?:に|を|は|へ)[^\d]{0,3}[\d一二三四五六七八九十百千万]+(?:円|万)/.exec(s);
  const notUse = /^(?:今月|今|わたし|私|ぼく|僕|これ|それ|予算|全部|ぜんぶ|合計|ごうけい)$/;
  const hasWhat =
    words("kyuryo.check.what").some((w) => s.includes(w)) ||
    (named !== null && !notUse.test(named[1]!));
  if (!hasWhat) return "what";
  if (!/[\d一二三四五六七八九十百千万]+(円|万)/.test(s)) return "money";
  const body = s.replace(/[。．.!！]+$/, "");
  if (!words("kyuryo.check.end").some((w) => body.endsWith(w))) return "end";
  return null;
}
