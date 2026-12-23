/**
 * 電話の 上級（台本の panel "dengon"、mode「call:id」。docs/design/09_チケットと朝礼.md §11-7）の 計算だけ。
 * 相手が 伝言を 声で 言い、学生は 言う か 書いて 答える。答えを 決まりで 見る（キーが 無くても 動く）。
 * 声の 聞きとりは「ヘンリー」などに なる ことが あるので、ことばは voice-check の 見かた（言い換え 込み）で 見る。
 */
import { create } from "zustand";
import dengonJson from "@content/dengon.json";
import type { CallYou, DengonCall } from "@/content/schema";
import { digitsOf, kanjiToDigits } from "@/lib/text/digits";
import { matchedGroups, normalizeJa } from "@/lib/voice-check";

export const DENGON_CALLS =
  (dengonJson as unknown as { calls?: DengonCall[] }).calls ?? ([] as DengonCall[]);

/** 台本の mode「call:id」なら その 電話。ちがえば null。 */
export function callOfMode(mode: string): DengonCall | null {
  if (!mode.startsWith("call:")) return null;
  const id = mode.slice(5);
  return DENGON_CALLS.find((c) => c.id === id) ?? DENGON_CALLS[0] ?? null;
}

export interface CallJudge {
  ok: boolean;
  /** だめな ときの 直す こと（1つだけ）。 */
  fix: string | null;
}

/** 自分から かける 電話（§11-8）。3D の 机の メモと、画面の 右の メモに 使う。 */
export const OUT_CALL = DENGON_CALLS.find((c) => c.dial) ?? null;

/** 打った 番号が 合って いるか（ハイフン・空白・全角の ちがいは 見ない）。 */
export function dialOk(typed: string, call: Pick<DengonCall, "callerNo">): boolean {
  return typed.normalize("NFKC").replace(/\D/g, "") === call.callerNo.replace(/\D/g, "");
}

/** 「ネクストメイクの 〇〇です／と 申します」の 〇〇が あるか（名前の 聞きとりは くずれやすいので、中身は 見ない）。 */
export function saysOwnName(text: string): boolean {
  const s = normalizeJa(text);
  const m = /(?:ねくすとめいく|nextmake)の(.{1,20}?)(?:です|と申|ともうし|でございます)/.exec(s);
  return Boolean(m && !/^(?:もの|者|人|ひと|社員|しゃいん|新人)$/.test(m[1]!));
}

/** 学生の 1回分（言った・書いた 文）を 見る。だめな ことば → 数字 → 要る ことば の 順に 見て、最初の 1つを 返す。 */
export function judgeCallTurn(text: string, you: CallYou): CallJudge {
  const said = text.trim();
  if (!said) return { ok: false, fix: you.need?.[0]?.fix ?? you.digits?.fix ?? null };
  for (const ng of you.ng ?? [])
    if (matchedGroups(said, [ng.anyOf]) > 0) return { ok: false, fix: ng.fix };
  if (you.digits) {
    // 説明の「下4桁」は番号の一部ではない。復唱する桁数も含めて確認し、
    // 末尾だけ合う別の番号や、数字が余った番号を正解にしない。
    const d = digitsOf(
      said.normalize("NFKC").replace(/(?:下|最後の?|末尾の?)\s*(?:4|四)\s*(?:桁|けた|つ)/g, ""),
    );
    if (!you.digits.anyOf.includes(d)) return { ok: false, fix: you.digits.fix };
  }
  if (you.count) {
    const s = kanjiToDigits(said).replace(/\s/g, "");
    if (!new RegExp(you.count.re).test(s)) return { ok: false, fix: you.count.fix };
  }
  for (const n of you.need ?? [])
    if (matchedGroups(said, [n.anyOf]) === 0) return { ok: false, fix: n.fix };
  if (you.intro && !saysOwnName(said)) return { ok: false, fix: you.intro.fix };
  return { ok: true, fix: null };
}

/**
 * 字を 見る 前に「もう 一度 聞く」を 押す 回数。これを こえると「字を 見る」が 出る。
 * 字を 見た 回数は ヒントの 段として 記録する（先生の 画面の 💡）。
 */
export const CALL_REPLAYS_BEFORE_TEXT = 2;

/** 電話の 間に 学生が 書いた 自分の メモ（伝言メモの 画面の 左に 出す）。保存は しない。 */
export const useCallNotes = create<{ text: string }>(() => ({ text: "" }));
