/**
 * チャットで 先輩に 質問する（台本の panel "shitsumon"。docs/design/09_チケットと朝礼.md §12）の 計算だけ。
 * ・ターミナルの 行（どの step で 何が 出て いるか）
 * ・書いた 質問と お礼の 決まりの 判定（欄ごとに ○△✕ と 直す こと 1つ）
 * AI で 見る ときも、キーが 無い・失敗した ときは ここに 切りかえる（src/lib/ai/shitsumon-decision.ts）。
 */
import { create } from "zustand";
import shitsumonJson from "@content/shitsumon.json";
import type { ShitsumonField, ShitsumonSpecTask, ShitsumonTask } from "@/content/schema";

export const SHITSUMON_TASKS = (shitsumonJson as unknown as { tasks: ShitsumonTask[] }).tasks;
/** 仕様書の 質問（ターミナルの ない 形。docs/design/19_案件の構成.md §10-1）。 */
export const SHITSUMON_SPEC_TASKS =
  (shitsumonJson as unknown as { specTasks?: ShitsumonSpecTask[] }).specTasks ?? [];

/** 台本の mode が 仕様書の 質問なら、その 課題（「neon-waribiki」または「neon-waribiki:ask」）。 */
export function specTaskOf(mode: string): ShitsumonSpecTask | undefined {
  const [id] = mode.split(":");
  return SHITSUMON_SPEC_TASKS.find((x) => x.id === id);
}

export type ShitsumonStep = "run" | "fix" | "ask" | "setup" | "thanks";
export const SHITSUMON_STEPS: readonly ShitsumonStep[] = ["run", "fix", "ask", "setup", "thanks"];

/** 台本の mode「id:step」を 分ける（知らない 値は 1つ目の 課題・run）。 */
export function parseShitsumonMode(mode: string): { task: ShitsumonTask; step: ShitsumonStep } {
  const [id, step] = mode.split(":");
  const task = SHITSUMON_TASKS.find((x) => x.id === id) ?? SHITSUMON_TASKS[0]!;
  const s = SHITSUMON_STEPS.find((x) => x === step) ?? "run";
  return { task, step: s };
}

// ── ターミナル ──

export type TermKind = "cmd" | "out" | "error" | "ok";
export interface TermLine {
  kind: TermKind;
  text: string;
}

/** データの 行（頭が ! は エラー、+ は うまく いった）を 色の 種類に 分ける。 */
export function termLines(lines: readonly string[]): TermLine[] {
  return lines.map((l) =>
    l.startsWith("!")
      ? { kind: "error", text: l.slice(1) }
      : l.startsWith("+")
        ? { kind: "ok", text: l.slice(1) }
        : l.startsWith("$ ")
          ? { kind: "cmd", text: l.slice(2) }
          : { kind: "out", text: l },
  );
}

const cmd = (c: string): TermLine => ({ kind: "cmd", text: c });

/**
 * その step を 開いた ときに、もう ターミナルに 出て いる 行（前の step で した こと）。
 * まちがえた コマンドは 残さない（正しい 流れだけ）。
 */
export function termBefore(task: ShitsumonTask, step: ShitsumonStep): TermLine[] {
  const lines: TermLine[] = termLines(task.base);
  if (step === "run") return lines;
  lines.push(cmd(task.run.cmd), ...termLines(task.run.out));
  if (step === "fix") return lines;
  const fixOk = task.fix.options.find((o) => o.ok)!;
  lines.push(cmd(fixOk.cmd), ...termLines(fixOk.out));
  lines.push(cmd(task.run.cmd), ...termLines(task.fix.rerun));
  if (step === "ask" || step === "setup") return lines;
  const setupOk = task.setup.options.find((o) => o.ok)!;
  lines.push(cmd(setupOk.cmd), ...termLines(setupOk.out));
  const thenOk = task.setup.then?.options.find((o) => o.ok);
  if (thenOk) lines.push(cmd(thenOk.cmd), ...termLines(thenOk.out));
  lines.push(cmd(task.run.cmd), ...termLines(task.setup.rerun));
  return lines;
}

/** 貼る ための エラーの 文（質問を 書く ときに 見る、いちばん 新しい エラーの 行）。 */
export function lastError(lines: readonly TermLine[]): string {
  return [...lines].reverse().find((l) => l.kind === "error")?.text ?? "";
}

// ── 書いた 文の 判定 ──

export type ShitsumonStatus = "ok" | "partial" | "missing";

export interface ShitsumonItem {
  status: ShitsumonStatus;
  /** ✕・△の ときの 直す こと（データの fix。です・ます の ときは null で、画面が 決まりの 文を 出す）。 */
  fix: string | null;
  /** です・ます で 終わって いない。 */
  impolite?: boolean;
  /** です・ます で 終わって いない 行（画面に 見せる）。 */
  badLines?: string[];
}

export interface ShitsumonJudgeResult {
  items: Record<string, ShitsumonItem>;
  passed: boolean;
  source: "ai" | "rule";
}

export const SHITSUMON_FIELD_MAX = 200;

/** 全角の 英数字を 半角に、英字を 小文字に、空白を 消す。 */
export function normalize(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

const POLITE_END =
  /(です|ます|ました|ません|ください|下さい|でした|でしょう|ませんか|ですか|ますか|ましょう|します)[かね]?$/;

/** 文に 分ける（「。」「？」「！」と 改行。日本語の 字が 無い 行は 数えない）。 */
function sentencesOf(text: string): string[] {
  return text
    .split(/[。．!！?？\n]+|\.(?![A-Za-z0-9])/)
    .map((x) => x?.trim() ?? "")
    .filter((x) => /[ぁ-んァ-ン一-龯]/.test(x));
}

/**
 * です・ます を 見なくて よい 行（質問を 書く 欄の 「こんにちは。」「ヘンディさん」「エラー：」）。
 * あいさつ・名前だけ・「：」で 終わる 見出し。上級の 1つの 箱で 分けて 書く 学生の 行を 止めない。
 */
function isGreetingLine(x: string): boolean {
  const s = x.replace(/\s+/g, "");
  if (/[：:]$/.test(s)) return true;
  const bare = s.replace(/[、,」』）)]+$/, "");
  if (/^(こんにちは|こんばんは|やあ|どうも)$/.test(bare)) return true;
  return bare.length <= 12 && /(さん|さま|様|先輩|せんぱい)$/.test(bare);
}

/** 「〜ですから。」「〜ますから。」の 理由の 文（です・ますの 文と 同じに 見る。lenient の ときだけ）。 */
const POLITE_KARA = /(?:です|ます|ました|でした|ません)から$/;
const politeEnd = (x: string, lenient: boolean): boolean => {
  const end = x.replace(/[、,\s」』）)]+$/, "");
  return POLITE_END.test(end) || (lenient && POLITE_KARA.test(end));
};

/**
 * 文の おわりが です・ます の 形か（「。」「？」などは 見ない）。複数の 文なら、どれも。
 * lenient: あいさつ・名前だけ・「：」で 終わる 行は 見ない（質問の 欄だけ。ほかの 画面は 今まで どおり）。
 */
export function endsPolite(text: string, lenient = false): boolean {
  const all = sentencesOf(text);
  const sentences = lenient ? all.filter((x) => !isGreetingLine(x)) : all;
  if (sentences.length === 0) return false;
  return sentences.every((x) => politeEnd(x, lenient));
}

/** です・ます で 終わって いない 行（どの 行が 悪いかを 見せる ため。lenient の 見かた）。 */
export function impoliteLines(text: string): string[] {
  return sentencesOf(text).filter((x) => !isGreetingLine(x) && !politeEnd(x, true));
}

/**
 * 数字の 向き（field.bind）。label の すぐ 後ろ（次の label まで・8字 以内）の 数字に wrong が あれば
 * 反対に 書いて いる（「1〜8人」も 見る）。数字が 見つからない label は 見ない。
 */
export function boundWrong(text: string, bind: NonNullable<ShitsumonField["bind"]>): string | null {
  const s = normalize(text);
  // 「10人は チケット、8人は 設計書です」: 区切りごとに 名前が 1つと 数字が あれば、その 区切りの 中だけで 見る
  const parts = s.split(/[、,。]/).map((part) => ({
    nums: part.match(/\d+(?:\.\d+)?/g) ?? [],
    own: bind.filter((b) => b.label.some((l) => part.includes(normalize(l)))),
  }));
  const named = parts.filter((x) => x.own.length > 0);
  if (named.length > 0 && named.every((x) => x.own.length === 1 && x.nums.length > 0)) {
    const wrong = named.find((x) => x.nums.some((n) => x.own[0]!.wrong.map(normalize).includes(n)));
    return wrong ? wrong.own[0]!.fix : null;
  }
  const labels = bind.flatMap((b) => b.label.map(normalize));
  for (const b of bind) {
    for (const lab of b.label.map(normalize)) {
      let from = 0;
      for (;;) {
        const at = s.indexOf(lab, from);
        if (at < 0) break;
        from = at + lab.length;
        let end = Math.min(s.length, from + 8);
        for (const other of labels) {
          const o = s.indexOf(other, from);
          if (o >= 0 && o < end) end = o;
        }
        const nums = s.slice(from, end).match(/\d+(?:\.\d+)?/g) ?? [];
        if (nums.some((n) => b.wrong.map(normalize).includes(n))) return b.fix;
      }
    }
  }
  return null;
}

/** 1つの 欄の 判定（決まり）。 */
export function judgeShitsumonField(text: string, field: ShitsumonField): ShitsumonItem {
  const s = normalize(text);
  if (!s) return { status: "missing", fix: field.need[0]!.fix };
  const has = (any: readonly string[]) => any.some((w) => s.includes(normalize(w)));
  // 1つの 投稿でも、相談の声かけは同じ文で見る。明日の予定や後半の依頼で割り当てない。
  if (field.id === "jikan") {
    const now = text
      .split(/[。.!！?？\n]/)
      .map(normalize)
      .some(
        (part) =>
          !/(明日|あした|あす|明後日|あさって|来週|らいしゅう|来月|らいげつ|今度|こんど|今週|今月|[0-9]+時)/.test(
            part,
          ) &&
          /か$/.test(part) &&
          // 「いただけますか」は、時間をもらう・相談させてもらう依頼に限る。
          (!/(?:いただけ|頂け)/.test(part) ||
            /(?:(?:時間|じかん)(?:を|、)?|(?:相談|質問|話|そうだん|しつもん|はなし)(?:を)?させて)(?:いただけ|頂け)/.test(
              part,
            )) &&
          field.need.every((n) => n.anyOf.some((w) => part.includes(normalize(w)))),
      );
    if (!now) return { status: "missing", fix: field.need[0]!.fix };
  }
  const lack = field.need.find((n) => !has(n.anyOf) || (n.ng && has(n.ng)));
  if (lack) return { status: "missing", fix: lack.fix };
  // 意味が 反対の 言い方（「言いません」など）は、ことばが 入って いても ✕
  const reversed = field.ng?.find((n) => has(n.anyOf));
  if (reversed) return { status: "missing", fix: reversed.fix };
  // 数字の 向きが 反対（チケットと 設計書の 数字を 入れかえて 書いた）
  const swapped = field.bind ? boundWrong(text, field.bind) : null;
  if (swapped) return { status: "missing", fix: swapped };
  if (field.polite && !endsPolite(text, true))
    return { status: "missing", fix: null, impolite: true, badLines: impoliteLines(text) };
  const soft = field.good?.find((n) => !has(n.anyOf));
  if (soft) return { status: "partial", fix: soft.fix };
  return { status: "ok", fix: null };
}

/** 合格の 決まり: ✕が 1つも 無い。 */
export function shitsumonPassed(items: Record<string, ShitsumonItem>): boolean {
  return Object.values(items).every((i) => i.status !== "missing");
}

export function judgeShitsumonRule(
  texts: Record<string, string>,
  fields: readonly ShitsumonField[],
): ShitsumonJudgeResult {
  const items: Record<string, ShitsumonItem> = {};
  for (const f of fields) items[f.id] = judgeShitsumonField(texts[f.id] ?? "", f);
  return { items, passed: shitsumonPassed(items), source: "rule" };
}

/** 不合格の ときに 出す 欄（上から 見て 最初の ✕。無ければ △）。 */
export function shitsumonFixOne(
  res: ShitsumonJudgeResult,
  fields: readonly ShitsumonField[],
): { field: ShitsumonField; item: ShitsumonItem } | null {
  const pick = (st: ShitsumonStatus) => fields.find((f) => res.items[f.id]?.status === st);
  const field = pick("missing") ?? pick("partial");
  return field ? { field, item: res.items[field.id]! } : null;
}

// ── 上級: 1つの 箱に 書いた 質問（docs/design/09_チケットと朝礼.md §12-8） ──

export type ShitsumonFree = NonNullable<ShitsumonTask["ask"]["free"]>;
export type ShitsumonFollow = ShitsumonFree["follows"][number];

/** 1つの 箱の 文を、どの 部分の 欄にも 入れて 見る（5つの 部分は 文の どこに あっても よい）。 */
export function freeTexts(text: string, fields: readonly ShitsumonField[]): Record<string, string> {
  return Object.fromEntries(fields.map((f) => [f.id, text]));
}

/**
 * 上級の 合格: core の 部分に ✕が 無い（声を かける・エラーの 文・お願い。です・ます も ここで 見る）。
 * ほかの 部分（したい こと・試した こと）は ✕でも 送れる。足りない ところは 先輩が 聞き返す。
 */
export function freePassed(res: ShitsumonJudgeResult, free: ShitsumonFree): boolean {
  return free.core.every((id) => res.items[id]?.status !== "missing");
}

/** 不合格の ときに 出す 部分（core の 中で 上から 見て 最初の ✕）。 */
export function freeFixOne(
  res: ShitsumonJudgeResult,
  fields: readonly ShitsumonField[],
  free: ShitsumonFree,
): { field: ShitsumonField; item: ShitsumonItem } | null {
  const field = fields.find(
    (f) => free.core.includes(f.id) && res.items[f.id]?.status === "missing",
  );
  return field ? { field, item: res.items[field.id]! } : null;
}

/**
 * 先輩が 聞き返す 質問を 1つ 選ぶ（いちばん 弱い 部分）。
 * 1. field の ある 候補: その 部分が ✕ → △ の 順（データの 順）。
 * 2. 無ければ、field の ない 候補で、unless の ことばが まだ 質問に 無い もの。
 * 3. それも 無ければ、さいごの 候補。
 */
export function pickFollow(
  res: ShitsumonJudgeResult,
  text: string,
  free: ShitsumonFree,
): ShitsumonFollow {
  const withField = free.follows.filter((f) => f.field);
  for (const st of ["missing", "partial"] as const) {
    const hit = withField.find((f) => res.items[f.field!]?.status === st);
    if (hit) return hit;
  }
  const s = normalize(text);
  const open = free.follows.find(
    (f) => !f.field && !(f.unless ?? []).some((w) => s.includes(normalize(w))),
  );
  return open ?? free.follows[free.follows.length - 1]!;
}

/** 聞き返しへの 答えを 決まりで 見る（要る ことば と です・ます）。 */
export function judgeFollowRule(text: string, follow: ShitsumonFollow): ShitsumonItem {
  const s = normalize(text);
  if (!s) return { status: "missing", fix: follow.need[0]!.fix };
  const lack = follow.need.find((n) => !n.anyOf.some((w) => s.includes(normalize(w))));
  if (lack) return { status: "missing", fix: lack.fix };
  if (!endsPolite(text, true))
    return { status: "missing", fix: null, impolite: true, badLines: impoliteLines(text) };
  return { status: "ok", fix: null };
}

/**
 * 送った 質問と お礼（次の step の チャットの 上に 出す・3D の 画面を 変える）。
 * 保存は しない（ページを 読み直すと、チャットには 決まりの 見本の 形だけが 出る）。
 */
export const useShitsumon = create<{
  question: Record<string, string> | null;
  /** 上級: 先輩の 聞き返しと、学生の 答え（答える 前は answer が null）。 */
  follow: { ask: string; answer: string | null } | null;
  /** 質問に 合わせた 先輩の 返事の 行（content/replies.json）。id は 課題（ちがう 課題の 返事を 出さない）。 */
  reply: { id: string; lines: string[] } | null;
  thanks: string | null;
  /** いま ターミナルが どこまで 進んだか（3D の 画面に 出す）。 */
  screen: "idle" | "error1" | "error2" | "ready";
}>(() => ({ question: null, follow: null, reply: null, thanks: null, screen: "idle" }));
