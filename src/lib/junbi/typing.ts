import { ROMAJI_SPELLINGS } from "@/lib/text/romaji";

/**
 * ローマ字の 練習の 計算（docs/design/36_パソコンの準備.md §4）。画面を 使わない。
 *
 * 決まった 言葉を 打つ とき、「いま 打った 字」に 合う 打ち方を 1つ 決めて、つぎに 押す キーを 教える。
 * し = shi / si、つ = tsu / tu の ように、打ち方が いくつ あっても、どれでも 正しい。
 */

export interface TypingStep {
  /** この かなの 打ち方（「きゃ」は 2字で 1つ）。 */
  spell: string;
  kana: string;
}

/** 先に 見せる 打ち方（学校で 習う 形）。 */
const PREFER = new Set("shi chi tsu fu ji sha shu sho cha chu cho ja ju jo nn wo wa".split(" "));
const costOf = (spell: string) =>
  PREFER.has(spell)
    ? 1
    : spell.length + (/^[xlqv]/.test(spell) || /^c(?!h)/.test(spell) ? 6 : 0) + 0.5;

const VOWEL = /^[aiueo]/;

/** カタカナ → ひらがな。空白は 打たない。 */
export function typingKana(text: string): string {
  return text
    .replace(/[\s\u3000]/g, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

interface Plan {
  steps: TypingStep[];
  cost: number;
}

/** kana の i 番目から 後ろを、raw で 始まる 打ち方で 打つ 道（いちばん やさしい もの）。無ければ null。 */
function plan(
  kana: string,
  i: number,
  raw: string,
  first: string | null,
  memo: Map<string, Plan | null>,
): Plan | null {
  if (i >= kana.length) return raw === "" ? { steps: [], cost: 0 } : null;
  const id = `${i}|${raw}|${first ?? ""}`;
  const hit = memo.get(id);
  if (hit !== undefined) return hit;
  let best: Plan | null = null;
  const consider = (step: TypingStep, rest: Plan | null, cost: number) => {
    if (!rest) return;
    if (best && best.cost <= cost + rest.cost) return;
    best = { steps: [step, ...rest.steps], cost: cost + rest.cost };
  };
  /** この 打ち方で 始められるか（raw の 残りと 合うか）。合えば 残りの raw。 */
  const after = (spell: string): string | null => {
    if (first && spell[0] !== first) return null;
    if (raw.startsWith(spell)) return raw.slice(spell.length);
    return spell.startsWith(raw) ? "" : null;
  };
  for (const len of [2, 1]) {
    const part = kana.slice(i, i + len);
    if (part.length < len) continue;
    for (const spell of ROMAJI_SPELLINGS.get(part) ?? []) {
      const rest = after(spell);
      if (rest === null) continue;
      consider({ spell, kana: part }, plan(kana, i + len, rest, null, memo), costOf(spell));
    }
  }
  const c = kana[i]!;
  if (/ん/.test(c)) {
    for (const spell of ["nn", "n'"]) {
      const rest = after(spell);
      if (rest !== null)
        consider({ spell, kana: c }, plan(kana, i + 1, rest, null, memo), costOf(spell));
    }
    // 子音の 前だけは n 1つでも よい
    const rest = after("n");
    if (rest !== null && raw.length > 0 && i + 1 < kana.length) {
      const next = plan(kana, i + 1, rest, null, memo);
      const head = next?.steps[0]?.spell ?? "";
      if (next && !VOWEL.test(head) && !/^[ny]/.test(head))
        consider({ spell: "n", kana: c }, next, 2);
    }
  }
  if (/っ/.test(c) && i + 1 < kana.length) {
    for (const d of "kstcpgzjdbfhmrw") {
      const rest = after(d);
      if (rest === null) continue;
      consider({ spell: d, kana: c }, plan(kana, i + 1, rest, d, memo), 1);
    }
  }
  memo.set(id, best);
  return best;
}

/** raw まで 打った ときの 道。raw が もう まちがって いれば null。 */
export function typingSteps(text: string, raw: string): TypingStep[] | null {
  return plan(typingKana(text), 0, raw, null, new Map())?.steps ?? null;
}

export interface TypingView {
  /** 打ち方の 全部（見本）。 */
  guide: string;
  /** つぎに 押す キー。おわったら null。 */
  next: string | null;
  /** 打ち終わった かなの 数。 */
  kanaDone: number;
  done: boolean;
}

/** いまの ようす（raw は 正しい 字だけが 入って いる 前提）。 */
export function typingView(text: string, raw: string): TypingView {
  const steps = typingSteps(text, raw) ?? [];
  const guide = steps.map((s) => s.spell).join("");
  let at = 0;
  let kanaDone = 0;
  for (const s of steps) {
    at += s.spell.length;
    if (at > raw.length) break;
    kanaDone += s.kana.length;
  }
  return { guide, next: guide[raw.length] ?? null, kanaDone, done: guide.length === raw.length };
}

/** この キーを 足しても 正しいか。 */
export const acceptsKey = (text: string, raw: string, key: string) =>
  typingSteps(text, raw + key) !== null;
