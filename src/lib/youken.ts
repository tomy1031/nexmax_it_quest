/**
 * 受託：要件定義の 前半（ステージ youken。docs/design/19_案件の構成.md §18）の 計算と 判定。画面に よらない（tests/youken.test.ts）。
 * - payOf: タイムカードから、働いた 分・ふつう・深夜・残業・お金を 1分ずつ 数えて 出す（法律の 数字は docs/research/働く時間のルール.md）。
 * - judgeKomaru: メールで 見つけた、困って いる こと。
 * - judgeNumber: 入れた 数字（全角・「,」・「円」も 読む）。
 * - judgeAsk・judgeMemoLine: 確かめる 質問・準備の 質問。
 * - useYoukenMemo: 書いた 質問（端末に 保存。後半の ミーティングで 読む）。
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import youkenJson from "@content/youken.json";
import type { YoukenData, YoukenPerson } from "@/content/schema";
import { withClient } from "@/lib/clients";

export const YOUKEN = withClient(youkenJson as unknown as YoukenData);

export const YOUKEN_MODES = ["mail", "keisan", "memo"] as const;
export type YoukenMode = (typeof YOUKEN_MODES)[number];
export function youkenModeOf(mode: string): YoukenMode {
  return (YOUKEN_MODES as readonly string[]).includes(mode) ? (mode as YoukenMode) : "mail";
}

// ── 計算 ──

const DAY = 24 * 60;
/** 1日 8時間・1週間 40時間（労働基準法 32条）。 */
export const DAY_LIMIT = 8 * 60;
export const WEEK_LIMIT = 40 * 60;
/** 深夜は 夜 10時から 朝 5時まで（労働基準法 37条）。 */
const NIGHT_FROM = 22 * 60;
const NIGHT_TO = 5 * 60;

export function toMin(clock: string): number {
  const [h, m] = clock.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** 分を「8時間 10分」の 形に（画面の 言葉は 呼ぶ 側で 付ける）。 */
export function hm(min: number): { h: number; m: number } {
  return { h: Math.floor(min / 60), m: min % 60 };
}

export type Round = "none" | "15";

export interface PayResult {
  /** 働いた 分（休けいを 引いた）。 */
  work: number;
  /** ふつうの 分（深夜でも 残業でも ない）。 */
  futsu: number;
  /** 深夜の 分（残業と 重なる 分も 入れる）。 */
  shinya: number;
  /** 残業の 分（1日 8時間・1週間 40時間を こえた 分。深夜と 重なる 分も 入れる）。 */
  zangyo: number;
  /** 残業で 深夜の 分。 */
  both: number;
  yen: number;
}

/** 15分ごとに まとめる（来た 時刻は 上へ、帰った 時刻は 下へ）。 */
function roundShift(start: number, end: number, round: Round): [number, number] {
  if (round === "none") return [start, end];
  return [Math.ceil(start / 15) * 15, Math.floor(end / 15) * 15];
}

/**
 * タイムカードから お金を 出す。1分ずつ 見て、休けいの 分は 数えない。
 * 日を またぐ（退勤が 出勤より 前の 時刻）ときは、次の 日の 時刻として 数える。
 */
export function payOf(
  person: Pick<YoukenPerson, "days" | "weekly">,
  jikyu: number,
  round: Round = "none",
): PayResult {
  const r: PayResult = { work: 0, futsu: 0, shinya: 0, zangyo: 0, both: 0, yen: 0 };
  let week = 0;
  let cents = 0;
  for (const day of person.days) {
    // その 日の 最初の 出勤を 基準に、それより 前の 時刻は 次の 日（夜中を こえた 時刻）として 数える
    const base = toMin(day.shifts[0]![0]);
    const after = (clock: number) => (clock < base ? clock + DAY : clock);
    const breaks = day.breaks.map(([a, b]) => {
      const s = after(toMin(a));
      let e = after(toMin(b));
      if (e <= s) e += DAY;
      return [s, e] as const;
    });
    let today = 0;
    for (const [a, b] of day.shifts) {
      let s = after(toMin(a));
      let e = after(toMin(b));
      if (e <= s) e += DAY;
      [s, e] = roundShift(s, e, round);
      for (let m = s; m < e; m++) {
        const inBreak = breaks.some(([bs, be]) => m >= bs && m < be);
        if (inBreak) continue;
        const clock = m % DAY;
        const night = clock >= NIGHT_FROM || clock < NIGHT_TO;
        const over = today >= DAY_LIMIT || (person.weekly === true && week >= WEEK_LIMIT);
        today++;
        week++;
        r.work++;
        if (night) r.shinya++;
        if (over) r.zangyo++;
        if (night && over) r.both++;
        if (!night && !over) r.futsu++;
        // 1分の お金を 100倍で 足す（端数を 出さない）
        const rate = night && over ? 150 : night || over ? 125 : 100;
        cents += (jikyu * rate) / 60;
      }
    }
  }
  r.yen = Math.round(cents / 100);
  return r;
}

/** 欄の 答え（分か 円）を 計算から 出す。 */
export function answerOf(person: YoukenPerson, fieldId: string, jikyu: number): number | null {
  const p = payOf(person, jikyu);
  switch (fieldId) {
    case "work":
      return p.work;
    case "futsu":
      return p.futsu;
    case "shinya":
      return p.shinya;
    case "yen":
      return p.yen;
    default:
      return null;
  }
}

// ── 数字を 読む ──

/** 全角の 数字・「,」「円」「分」・空白を 取って 数に する。読めなければ null。 */
export function readNumber(s: string): number | null {
  const n = s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，、円\s\u3000]/g, "");
  if (!/^[0-9]+$/.test(n)) return null;
  return Number(n);
}

/** 時間と 分の 欄から 分を 出す（分の 欄が 空なら 0分）。 */
export function readHm(h: string, m: string): number | null {
  const hh = readNumber(h);
  const mm = m.trim() === "" ? 0 : readNumber(m);
  if (hh === null || mm === null || mm >= 60) return null;
  return hh * 60 + mm;
}

// ── 書く 所の 判定 ──

export type WriteStatus = "ok" | "partial" | "missing";

const clean = (s: string) => s.replace(/[\s\u3000]+/g, "");
const len = (s: string) => [...clean(s)].length;

/** 困って いる こと（メールに ある ことばが 入って いれば よい。形は 見ない）。 */
export function judgeKomaru(text: string, keys: readonly string[]): boolean {
  const s = clean(text.normalize("NFKC"));
  return len(s) >= 4 && keys.some((k) => s.toLowerCase().includes(k.toLowerCase()));
}

/** 質問の 形か（「か」「？」で 終わる）。 */
export function isAsk(text: string): boolean {
  return /(か|\?|？)[。.]?$/.test(clean(text));
}

/** 確かめる 質問（s03）: 質問の 形で、分・時間・数え方の 字が ある。 */
export function judgeAsk(
  text: string,
  keys: readonly string[],
): { status: WriteStatus; fix: "form" | "key" | null } {
  if (len(text) < 6 || !isAsk(text)) return { status: "missing", fix: "form" };
  if (!keys.some((k) => clean(text).includes(k))) return { status: "partial", fix: "key" };
  return { status: "ok", fix: null };
}

/** 準備の 質問（s04）。短い・質問の 形で ない・同じ 文が ほかに ある、を 見る。others は ほかの 欄。 */
export function judgeMemoLine(
  text: string,
  others: readonly string[],
  min: number,
): { status: WriteStatus; fix: "short" | "ask" | "same" | null } {
  if (len(text) < min) return { status: "missing", fix: "short" };
  if (!isAsk(text)) return { status: "partial", fix: "ask" };
  if (others.some((o) => clean(o) === clean(text))) return { status: "partial", fix: "same" };
  return { status: "ok", fix: null };
}

// ── 書いた 物（端末に 保存。後半の ミーティングで 読む） ──

export interface YoukenMemo {
  /** 確かめる 質問（s03）。 */
  keisanAsk: string;
  /** 質問（箱の id → 文）。 */
  shitsumon: Record<string, string>;
}

interface MemoState extends YoukenMemo {
  set: (m: Partial<YoukenMemo>) => void;
  reset: () => void;
}

const EMPTY: YoukenMemo = { keisanAsk: "", shitsumon: {} };

export const useYoukenMemo = create<MemoState>()(
  persist(
    (set) => ({
      ...EMPTY,
      set: (m) => set(m),
      reset: () => set(EMPTY),
    }),
    {
      name: "nexmax-it-quest:youken-memo",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ keisanAsk: s.keisanAsk, shitsumon: s.shitsumon }),
    },
  ),
);
