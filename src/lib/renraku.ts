/**
 * 先輩に 伝える（panel "tsutaeru"）と、NMチャットで みんなに 知らせる（panel "nmchat" の mode "post:<id>"）の 計算だけ。
 * docs/design/19_案件の構成.md §3。tomy さん 2026-12-15「問題を見つけたらヘンディさんに報告して（しゃべってもしゃべらなくても、
 * レベル考慮）、その後メンバーにNMチャットで連絡するように」。
 *
 * - 判定は 決まり（要る ことば need・あると よい ことば good）で 見る。キーが 無くても 動く。
 * - かな書き・漢字の ゆれ（押して／おして、怪しい／あやしい、メール／めーる）は 読み方の データで そろえて くらべる。
 * - 声で 言った 文（文字起こし）は、区切りや です・ます が 正しく 出ない ので、です・ます を 見ない。
 *   声は 1つの 文の 中に 全部の 部分が 入って いれば よい（順番は 見ない）。
 * - 足りない ときは、上から 見て 最初の ✕を 1つだけ 伝える（△は ✕が 無い ときだけ）。
 * - キーが あれば、決まりで ✕で ない 部分だけ、AI に check の 文で 意味も 見て もらう（shitsumon と 同じ やり方）。
 *   決まりの ✕は AI が どう 答えても ✕の まま。
 */
import { canAskAi } from "@/lib/test-mode";
import { create } from "zustand";
import renrakuJson from "@content/renraku.json";
import type { RenrakuItem, RenrakuTellOnly, RenrakuWay, ShitsumonField } from "@/content/schema";
import { createDecision, type DecisionQuestion } from "@/lib/ai/decisions";
import { FURIGANA } from "@/lib/furigana-index";
import {
  endsPolite,
  shitsumonFixOne,
  shitsumonPassed,
  type ShitsumonItem,
  type ShitsumonJudgeResult,
} from "@/lib/shitsumon";
import { annotateRuby, type FuriganaIndex } from "@/lib/text/furigana";
import { normalizeJa } from "@/lib/voice-check";

export const RENRAKU_ITEMS: readonly RenrakuItem[] = (
  renrakuJson as unknown as { items: RenrakuItem[] }
).items;

export const RENRAKU_WAYS: readonly RenrakuWay[] = ["voice", "kata", "write"];

/** 中身の id から 1つ（知らない id は 1つ目）。 */
export function renrakuItem(id: string): RenrakuItem {
  return RENRAKU_ITEMS.find((x) => x.id === id) ?? RENRAKU_ITEMS[0]!;
}

/** 伝えるだけの もの（生活の ステージの 不動産屋・受付など。チャットは 無い）。 */
export const RENRAKU_TELLS: readonly RenrakuTellOnly[] =
  (renrakuJson as unknown as { tells?: RenrakuTellOnly[] }).tells ?? [];

/** 伝える 画面（panel "tsutaeru"）の 中身。伝えるだけの ものを 先に さがす。 */
export function tellItem(id: string): Pick<RenrakuItem, "id" | "tell"> & { persona?: string } {
  return RENRAKU_TELLS.find((x) => x.id === id) ?? renrakuItem(id);
}

/** NMChat の mode「post:<id>」から 中身の id を 取り出す（post で ない ときは null）。 */
export function postIdOf(mode: string | undefined): string | null {
  if (!mode?.startsWith("post:")) return null;
  return mode.slice(5) || null;
}

/** その 中身で 選べる 伝え方（データの ways。無ければ 3つ。並びは いつも 声・型・書く）。 */
export function waysOf(item: Pick<RenrakuItem, "tell">): RenrakuWay[] {
  const allow = item.tell.ways;
  return RENRAKU_WAYS.filter((w) => !allow || allow.includes(w));
}

// ── くらべる 形 ──

/** 空白を 取り、漢字を 読み方の データで かなに し、カタカナを ひらがなに そろえる。 */
export function kanaKey(text: string, index: FuriganaIndex = FURIGANA): string {
  const plain = text.normalize("NFKC").replace(/\s+/g, "");
  const kana = annotateRuby(plain, index)
    .map((s) => s.reading ?? s.text)
    .join("");
  return normalizeJa(kana);
}

/** 書いた 文に、候補の どれかが 入って いるか（そのままでも、かなに そろえても よい）。 */
export function hasAny(text: string, anyOf: readonly string[]): boolean {
  const raw = normalizeJa(text.normalize("NFKC"));
  const kana = kanaKey(text);
  if (!raw) return false;
  return anyOf.some((w) => {
    const r = normalizeJa(w.normalize("NFKC"));
    const k = kanaKey(w);
    return (r && raw.includes(r)) || (k && kana.includes(k));
  });
}

// ── 判定 ──

export interface RenrakuJudgeOptions {
  /** 声の 文字起こし（です・ます を 見ない）。 */
  spoken?: boolean;
}

/** 「〜ますので。」「〜ですから。」の わけの 文は、「〜ます。」「〜です。」と 同じに 見る。 */
const withoutReason = (text: string) => text.replace(/(ので|から)(?=[。\s]*$)/, "");

/** 1つの 部分の 判定（決まり）。 */
export function judgeRenrakuField(
  text: string,
  field: ShitsumonField,
  opts: RenrakuJudgeOptions = {},
): ShitsumonItem {
  if (!text.trim()) return { status: "missing", fix: field.need[0]!.fix };
  const against = field.ng?.find((n) => hasAny(text, n.anyOf));
  if (against) return { status: "missing", fix: against.fix };
  const lack = field.need.find((n) => !hasAny(text, n.anyOf));
  if (lack) return { status: "missing", fix: lack.fix };
  if (field.polite && !opts.spoken && !endsPolite(withoutReason(text)))
    return { status: "missing", fix: null, impolite: true };
  const soft = field.good?.find((n) => !hasAny(text, n.anyOf));
  if (soft) return { status: "partial", fix: soft.fix };
  return { status: "ok", fix: null };
}

/** 部分ごとに 書いた 文（書く 形・チャット）を 決まりで 見る。 */
export function judgeRenrakuRule(
  texts: Record<string, string>,
  fields: readonly ShitsumonField[],
  opts: RenrakuJudgeOptions = {},
): ShitsumonJudgeResult {
  const items: Record<string, ShitsumonItem> = {};
  for (const f of fields) items[f.id] = judgeRenrakuField(texts[f.id] ?? "", f, opts);
  return { items, passed: shitsumonPassed(items), source: "rule" };
}

/** 声で 言った 1つの 文を、どの 部分にも 入れて 見る（部分は 文の どこに あっても よい）。 */
export function judgeSpokenRule(
  heard: string,
  fields: readonly ShitsumonField[],
): ShitsumonJudgeResult {
  const texts = Object.fromEntries(fields.map((f) => [f.id, heard]));
  return judgeRenrakuRule(texts, fields, { spoken: true });
}

/** 足りない ときに 出す 1つ（上から 見て 最初の ✕。無ければ △）。です・ます の ときは fix が null。 */
export const renrakuFixOne = shitsumonFixOne;

/**
 * キーが あれば AI にも 見て もらう（決まりで ✕で ない 部分だけ）。キーが 無い・失敗した ときは 決まりの まま。
 * texts は 部分ごとの 文（声の ときは、どの 部分にも 同じ 文）。
 */
export async function judgeRenraku(
  apiKey: string,
  context: string,
  fields: readonly ShitsumonField[],
  texts: Record<string, string>,
  opts: RenrakuJudgeOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ShitsumonJudgeResult> {
  const rule = judgeRenrakuRule(texts, fields, opts);
  if (!canAskAi(apiKey)) return rule;
  const asked = fields.filter((f) => rule.items[f.id]?.status !== "missing");
  if (asked.length === 0) return rule;
  const input = opts.spoken
    ? [
        `Situation: ${context}`,
        `The learner said (speech transcript, punctuation may be missing): ${(texts[fields[0]!.id] ?? "").trim() || "(empty)"}`,
      ].join("\n")
    : [
        `Situation: ${context}`,
        "The learner wrote each part in Japanese:",
        ...fields.map((f) => `[${f.id}] ${(texts[f.id] ?? "").trim() || "(empty)"}`),
      ].join("\n");
  const criteria = {
    missing: "Not said, wrong, or rude.",
    partial: "Said, but a part is missing.",
    clear: "Clear, polite and correct. Simple beginner Japanese (JLPT N5) is fine.",
  };
  const questions: Record<string, DecisionQuestion> = {};
  for (const f of asked) questions[f.id] = { type: "choice", instructions: f.check, criteria };
  try {
    const res = await createDecision(apiKey, input, questions, fetchImpl);
    const items: Record<string, ShitsumonItem> = { ...rule.items };
    for (const f of asked) {
      const ans = res.answers[f.id];
      const c = ans?.type === "choice" ? ans.choice : "missing";
      if (c === "clear") continue;
      items[f.id] = { status: c === "partial" ? "partial" : "missing", fix: f.need[0]!.fix };
    }
    return { items, passed: shitsumonPassed(items), source: "ai" };
  } catch {
    return rule;
  }
}

/** 声で 何回 言えなかったら、見本を いっしょに 読む 形に するか。 */
export const VOICE_TRIES_BEFORE_MODEL = 3;

/** 部分ごとの 文を、チャットに 出す 行に する（空の 部分は 出さない）。 */
export function postLines(texts: Record<string, string>, fields: readonly ShitsumonField[]) {
  return fields.map((f) => (texts[f.id] ?? "").trim()).filter(Boolean);
}

/**
 * 伝えた こと・知らせた こと（台本の 次の こまや 3D の 場面が 読む。保存は しない）。
 * 伝え終わると questEvents の「renraku:told-<id>」、知らせ終わると「renraku:posted-<id>」も 出る。
 */
export const useRenraku = create<{
  told: Record<string, { way: RenrakuWay; text: string }>;
  posted: Record<string, string[]>;
}>(() => ({ told: {}, posted: {} }));
