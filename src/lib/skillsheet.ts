import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import skillsheetJson from "@content/skillsheet.json";
import type { SkillLevel, SkillsheetData } from "@/content/schema";

/**
 * スキルシート（docs/design/12_スキルシートと面接.md §7）。
 * 読み直す ための 保存は この 端末に だけ 置く。書いた 中身は、答えの 記録として 先生の 画面にも 送る（SkillSheetPanel。docs/design/05_先生の画面.md §7）。
 * 面接の 練習・面接・あとの ステージ（帰社日）で 読む。判定は 決まりで 見る（AI は src/lib/ai/skillsheet-decision.ts）。
 * 画面に よらない 計算だけ（tests/skillsheet.test.ts）。
 */

export const SKILLSHEET = skillsheetJson as unknown as SkillsheetData;

export type PrMode = "one" | "three";

/** 種類ごとの 札の 星（種類の id → 札の id → 星。無い 札は 書いて いない）。 */
export type SkillMap = Record<string, Record<string, SkillLevel>>;

/** 自分で 足した 札（名前は 学生が 書いた もの）。 */
export interface CustomSkill {
  name: string;
  level: SkillLevel;
}

export interface SkillSheet {
  /** スキルの 星（言語・ツール・ことば・仕事）。 */
  skills: SkillMap;
  /** 自分で 足した 札（足した 順）。 */
  custom: CustomSkill[];
  /** 経験の カード（選んだ 順）。 */
  keiken: string[];
  tokui: string;
  prMode: PrMode;
  /** 自己PR の 文（1文なら 1つ・3文なら 3つ）。 */
  pr: string[];
  /** りささんに 出した（書きおわった）。 */
  done: boolean;
  /**
   * 現場（お客さまの 会社）の 仕事の 行（帰社日に 増える。増えた 順）。note は 学生が 足した 一言。
   * 前の 保存には 無い ので、読む ときは genbaOf を 通す（docs/design/19_案件の構成.md §14）。
   */
  genba?: GenbaEntry[];
}

/** 現場の 仕事の 行（content/skillsheet.json の genba.lines の id と、学生の 一言）。 */
export interface GenbaEntry {
  id: string;
  note: string;
}

export const EMPTY_SHEET: SkillSheet = {
  skills: {},
  custom: [],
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

/** 端末の 保存（ステージの 進み具合とは 別の 所。これは DB と 同期しない）。 */
export const useSkillSheet = create<SheetStore>()(
  persist(
    (set) => ({
      sheet: EMPTY_SHEET,
      save: (sheet) => set({ sheet }),
    }),
    {
      name: "nexmax-it-quest:skillsheet",
      // 2: 言語だけの 欄（langs）を、いろいろな 能力の スキルの 欄（skills・custom）に した（2026-12-11）
      version: 2,
      storage: createJSONStorage(() => localStorage),
      migrate: (persisted, version) => migrateSkillSheet(persisted, version),
    },
  ),
);

/**
 * 前の 形の 保存を 新しい 形に 移す。
 * version 1（言語だけ: langs）→ 2: langs を 言語の 種類（gengo）に 入れ、自分で 足した 札は 空。
 */
export function migrateSkillSheet(persisted: unknown, version: number): { sheet: SkillSheet } {
  const state = (persisted ?? {}) as { sheet?: Record<string, unknown> };
  const old = { ...(state.sheet ?? {}) };
  if (version < 2) {
    const langs = (old.langs ?? {}) as Record<string, SkillLevel>;
    delete old.langs;
    const skills: SkillMap = Object.keys(langs).length > 0 ? { gengo: { ...langs } } : {};
    return { sheet: { ...EMPTY_SHEET, ...(old as Partial<SkillSheet>), skills, custom: [] } };
  }
  return { sheet: { ...EMPTY_SHEET, ...(old as Partial<SkillSheet>) } };
}

/** 札を 押す たびに（無し）→ ★ 勉強して います → ★★★ できます → 無し。 */
export function nextLevel(level: SkillLevel | undefined): SkillLevel | undefined {
  if (level === undefined) return 1;
  if (level === 1) return 3;
  return undefined;
}

/** 種類 kind の 札 id を 押す（星が 変わる。無しに なったら 消す）。 */
export function toggleSkill(skills: SkillMap, kind: string, id: string): SkillMap {
  const inKind = { ...(skills[kind] ?? {}) };
  const next = nextLevel(inKind[id]);
  if (next === undefined) delete inKind[id];
  else inKind[id] = next;
  const out = { ...skills };
  if (Object.keys(inKind).length === 0) delete out[kind];
  else out[kind] = inKind;
  return out;
}

/** 自分で 書いた 名前（前後と 重なった 空白を 1つに。maxLength 字まで）。 */
export function customName(
  name: string,
  maxLength: number = SKILLSHEET.skills.custom.maxLength,
): string {
  return [...name.replace(/[\s\u3000]+/g, " ").trim()].slice(0, maxLength).join("");
}

/** 自分で 足せるか（名前が ある・同じ 名前が 無い・max 個より 少ない）。 */
export function canAddCustom(
  custom: readonly CustomSkill[],
  name: string,
  data: SkillsheetData["skills"]["custom"] = SKILLSHEET.skills.custom,
): boolean {
  const n = customName(name, data.maxLength);
  if (!n) return false;
  if (custom.length >= data.max) return false;
  return !custom.some((c) => c.name === n);
}

/** 自分で 札を 足す（★ 勉強して います から 始まる）。足せない ときは そのまま。 */
export function addCustom(
  custom: readonly CustomSkill[],
  name: string,
  data: SkillsheetData["skills"]["custom"] = SKILLSHEET.skills.custom,
): CustomSkill[] {
  if (!canAddCustom(custom, name, data)) return [...custom];
  return [...custom, { name: customName(name, data.maxLength), level: 1 }];
}

/** 自分で 足した 札を 押す（★ → ★★★ → 消える）。 */
export function toggleCustom(custom: readonly CustomSkill[], name: string): CustomSkill[] {
  return custom.flatMap((c) => {
    if (c.name !== name) return [c];
    const next = nextLevel(c.level);
    return next === undefined ? [] : [{ ...c, level: next }];
  });
}

/** タブの id の うち、自分で 足す タブ。 */
export const CUSTOM_KIND = "custom";

/** 種類 kind で 選んだ 数（"custom" は 自分で 足した 札の 数）。 */
export function skillCount(sheet: Pick<SkillSheet, "skills" | "custom">, kind: string): number {
  if (kind === CUSTOM_KIND) return sheet.custom.length;
  return Object.keys(sheet.skills[kind] ?? {}).length;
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

/** 型の「〜」が 残って いる 文。 */
const HAS_FRAME = /[〜～~]/;

/** 打ち消しの 文（「得意では ありません」「質問しません」）。ただし「遅刻しません」などは、よい 所の 文。 */
function negated(sentence: string): boolean {
  return (
    /(?:ません(?:でした)?|(?:では|じゃ|く)ない(?:です)?|ないです|なかったです)$/.test(sentence) &&
    !/(?:(?:遅刻|ちこく)し|(?:諦め|あきらめ)|(?:忘れ|わすれ)|(?:負け|まけ)|(?:休み|やすみ)|(?:うそ|嘘)(?:を|は)?(?:言い|いい|つき)|そのままにし)ません$/.test(
      sentence,
    )
  );
}

/** です・ます の 文の 終わり（ました・でした も よい）。 */
const POLITE_END = /(ます|です|ました|でした|ません)$/;

/** 文に 切る（。！？ と 改行）。 */
export function sentencesOf(text: string): string[] {
  return strip(text)
    .split(/[。！？!?\n]/)
    .filter((x) => x.length > 0);
}

/** 得意な こと（決まり）: 型の ことばの どれかが 入り、longer の 字より 長い。打ち消しの 文と「〜」の 残りは ✕。 */
export function judgeTokuiRule(
  text: string,
  data: SkillsheetData["tokui"] = SKILLSHEET.tokui,
): boolean {
  if (count(strip(text)) <= data.longer || HAS_FRAME.test(text)) return false;
  return sentencesOf(text).some((x) => !negated(x) && data.keywords.some((k) => x.includes(k)));
}

/** 「私は 〜ます。」の 形の、自分の 文か。身分や 名前だけ（私は 学生です）は、よい 所では ない。 */
function aboutMyself(sentence: string): boolean {
  const said = /^(?:私|わたし|僕|ぼく)は、?(.+?)(?:ます|です|ました|ません)$/.exec(sentence)?.[1];
  if (!said || negated(sentence)) return false;
  if (/^(?:質問|しつもん)があり$/.test(said)) return false;
  return !(
    /(?:です)$/.test(sentence) &&
    (/(?:学生|がくせい|生徒|プログラマー|エンジニア|人|じん|歳|さい|才)$/.test(said) ||
      /^(?!リーダー)[ァ-ヶー・]+$/.test(said))
  );
}

/**
 * 自己PR（決まり）: です・ます で 終わる 文が 要る 数（1文なら 1・3文なら 3）だけ あり、
 * 「私は 〜ます。」の 形の 自分の 文か、型の ことばの ある 文が 1つ 以上 ある。打ち消しの 文と「〜」の 残りは 数えない。
 * 3文の ときは、3つの 欄が どれも です・ます で 終わる 文で ないと いけない。
 */
export function judgePrRule(
  lines: readonly string[],
  mode: PrMode,
  data: SkillsheetData["pr"] = SKILLSHEET.pr,
): boolean {
  const need = mode === "one" ? 1 : 3;
  const used = lines.slice(0, need);
  if (used.length < need || used.some((l) => HAS_FRAME.test(l))) return false;
  const good = used.map((l) => sentencesOf(l).filter((x) => POLITE_END.test(x) && !negated(x)));
  if (good.some((l) => l.length === 0)) return false;
  const askingForHelp =
    /^(?:私は|わたしは)?(?:(?:分からない|わからない|困った|こまった)(?:こと|ところ|とき)(?:があれば|は|を)?|(?:分からなかったら|わからなかったら|困ったら|こまったら)|(?:必要|ひつよう)なときは)?(?:すぐ)?(?:先輩|せんぱい|担当者|たんとうしゃ|上司|じょうし)に(?:質問|しつもん)(?:を)?(?:します|いたします|できます)$/;
  return good
    .flat()
    .some(
      (x) => aboutMyself(x) || askingForHelp.test(x) || data.keywords.some((k) => x.includes(k)),
    );
}

/** スキルの 欄が 書けたか（どれかの 種類で 1つ 以上）。 */
export function skillsOk(sheet: Pick<SkillSheet, "skills" | "custom">): boolean {
  return (
    sheet.custom.length > 0 || Object.values(sheet.skills).some((k) => Object.keys(k).length > 0)
  );
}

/** 見本・仮の 中身の 並び（kind・id・level）を、保存の 形に する。 */
export function skillMapOf(
  picks: readonly { kind: string; id: string; level: SkillLevel }[],
): SkillMap {
  const out: SkillMap = {};
  for (const p of picks) out[p.kind] = { ...(out[p.kind] ?? {}), [p.id]: p.level };
  return out;
}

/** 経験の 欄が 書けたか（1〜max 枚）。 */
export function keikenOk(chosen: readonly string[], max: number = SKILLSHEET.keiken.max): boolean {
  return chosen.length >= 1 && chosen.length <= max;
}

/** 仮の 中身（途中の 場面から 始めた 人。書いて いない ときだけ）。 */
export function defaultSheet(data: SkillsheetData = SKILLSHEET): SkillSheet {
  return {
    skills: skillMapOf(data.defaults.skills),
    custom: [],
    keiken: [...data.defaults.keiken],
    tokui: data.defaults.tokui,
    prMode: data.defaults.pr.length >= 3 ? "three" : "one",
    pr: [...data.defaults.pr],
    done: true,
  };
}

/**
 * 読む ための スキルシート（書きおわって いない ときは 仮の 中身）。
 * 現場の 行（genba）は、仮の 中身の ときも 自分の 物を 残す（帰社日から 始めた 人も 増えた 行が 見える）。
 */
export function sheetForReading(sheet: SkillSheet, data: SkillsheetData = SKILLSHEET): SkillSheet {
  // 書いて いない 人の 紙に、使える 技術や 自己PRを 作って 足さない。
  // 帰社日（§14）で 足した 現場の 行は、書いて いない 人の 紙でも 残す。
  if (sheet.done) return sheet;
  const blank = { ...defaultSheet(data), skills: skillMapOf([]), tokui: "", pr: [] };
  const genba = genbaOf(sheet);
  return genba.length > 0 ? { ...blank, genba } : blank;
}

/** 現場の 行（前の 保存で 無い ときは 空）。 */
export function genbaOf(sheet: Pick<SkillSheet, "genba">): GenbaEntry[] {
  return Array.isArray(sheet.genba) ? sheet.genba : [];
}

/** 一言（前後と 重なった 空白を 1つに。maxLength 字まで）。 */
export function genbaNote(note: string, maxLength: number = SKILLSHEET.genba.maxLength): string {
  return [...note.replace(/[\s\u3000]+/g, " ").trim()].slice(0, maxLength).join("");
}

/**
 * 現場の 行を 足す（同じ id が あれば 一言だけ 書きかえる。知らない id は 足さない）。
 * 帰社日を もう一度 遊んでも 行は 1つの まま。
 */
export function addGenba(
  sheet: SkillSheet,
  id: string,
  note: string,
  data: SkillsheetData = SKILLSHEET,
): SkillSheet {
  if (!data.genba.lines.some((l) => l.id === id)) return sheet;
  const entry: GenbaEntry = { id, note: genbaNote(note, data.genba.maxLength) };
  const now = genbaOf(sheet);
  const genba = now.some((g) => g.id === id)
    ? now.map((g) => (g.id === id ? entry : g))
    : [...now, entry];
  return { ...sheet, genba };
}

export interface GenbaLine {
  id: string;
  icon: string;
  text: string;
  note: string;
}

/** 紙の 上の 現場の 行（データの 文と 一言。知らない id は 出さない）。 */
export function genbaLines(
  sheet: Pick<SkillSheet, "genba">,
  data: SkillsheetData = SKILLSHEET,
): GenbaLine[] {
  return genbaOf(sheet).flatMap((g) => {
    const line = data.genba.lines.find((l) => l.id === g.id);
    return line ? [{ id: g.id, icon: line.icon, text: line.text, note: g.note }] : [];
  });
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

export interface SkillRow {
  /** 種類の id（自分で 足した 札は "custom"）。 */
  kind: string;
  /** 紙の 上の 行の 名前。 */
  name: string;
  items: { id: string; name: string; level: SkillLevel }[];
}

/**
 * 紙の 上の スキルの 行（種類ごとに 1行。データの 順。選んで いない 種類は 出さない）。
 * 自分で 足した 札は 最後の 行（足した 順）。
 */
export function skillRows(
  sheet: Pick<SkillSheet, "skills" | "custom">,
  data: SkillsheetData = SKILLSHEET,
): SkillRow[] {
  const rows: SkillRow[] = data.skills.kinds
    .map((k) => ({
      kind: k.id,
      name: k.name,
      items: k.items
        .filter((it) => sheet.skills[k.id]?.[it.id] !== undefined)
        .map((it) => ({ id: it.id, name: it.name, level: sheet.skills[k.id]![it.id]! })),
    }))
    .filter((r) => r.items.length > 0);
  if (sheet.custom.length > 0)
    rows.push({
      kind: CUSTOM_KIND,
      name: data.skills.custom.paperName,
      items: sheet.custom.map((c) => ({ id: c.name, name: c.name, level: c.level })),
    });
  return rows;
}
