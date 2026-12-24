/**
 * 受託：要件定義の 後半（ステージ youken の s05〜）と 見積もり（ステージ mitsumori）の 計算・判定・保存。
 * docs/design/19_案件の構成.md §19・§20。画面に よらない（tests/marine.test.ts）。
 *
 * - judgeMarineWrite: 書いた 文を 決まりで 見る（キーが 無くても 動く）。正しい 文を 落とさない ことを 先に 考え、
 *   意味が 反対の 文（not）だけ はっきり 止める。
 * - judgeSort: 列に 分けた カード。まちがいは 上から 1つだけ 直す ことを 出す。
 * - planOf: 案（A・B・C）の 作る 日数・作る 以外の 日数・全部の 日数・金額。数字は content/marine.json だけに ある。
 * - useMarine: 書いた 文・分けた 列・できた 物（端末に 保存。要件定義の あとの 見積もりと、メニューが 読む）。
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import marineJson from "@content/marine.json";
import type {
  MarineData,
  MarineGamen,
  MarineRule,
  MarineStepOf,
  MarineWork,
} from "@/content/schema";
import { withClient } from "@/lib/clients";
import { hasAny } from "@/lib/renraku";
import { endsPolite } from "@/lib/shitsumon";

export const MARINE = withClient(marineJson as unknown as MarineData);

/** 何回 うまく いかなかったら、見本と「つぎへ」を 出すか。 */
export const MARINE_STUCK_AFTER = 3;

export function marineWork(id: string): MarineWork {
  return MARINE.works.find((w) => w.id === id) ?? MARINE.works[0]!;
}

// ── 書いた 文 ──

const bare = (s: string) => s.normalize("NFKC").replace(/[\s。、.,!！「」]/g, "");

/** 質問の 形（「か」「？」で 終わる・「教えて ください」）。 */
export function endsAsk(text: string): boolean {
  return /(か|\?|ください|でしょう)$/.test(bare(text));
}

/** 「〜できる 機能」の 形（「です」が 付いても よい。「自動で 集計する 機能」も 要件に なって いる）。 */
export function endsKinou(text: string): boolean {
  return /(機能|きのう)(です|が要ります|がいります|がほしいです)?$/.test(bare(text));
}

export function judgeMarineWrite(rule: MarineRule, text: string): { ok: boolean; fix: string } {
  const s = bare(text);
  const no = rule.not?.find((n) => n.anyOf.some((w) => s.includes(bare(w))));
  if (no) return { ok: false, fix: no.fix };
  const lack = rule.need.find((n) => !hasAny(text, n.anyOf));
  const short = [...s].length < rule.min;
  const end =
    rule.end === "ask"
      ? endsAsk(text)
      : rule.end === "polite"
        ? endsPolite(text)
        : rule.end === "kinou"
          ? endsKinou(text)
          : true;
  if (!end) return { ok: false, fix: rule.endFix };
  if (lack) return { ok: false, fix: lack.fix };
  if (short) return { ok: false, fix: rule.need[0]?.fix ?? rule.endFix };
  return { ok: true, fix: "" };
}

// ── 数字 ──

/** 入れた 数字（全角・「,」「円」「日」・小数も 読む）。読めなければ null。 */
export function readMarineNumber(text: string): number | null {
  const s = text.normalize("NFKC").replace(/[\s,、円日枚￥¥]/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** 桁区切り（4650000 → "4,650,000"。46.5 は そのまま）。 */
export function commas(n: number): string {
  const [i, f] = String(n).split(".");
  return i!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? `.${f}` : "");
}

// ── 列に 分ける ──

export type SortStep = MarineStepOf<"sort">;
export type Placed = Record<string, string>;

export interface SortJudge {
  ok: boolean;
  missing: boolean;
  marks: Record<string, "ok" | "ng">;
  /** 上から 見て 最初の ✕の 直す こと。 */
  fix: string;
  /** 全部を 1つの 列に 入れた 時の 一言（ヘンディさん）。 */
  allIn: { who: string; text: string } | null;
}

export function judgeSort(step: SortStep, placed: Placed): SortJudge {
  const marks: SortJudge["marks"] = {};
  let fix = "";
  let missing = false;
  for (const c of step.cards) {
    const col = placed[c.id];
    if (!col) {
      missing = true;
      continue;
    }
    const ok = c.to.includes(col);
    marks[c.id] = ok ? "ok" : "ng";
    if (!ok && !fix) fix = c.fix;
  }
  const all = step.allIn;
  const allIn =
    all && step.cards.every((c) => placed[c.id] === all.col)
      ? { who: all.who, text: all.text }
      : null;
  return { ok: !missing && !fix, missing, marks, fix, allIn };
}

/** 自分で 書いた 質問（mine の 箱）が あれば、カードの 文を それに かえる。 */
export function withMine(step: SortStep, memo: Readonly<Record<string, string>>): SortStep {
  if (!step.cards.some((c) => c.mine)) return step;
  return {
    ...step,
    cards: step.cards.map((c) => ({ ...c, text: (c.mine && memo[c.mine]?.trim()) || c.text })),
  };
}

/** あとから 出る 列を 出して よいか: 残って いる カードが、どれも その 列に 入る 物だけに なった 時。 */
export function canOpenLater(step: SortStep, placed: Placed): boolean {
  const late = step.columns.filter((c) => c.later).map((c) => c.id);
  return step.cards.every((c) => placed[c.id] || c.to.every((x) => late.includes(x)));
}

/** 正しい 置き方（3回 うまく いかない 時の 見本。to が 2つ あれば 1つ目）。 */
export function sortModel(step: SortStep): Placed {
  return Object.fromEntries(step.cards.map((c) => [c.id, c.to[0]!]));
}

/** 答えの 記録に 残す 1行（「必ず: … / できれば: …」）。 */
export function sortSummary(step: SortStep, placed: Placed): string {
  return step.columns
    .map((col) => {
      const xs = step.cards.filter((c) => placed[c.id] === col.id).map((c) => c.text);
      return `${col.label}: ${xs.join("、") || "-"}`;
    })
    .join(" / ");
}

/** 手順の id で、その 手順を さがす（works の 中で 1つだけの「<work>:<step>」）。 */
export function sortStep(workId: string, stepId: string): SortStep | null {
  const s = MARINE.works.find((w) => w.id === workId)?.steps.find((x) => x.id === stepId);
  return s?.kind === "sort" ? s : null;
}

// ── 見積もりの 計算 ──

export type PlanId = "a" | "b" | "c";

export interface PlanMoney {
  /** 作る 日数。 */
  make: number;
  /** 作る 以外の 日数（割合ごと）。 */
  others: { id: string; days: number }[];
  /** 全部の 日数。 */
  all: number;
  yen: number;
  /** 予算を こえた 金額（こえて いなければ 0）。 */
  over: number;
}

/** 案の 画面（作らない 画面は 0日なので 出さない）。 */
export function planItems(plan: PlanId): MarineGamen[] {
  return MARINE.gamen.filter((g) => g[plan] > 0);
}

export function planOf(plan: PlanId): PlanMoney {
  const { rates, perDay, yosan } = MARINE.money;
  const make = MARINE.gamen.reduce((n, g) => n + g[plan], 0);
  const others = rates.map((r) => ({ id: r.id, days: (make * r.pct) / 100 }));
  const all = others.reduce((n, o) => n + o.days, make);
  const yen = Math.round(all * perDay);
  return { make, others, all, yen, over: Math.max(0, yen - yosan) };
}

/** 金額が 分かって いる 案（計算した 分だけ。表と 3D の 板に 出す）。 */
export function knownPlans(got: readonly string[]): PlanId[] {
  return got.includes("an")
    ? ["a", "b", "c"]
    : got.includes("anb")
      ? ["a", "b"]
      : got.includes("mitsumori")
        ? ["a"]
        : [];
}

const BAR_COLOR: Record<string, string> = {
  make: "#2f5f9e",
  kanri: "#8a6000",
  sekkei: "#7a4a9c",
  test: "#2f7a52",
};
/** 予算を 超えた 時の 色（全部 赤い 仲間。どれが どれかは 見分けられる）。 */
const BAR_OVER: Record<string, string> = {
  make: "#b5403a",
  kanri: "#7d2429",
  sekkei: "#a34a10",
  test: "#8e2f5a",
};
/** 棒の 色（画面と 3D の 板で 同じ）。 */
export const barColor = (id: string, over: boolean): string => (over ? BAR_OVER : BAR_COLOR)[id]!;

/** のびて いる 棒（計算が 終わったら 全部）。 */
export const barsOf = (got: readonly string[], live: readonly string[]): readonly string[] =>
  got.includes("mitsumori") ? ["make", "kanri", "sekkei", "test"] : live;

// ── カードを 出す（基準と 比べる） ──

/** 自分の 数字で 変わる 一言（数字そのものは 判定しない）。 */
export function pokerWord(days: number): string {
  const p = MARINE.poker;
  return days > p.kijunDays ? p.big : days < p.kijunDays ? p.small : p.same;
}

// ── 保存（端末） ──

export type MarineGive = NonNullable<MarineWork["gives"]>[number];

export interface MarineSave {
  /** 書いた 文（「<work>:<step>」→ 文）。 */
  texts: Record<string, string>;
  /** 分けた 列（「<work>:<step>」→ カード → 列）。 */
  sorts: Record<string, Placed>;
  /** 出した カード（回の id → 日数）。 */
  cards: Record<string, number>;
  /** できた 物（メニューに 出る・要件定義書が 直る）。 */
  got: MarineGive[];
}

interface MarineState extends MarineSave {
  setText: (key: string, text: string) => void;
  setSort: (key: string, placed: Placed) => void;
  setCard: (round: string, days: number) => void;
  give: (xs: readonly MarineGive[]) => void;
  reset: () => void;
}

export const EMPTY_MARINE: MarineSave = { texts: {}, sorts: {}, cards: {}, got: [] };

export const useMarine = create<MarineState>()(
  persist(
    (set) => ({
      ...EMPTY_MARINE,
      setText: (key, text) => set((s) => ({ texts: { ...s.texts, [key]: text } })),
      setSort: (key, placed) => set((s) => ({ sorts: { ...s.sorts, [key]: placed } })),
      setCard: (round, days) => set((s) => ({ cards: { ...s.cards, [round]: days } })),
      give: (xs) => set((s) => ({ got: [...new Set([...s.got, ...xs])] })),
      reset: () => set(EMPTY_MARINE),
    }),
    {
      name: "nexmax-it-quest:marine",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ texts: s.texts, sorts: s.sorts, cards: s.cards, got: s.got }),
    },
  ),
);

/** 画面と 3D が 分け合う 今の 様子（保存しない）。 */
export interface MarineLive {
  /** 分けて いる 途中の 列（手順の「<work>:<step>」と 置いた カード）。 */
  sort: { key: string; placed: Placed } | null;
  /** つながりの 図に 置いた 画面。 */
  placed: string[];
  /** のびた 棒（計算が できた 物）。 */
  bars: string[];
  /** 3D の テーブルの カード（round = 回の id、mine = 自分の 数字、open = 開いた）。 */
  poker: { round: string; mine: number | null; open: boolean } | null;
}
export const LIVE_START: MarineLive = {
  sort: null,
  placed: [],
  bars: [],
  poker: null,
};
export const useMarineLive = create<MarineLive>(() => LIVE_START);

// ── 要件定義書（保存から 作る。無ければ 見本） ──

export interface YokenDoc {
  mokuteki: string;
  /** 目的は 自分で 書いた 文か。 */
  mine: boolean;
  suru: string[];
  shinai: string[];
  kinou: { col: string; label: string; items: string[] }[];
  kimari: string[];
  /** 「決まり」の 欄の 中の「まもる こと」。 */
  mamoru: string[];
  agreed: boolean;
}

export function yokenDoc(save: MarineSave): YokenDoc {
  const y = MARINE.yoken;
  const step = sortStep("youken", "wakeru")!;
  const saved = save.sorts["youken:wakeru"];
  const placed = saved && judgeSort(step, saved).ok ? saved : sortModel(step);
  const hani = save.got.includes("hani");
  const text = save.texts["goui:mokuteki"]?.trim();
  return {
    mokuteki: text || y.mokuteki,
    mine: Boolean(text),
    suru: y.suru,
    shinai: hani ? [...y.shinai, ...y.hani.shinai] : y.shinai,
    kinou: step.columns
      // 「今回は しない」は「する こと・しない こと」の 欄に 書いて ある
      .filter((c) => c.id !== "no")
      .map((c) => ({
        col: c.id,
        label: c.label,
        items: [
          ...step.cards.filter((x) => placed[x.id] === c.id).map((x) => x.text),
          ...(hani ? y.hani.kinou.filter((x) => x.col === c.id).map((x) => x.text) : []),
        ],
      })),
    kimari: y.kimari,
    mamoru: y.mamoru,
    agreed: save.got.includes("agreed"),
  };
}

/** 今の 画面の 一覧（はじめは 7枚。お客さまの 返事の あとは 9枚。有給の 画面と 準備は 見積もりの 表だけ）。 */
export function gamenList(save: Pick<MarineSave, "got">): MarineGamen[] {
  const hani = save.got.includes("hani");
  return MARINE.gamen.filter((g) => !g.from || (g.from === "hani" && hani));
}
