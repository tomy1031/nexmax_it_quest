/**
 * 勤怠と 退勤（1日目の 夕方。ステージ kintai。docs/design/12_1日目の流れ.md §5-4）。計算だけ（画面に よらない。tests/kintai.test.ts）。
 * - 見本の 表（山田さん）の 働いた 時間と 打刻もれ。
 * - 今日の 出勤と 休けいの 欄の 判定（✕の 欄には 直す こと 1つ。答えの 文は 出さない）。
 * - 退勤の 機械で 押す ボタンの 判定と、今日 働いた 時間。
 * 有給（2日目以降の yukyu）の 計算は まだ 入れない（材料は docs/design/12_付録_yukyuの材料.md）。
 */
import kintaiJson from "@content/kintai.json";
import type { KintaiData } from "@/content/schema";
import { weekChar } from "@/lib/nittei";
import { norm, type FieldResult } from "@/lib/paper-form";
import { gameDate } from "@/lib/season";
import { t, type UiKey } from "@/lib/t";

export const KINTAI = kintaiJson as KintaiData;

// ── 時刻と 長さ ──

/** 「17:45」「１７：４５」「17時45分」「17時半」「9.52」→ 分（0時から）。読めない ときは null。 */
export function parseTime(raw: string): number | null {
  const s = norm(raw).replace(/[：.．]/g, ":");
  const m = /^(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分?|半)?)$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min =
    m[2] !== undefined ? Number(m[2]) : m[3] !== undefined ? Number(m[3]) : /半$/.test(s) ? 30 : 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** 「1:00」「1時間」「１じかん」「60分」「1時間30分」→ 分。読めない ときは null。 */
export function parseDur(raw: string): number | null {
  const s = norm(raw).replace(/[：]/g, ":");
  let m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d{1,2})(?:時間|じかん)(?:(\d{1,2})(?:分|ふん|ぷん))?$/.exec(s);
  if (m) return Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0);
  m = /^(\d{1,3})(?:分|ふん|ぷん)$/.exec(s);
  if (m) return Number(m[1]);
  return null;
}

export const toMin = (hhmm: string) => parseTime(hhmm) ?? 0;
/** 分 → 「17:42」。 */
export const fmtTime = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** 分 → 「6:50」（長さ）。 */
export const fmtDur = (min: number) =>
  `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
/** 「08:38」→「8:38」（画面に 出す 形）。 */
export const showTime = (hhmm: string) => hhmm.replace(/^0/, "");

/** 働いた 時間（分）。退勤が 空（打刻もれ）なら null。 */
export function worked(inAt: string, outAt: string, rest = KINTAI.teiji.rest): number | null {
  if (!inAt || !outAt) return null;
  return Math.max(0, toMin(outAt) - toMin(inAt) - (parseDur(rest) ?? 0));
}

// ── 見本の 表（山田さん） ──

export interface YamadaRow {
  day: string;
  in: string;
  out: string;
  /** 打刻もれ（退勤が 空）。 */
  missing: boolean;
  /** 働いた 時間（「7:44」）。打刻もれは 空。 */
  worked: string;
}

export function yamadaRows(): YamadaRow[] {
  return KINTAI.yamada.rows.map((r) => {
    const w = worked(r.in, r.out);
    return { ...r, missing: !r.out, worked: w === null ? "" : fmtDur(w) };
  });
}

// ── 今日 ──

/** 今日（ふつうの 仕事の 日）の「4月12日（月）」。4月10日 以後の 最初の 月曜日（年が かわっても 平日に なる）。 */
export function todayLabel(now = gameDate()): string {
  const d = new Date(now.getFullYear(), 3, 10);
  d.setDate(10 + ((8 - d.getDay()) % 7));
  return `${t("nittei.md", { m: 4, d: d.getDate() })}${t("nittei.wParen", { w: weekChar(d) })}`;
}

/** 今日 働いた 時間（退勤の あと。「6:50」）。 */
export const todayWorked = () =>
  fmtDur(worked(KINTAI.today.gate, KINTAI.today.out, KINTAI.today.rest) ?? 0);

/** 1日の 線の 図の はしと はし（8時〜19時）。 */
export const LINE_FROM = 8 * 60;
export const LINE_TO = 19 * 60;
/** 時刻 → 線の 上の 位置（0〜1）。 */
export function linePos(hhmm: string): number {
  const v = toMin(hhmm);
  return Math.min(1, Math.max(0, (v - LINE_FROM) / (LINE_TO - LINE_FROM)));
}

// ── 今日の 出勤と 休けいの 判定 ──

const OK: FieldResult = { ok: true };
const ng = (fix: UiKey): FieldResult => ({ ok: false, fix });

/** 出勤: 会社に 着いた 時間（ゲートの 記録）。定時の 9:00（入社式も 9:00）・ほかの 出来事の 時刻は ちがう。 */
export function checkIn(text: string): FieldResult {
  if (!norm(text)) return ng("kintai.e.inEmpty");
  const v = parseTime(text);
  if (v === null) return ng("kintai.e.timeForm");
  if (v === toMin(KINTAI.today.gate)) return OK;
  if (v === toMin(KINTAI.teiji.start)) return ng("kintai.e.inTeiji");
  const event = KINTAI.today.events.find((e) => toMin(e.at) === v && e.kind !== "gate");
  if (event) return ng("kintai.e.inEvent");
  return ng("kintai.e.inGate");
}

/** 休けい: 長さ（ランチの 1時間）。時刻（12:00）を 書いたら 長さを 書く ように 言う。 */
export function checkRest(text: string): FieldResult {
  const s = norm(text);
  if (!s) return ng("kintai.e.restEmpty");
  const d = parseDur(s);
  if (d === (parseDur(KINTAI.today.rest) ?? -1)) return OK;
  const rest = KINTAI.today.events.find((e) => e.kind === "rest");
  const asTime = parseTime(s);
  if (rest && asTime !== null && (asTime === toMin(rest.at) || asTime === toMin(rest.to ?? "")))
    return ng("kintai.e.restLength");
  if (d === null) return ng("kintai.e.restForm");
  return ng("kintai.e.restLunch");
}

export interface KintaiField {
  id: "in" | "rest";
  label: UiKey;
  hint: UiKey;
  check: (text: string) => FieldResult;
}

/** 今日の 行で 自分で 入れる 欄（退勤は 帰る ときに 機械で 押す）。 */
export const KINTAI_FIELDS: readonly KintaiField[] = [
  { id: "in", label: "kintai.in", hint: "kintai.inHint", check: checkIn },
  { id: "rest", label: "kintai.rest", hint: "kintai.restHint", check: checkRest },
];

// ── 退勤の 機械 ──

export type RecorderButton = "in" | "out";

/** 機械の ボタンの 判定。出勤の ボタンは 朝 押す もの。 */
export function pressRecorder(b: RecorderButton): FieldResult {
  return b === "out" ? OK : ng("kintai.dakoku.inNg");
}
