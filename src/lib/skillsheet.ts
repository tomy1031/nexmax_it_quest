import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import skillsheetJson from "@content/skillsheet.json";
import type { SkillLevel, SkillsheetData } from "@/content/schema";

/**
 * スキルシート（docs/design/12_スキルシートと面接.md §7）。
 * 学生が 書いた 中身は この 端末に だけ 保存する（DB には 送らない。docs/design/05_先生の画面.md の 決まり）。
 * 面接の 練習・面接・あとの ステージ（帰社日）で 読む。判定は 決まりで 見る（AI は src/lib/ai/skillsheet-decision.ts）。
 * 画面に よらない 計算だけ（tests/skillsheet.test.ts）。
 */

export const SKILLSHEET = skillsheetJson as unknown as SkillsheetData;

export type PrMode = "one" | "three";

export interface SkillSheet {
  /** 言語の 星（無い 言語は 書いて いない）。 */
  langs: Record<string, SkillLevel>;
  /** 経験の カード（選んだ 順）。 */
  keiken: string[];
  tokui: string;
  prMode: PrMode;
  /** 自己PR の 文（1文なら 1つ・3文なら 3つ）。 */
  pr: string[];
  /** りささんに 出した（書きおわった）。 */
  done: boolean;
}

export const EMPTY_SHEET: SkillSheet = {
  langs: {},
  keiken: [],
  tokui: "",
  prMode: "one",
  pr: [],
  done: false,
};

interface SheetStore {
  sheet: SkillSheet;
  save: (sheet: SkillSheet) => void;
}

/** 端末の 保存（ステージの 進み具合とは 別の 所。DB に 送る 同期の 外）。 */
export const useSkillSheet = create<SheetStore>()(
  persist(
    (set) => ({
      sheet: EMPTY_SHEET,
      save: (sheet) => set({ sheet }),
    }),
    {
      name: "nexmax-it-quest:skillsheet",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

/** 言語の 札を 押す たびに（無し）→ ★ 勉強して います → ★★★ できます → 無し。 */
export function nextLevel(level: SkillLevel | undefined): SkillLevel | undefined {
  if (level === undefined) return 1;
  if (level === 1) return 3;
  return undefined;
}

export function toggleLang(
  langs: Record<string, SkillLevel>,
  id: string,
): Record<string, SkillLevel> {
  const out = { ...langs };
  const next = nextLevel(out[id]);
  if (next === undefined) delete out[id];
  else out[id] = next;
  return out;
}

export type KeikenCard = SkillsheetData["keiken"]["cards"][number];

/**
 * 出す 経験の カード。when の ステージの どれかを 終えた 人に 出す（when の 無い カードは だれにでも）。
 * when の ある カードが 1つも 当てはまらない 人（管理者など）には、全部の カードを 出す。
 */
export function availableKeiken(
  cards: readonly KeikenCard[],
  cleared: (stageId: string) => boolean,
): KeikenCard[] {
  const earned = cards.filter((c) => c.when?.some(cleared));
  if (earned.length === 0) return [...cards];
  return cards.filter((c) => !c.when || c.when.some(cleared));
}

/** カードを 選ぶ・はずす（max 枚まで。選んだ 順を 残す）。 */
export function toggleKeiken(chosen: readonly string[], id: string, max: number): string[] {
  if (chosen.includes(id)) return chosen.filter((x) => x !== id);
  if (chosen.length >= max) return [...chosen];
  return [...chosen, id];
}

const strip = (s: string) => s.replace(/[\s\u3000]+/g, "");
/** 字の 数（空白・句読点は 数えない）。 */
const count = (s: string) => [...strip(s).replace(/[。、！？!?,.「」『』]/g, "")].length;

/** 得意な こと（決まり）: 型の ことばの どれかが 入り、longer の 字より 長い。 */
export function judgeTokuiRule(
  text: string,
  data: SkillsheetData["tokui"] = SKILLSHEET.tokui,
): boolean {
  const s = strip(text);
  if (count(s) <= data.longer) return false;
  return data.keywords.some((k) => s.includes(k));
}

/** です・ます の 文の 終わり（ました・でした も よい）。 */
const POLITE_END = /(ます|です|ました|でした)$/;

/** 文に 切る（。！？ と 改行）。 */
export function sentencesOf(text: string): string[] {
  return strip(text)
    .split(/[。！？!?\n]/)
    .filter((x) => x.length > 0);
}

/**
 * 自己PR（決まり）: です・ます で 終わる 文が 要る 数（1文なら 1・3文なら 3）だけ あり、型の ことばが 1つ 以上 入る。
 * 3文の ときは、3つの 欄が どれも です・ます で 終わる 文で ないと いけない。
 */
export function judgePrRule(
  lines: readonly string[],
  mode: PrMode,
  data: SkillsheetData["pr"] = SKILLSHEET.pr,
): boolean {
  const need = mode === "one" ? 1 : 3;
  const used = lines.slice(0, need);
  if (used.length < need) return false;
  const all = used.join("。");
  if (!data.keywords.some((k) => strip(all).includes(k))) return false;
  if (mode === "three") return used.every((l) => sentencesOf(l).some((x) => POLITE_END.test(x)));
  return sentencesOf(all).filter((x) => POLITE_END.test(x)).length >= need;
}

/** 言語の 欄が 書けたか（1つ 以上）。 */
export function langsOk(langs: Record<string, SkillLevel>): boolean {
  return Object.keys(langs).length > 0;
}

/** 経験の 欄が 書けたか（1〜max 枚）。 */
export function keikenOk(chosen: readonly string[], max: number = SKILLSHEET.keiken.max): boolean {
  return chosen.length >= 1 && chosen.length <= max;
}

/** 仮の 中身（途中の 場面から 始めた 人。書いて いない ときだけ）。 */
export function defaultSheet(data: SkillsheetData = SKILLSHEET): SkillSheet {
  return {
    langs: Object.fromEntries(data.defaults.langs.map((l) => [l.id, l.level])),
    keiken: [...data.defaults.keiken],
    tokui: data.defaults.tokui,
    prMode: data.defaults.pr.length >= 3 ? "three" : "one",
    pr: [...data.defaults.pr],
    done: true,
  };
}

/** 読む ための スキルシート（書きおわって いない ときは 仮の 中身）。 */
export function sheetForReading(sheet: SkillSheet, data: SkillsheetData = SKILLSHEET): SkillSheet {
  return sheet.done ? sheet : defaultSheet(data);
}

/** 「経験」の 文（カードの 文。選んだ 順）。 */
export function keikenTexts(sheet: SkillSheet, data: SkillsheetData = SKILLSHEET): string[] {
  return sheet.keiken
    .map((id) => data.keiken.cards.find((c) => c.id === id)?.text)
    .filter((x): x is string => Boolean(x));
}

/** 面接の「今まで、どんな 仕事を しましたか。」の 見本: 経験の 1つ目の 文（無い ときは null）。 */
export function firstKeiken(sheet: SkillSheet, data: SkillsheetData = SKILLSHEET): string | null {
  return keikenTexts(sheetForReading(sheet, data), data)[0] ?? null;
}

/** 言語の 並び（データの 順）。 */
export function langRows(
  langs: Record<string, SkillLevel>,
  data: SkillsheetData = SKILLSHEET,
): { id: string; name: string; level: SkillLevel }[] {
  return data.langs
    .filter((l) => langs[l.id] !== undefined)
    .map((l) => ({ id: l.id, name: l.name, level: langs[l.id]! }));
}
