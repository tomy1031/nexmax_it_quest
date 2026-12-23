/**
 * 議事録の 決まりの 判定（03_ステージ2.md §9-4。画面を 使わない 計算だけ）。
 * Gemini の キーが ある ときは src/lib/ai/minutes-decision.ts が AI で 見る。無い・失敗した ときは ここ。
 *
 * - 決まった こと: 開いた カードの 事実が 2つ 以上（開いた カードが 1まいなら 1つ）。開いた カードが 無い ときは、どの カードの 事実でも 1つ。
 * - まだ 決まって いない こと: 「写真」・相談中と 言われた こと・半分／開いて いない カードの 言葉の どれか 1つ 以上（名前だけでも ○）。
 * - 次に する こと: 来週・メール・返事・確認・聞く・連絡・待つ の どれか 1つ 以上。
 * - 5字より 短い 欄は ✕。です・ます で 書いて いない 欄は ○に しない（△）。3つとも ○で 合格。
 */
import type { MeetingFile, MinutesFieldId } from "@/content/schema";
import { hit, norm } from "./match";

export type { MinutesFieldId };
export type MinutesStatus = "ok" | "partial" | "missing";
export type MinutesTexts = Record<MinutesFieldId, string>;

export const MINUTES_FIELD_IDS: readonly MinutesFieldId[] = ["decided", "open", "next"];
/** 1つの 欄に 要る 字の 数（句読点・空白は 数えない）。 */
export const MINUTES_MIN = 5;
export const MINUTES_MAX = 200;

/** ミーティングで わかった こと（議事録の 横に 出す メモと、判定に 使う）。 */
export interface MinutesNotes {
  /** 開いた カード（必ず 聞く こと・ボーナス）。 */
  opened: string[];
  /** 半分の カード。 */
  half: string[];
  /** 相談中と 言われた こと（undecided の id）。 */
  undecided: string[];
}

export interface MinutesJudgeResult {
  items: Record<MinutesFieldId, MinutesStatus>;
  /** です・ます で 書いて いない 欄。 */
  impolite: MinutesFieldId[];
  passed: boolean;
  source: "ai" | "rule";
}

const strip = (s: string) => s.replace(/\s+/g, "");
const charCount = (s: string) => [...strip(s).replace(/[。、！？!?,.]/g, "")].length;

/** 5字より 短い（書けて いないと 見る）。 */
export const minutesTooShort = (text: string) => charCount(text) < MINUTES_MIN;

const POLITE_END = /(です|ます|ました|でした|ません|ましょう|ください|ませんでした)[ねよ]?$/;

/** 欄の 文が 全部 です・ます などで 終わって いるか（空の 欄は true）。 */
export function minutesPolite(text: string): boolean {
  const sentences = strip(text)
    .split(/[。！？!?\n]/)
    .map((x) => x.replace(/[」）)]+$/, ""))
    .filter((x) => x.length > 0);
  return sentences.every((x) => POLITE_END.test(x));
}

const has = (text: string, words: readonly string[]) => {
  const h = norm(text);
  return words.some((w) => hit(h, w));
};

const factClauses = (text: string) =>
  strip(text)
    .split(/[。！？!?\n]/)
    .filter(Boolean);
const DENIES_FACT =
  /(?:では|でも|じゃ)(?:ありません|ない|なかった)|ちがいます|違います|未定|決まっていません|決まってない/;
const OPEN_FACT =
  /まだ|未定|みてい|相談中|そうだんちゅう|決まっていない|きまっていない|決まっていません|きまっていません/;
const SAYS_DECIDED =
  /決まりました|きまりました|決定しました|けっていしました|決定済み|決めました|きめました/;
const NO_ACTION =
  /(?:連絡|れんらく|確認|かくにん|相談|そうだん|返信|へんしん)(?:は|を)?(?:しません|しない)|(?:待た|また|聞か|きか|送ら|おくら)(?:ない|ません)|送りません|おくりません|何もしません|なにもしません/;

/** 反対の 意味を、単語が 入って いる だけで 正解に しない。 */
export function rejectsMinutesFact(id: MinutesFieldId, text: string): boolean {
  const clauses = factClauses(text);
  if (id === "decided") return clauses.length > 0 && clauses.every((s) => DENIES_FACT.test(s));
  if (id === "open") return clauses.some((s) => SAYS_DECIDED.test(s) && !OPEN_FACT.test(s));
  return clauses.some((s) => NO_ACTION.test(s));
}

/** 議事録の 決まり（上級は adv の 中、受託の 要件定義は minutes。無ければ undefined）。 */
export const minutesOf = (m: MeetingFile) => m.minutes ?? m.adv?.minutes;

/** 決まった ことに 書けた 事実の 数（カードごとに 数える）と、要る 数。 */
export function decidedFacts(
  m: MeetingFile,
  text: string,
  notes: MinutesNotes,
): { count: number; need: number } {
  const facts = minutesOf(m)?.facts ?? {};
  const openedMust = m.cards.filter((c) => notes.opened.includes(c.id)).map((c) => c.id);
  // ボーナスの カードは、事実の 言葉が ある ときだけ いつでも 数える（受託の 要件定義）
  openedMust.push(...m.bonus.filter((c) => facts[c.id]).map((c) => c.id));
  const pool = openedMust.length > 0 ? openedMust : m.cards.map((c) => c.id);
  const clauses = factClauses(text).filter((s) => !DENIES_FACT.test(s));
  const count = pool.filter((id) => clauses.some((s) => has(s, facts[id] ?? []))).length;
  const need = openedMust.length >= 2 ? 2 : 1;
  return { count, need };
}

/** まだ 決まって いない ことの 言葉（写真・相談中・相談中と 言われた こと・半分／開いて いない カード）。 */
export function openWords(m: MeetingFile, notes: MinutesNotes): string[] {
  const mn = minutesOf(m);
  if (!mn) return [];
  const fromUndecided = m.undecided
    .filter((u) => notes.undecided.includes(u.id))
    .flatMap((u) => u.keywords);
  const fromCards = m.cards
    .filter((c) => !notes.opened.includes(c.id))
    .flatMap((c) => mn.cardWords[c.id] ?? []);
  return [...mn.openWords, ...fromUndecided, ...fromCards];
}

/** 欄ごとの 中身だけの 判定（です・ます は 見ない）。 */
export function judgeMinutesItems(
  m: MeetingFile,
  texts: MinutesTexts,
  notes: MinutesNotes,
): Record<MinutesFieldId, MinutesStatus> {
  const mn = minutesOf(m);
  const out: Record<MinutesFieldId, MinutesStatus> = {
    decided: "missing",
    open: "missing",
    next: "missing",
  };
  if (!mn) return out;
  for (const id of MINUTES_FIELD_IDS) {
    const text = texts[id] ?? "";
    if (minutesTooShort(text) || rejectsMinutesFact(id, text)) continue;
    if (id === "decided") {
      const { count, need } = decidedFacts(m, text, notes);
      out[id] = count >= need ? "ok" : count >= 1 ? "partial" : "missing";
    } else if (id === "open") {
      // 欄の 名前が もう「まだ 決まって いない こと」なので、名前だけ（「写真です。」）でも ○
      // （「決まりました」「〜では ありません」は rejectsMinutesFact・DENIES_FACT で 止める）
      const words = openWords(m, notes);
      const open = (s: string) => OPEN_FACT.test(s) || has(s, mn.openAlso ?? []);
      out[id] = factClauses(text).some((s) => has(s, words) && (open(s) || !DENIES_FACT.test(s)))
        ? "ok"
        : "partial";
    } else {
      // 次に する ことを いくつか 書く 議事録（nextNeed）は、文ごとに 数える
      const n = factClauses(text).filter((s) => has(s, mn.nextWords)).length;
      out[id] = n >= (mn.nextNeed ?? 1) ? "ok" : "partial";
    }
  }
  return out;
}

/** です・ます で 書いて いない 欄は ○に しない。3つとも ○で 合格。 */
export function finishMinutes(
  items: Record<MinutesFieldId, MinutesStatus>,
  texts: MinutesTexts,
  source: "ai" | "rule",
): MinutesJudgeResult {
  const out = { ...items };
  const impolite: MinutesFieldId[] = [];
  for (const id of MINUTES_FIELD_IDS) {
    // 中身が ○の 欄だけ、です・ます を 見る（中身が 足りない ときは 中身の 直し方を 先に 出す）
    if (out[id] !== "ok") continue;
    if (!minutesPolite(texts[id] ?? "")) {
      impolite.push(id);
      out[id] = "partial";
    }
  }
  const passed = MINUTES_FIELD_IDS.every((id) => out[id] === "ok");
  return { items: out, impolite, passed, source };
}

export function judgeMinutesRule(
  m: MeetingFile,
  texts: MinutesTexts,
  notes: MinutesNotes,
): MinutesJudgeResult {
  return finishMinutes(judgeMinutesItems(m, texts, notes), texts, "rule");
}

/** 欄の 次に する こと（○なら null）。 */
export function minutesFix(
  m: MeetingFile,
  r: MinutesJudgeResult,
  id: MinutesFieldId,
): string | null {
  const mn = minutesOf(m);
  if (!mn) return null;
  const st = r.items[id];
  if (st === "ok") return null;
  if (st === "partial" && r.impolite.includes(id)) return mn.politeFix;
  const f = mn.fields.find((x) => x.id === id);
  return f ? f.fix[st] : null;
}

/** メモ「Aobaの 議事録」の 文（欄の 名前と 書いた 文）。 */
export function minutesMemo(m: MeetingFile, texts: MinutesTexts): string {
  const mn = minutesOf(m);
  if (!mn) return "";
  return mn.fields.map((f) => `${f.label}: ${texts[f.id].trim()}`).join(" / ");
}
