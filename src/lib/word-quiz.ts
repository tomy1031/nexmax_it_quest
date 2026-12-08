import type { WordEntry } from "@/content/schema";
import { buildOptions, canPair } from "@/lib/word-check";

/**
 * 「ことば テスト」の 問題を 作る（docs/design/07_好奇心と日本の生活.md の 4）。
 * ことばノート（自分の 辞書）に 入って いる ことばだけを 出す。画面に よらない 計算だけ。
 *
 * 出す 順: 「知らない」を 押した ことば → ★が まだの ことば → ★の 付いた ことば（わすれて いないか）。
 * 問題は 2つの 形:
 * - picture: ことばを 見て、合う 絵を 4つから 選ぶ（絵の ある ことばだけ）
 * - word: 絵と やさしい 日本語を 見て、合う ことばを 3つから 選ぶ（ことば チェックと 同じ）
 * どちらも 読む 確認なので 選択式で よい（必ず守るルール3）。
 */

/** 1回の テストの 問題の 数の 上限。 */
export const QUIZ_MAX = 10;
/** テストが できる、ことばノートの ことばの 数の 下限。 */
export const QUIZ_MIN = 3;
/** 絵を 選ぶ 問題の、選ぶ ものの 数。 */
const PICTURES = 4;

export interface QuizQuestion {
  id: string;
  /**
   * picture 絵を 選ぶ／word ことばを 選ぶ／listen 音を 聞いて 選ぶ（選ぶ ものの 見せ方は show）。
   * listen は 声が 出せない 端末では、読む 問題に 置きかえる（asReading）。
   */
  type: "picture" | "word" | "listen";
  /** 選ぶ もの（ことばの id。答えを ふくむ）。 */
  options: string[];
  /** listen の とき、選ぶ ものが 絵（picture）か ことば（word）か。 */
  show?: "picture" | "word";
}

type Notes = Record<string, { ok?: boolean; know?: boolean } | undefined>;

function shuffle<T>(list: T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 出す ことば（id）。「知らない」→ ★が まだ → ★あり の 順に、上限まで。 */
export function pickQuizWords(
  notes: Notes,
  all: WordEntry[],
  rng: () => number = Math.random,
  max: number = QUIZ_MAX,
): string[] {
  const ids = all.map((w) => w.id).filter((id) => notes[id]);
  const rank = (id: string) => (notes[id]?.know === false ? 0 : notes[id]?.ok ? 2 : 1);
  return [0, 1, 2]
    .flatMap((r) =>
      shuffle(
        ids.filter((id) => rank(id) === r),
        rng,
      ),
    )
    .slice(0, max);
}

/** 絵を 選ぶ 問題の 選ぶ もの（絵の ある ことばから）。足りなければ null。 */
function pictureOptions(answer: WordEntry, all: WordEntry[], rng: () => number): string[] | null {
  const picked: WordEntry[] = [];
  for (const w of shuffle(all, rng)) {
    if (picked.length >= PICTURES - 1) break;
    if (w.img && canPair(answer, w) && picked.every((p) => canPair(p, w))) picked.push(w);
  }
  if (picked.length < PICTURES - 1) return null;
  return shuffle([answer.id, ...picked.map((w) => w.id)], rng);
}

/** 1つの ことばの 問題（絵の ある ことばは、半分ほどを 絵を 選ぶ 問題に する）。 */
function questionFor(
  id: string,
  all: WordEntry[],
  rng: () => number,
  listen: boolean,
): QuizQuestion {
  const answer = all.find((w) => w.id === id)!;
  if (answer.img && rng() < 0.5) {
    const options = pictureOptions(answer, all, rng);
    if (options)
      return listen
        ? { id, type: "listen", show: "picture", options }
        : { id, type: "picture", options };
  }
  const options = buildOptions(id, all, rng);
  return listen ? { id, type: "listen", show: "word", options } : { id, type: "word", options };
}

/** ことばの 列から 問題を 作る。listen こ（はじめから 数えず、まぜた あとの 場所で）を 聞く 問題に する。 */
function questionsFor(
  ids: string[],
  all: WordEntry[],
  rng: () => number,
  listen = 0,
): QuizQuestion[] {
  const listenAt = new Set(
    shuffle(
      ids.map((_, i) => i),
      rng,
    ).slice(0, listen),
  );
  return ids.map((id, i) => questionFor(id, all, rng, listenAt.has(i)));
}

/** テストの 問題を 全部 作る（ことばノートの「ことば テスト」。聞く 問題は 入れない）。 */
export function buildQuiz(
  notes: Notes,
  all: WordEntry[],
  rng: () => number = Math.random,
  max: number = QUIZ_MAX,
): QuizQuestion[] {
  // 出す 順は まぜる（「知らない」ばかりが 先に つづかない ように）
  return shuffle(pickQuizWords(notes, all, rng, max), rng).map((id) =>
    questionFor(id, all, rng, false),
  );
}

/** 聞く 問題を 読む 問題に 置きかえる（声が 出せない 端末・音を 消して いる とき）。 */
export function asReading(q: QuizQuestion): QuizQuestion {
  if (q.type !== "listen") return q;
  return { id: q.id, type: q.show === "picture" ? "picture" : "word", options: q.options };
}

// ── 今日の ことば 5問（ステージ選択から 開く。docs/design/07_好奇心と日本の生活.md §6） ──

/** 「今日の ことば」の 問題の 数。 */
export const DAILY_COUNT = 5;

/** 日付（その 端末の 時計）を YYYY-MM-DD に する。 */
export function dateKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 文字から 決まる 乱数（同じ 日は 同じ 5問に なる）。 */
export function seededRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 今日の 5問。日が 変わると 問題が 変わる。1〜2問は 聞く 問題（D2）。
 * first（大きい テストで まちがえた ことば）が あれば、先に 入れる（D4）。
 */
export function buildDailyQuiz(
  notes: Notes,
  all: WordEntry[],
  day: string,
  first: string[] = [],
): QuizQuestion[] {
  const rng = seededRng(day);
  const head = first
    .filter((id) => notes[id] && all.some((w) => w.id === id))
    .slice(0, DAILY_COUNT);
  const rest = pickQuizWords(
    Object.fromEntries(Object.entries(notes).filter(([id]) => !head.includes(id))),
    all,
    rng,
    DAILY_COUNT - head.length,
  );
  const ids = [...head, ...shuffle(rest, rng)];
  const listen = ids.length >= 3 ? 1 + (rng() < 0.5 ? 1 : 0) : 0;
  return questionsFor(ids, all, rng, listen);
}

// ── 1週間に 1回の 大きい テスト（D4） ──

/** 大きい テストの 問題の 数（ことばノートが 少ない ときは、ある 数だけ）。 */
export const WEEKLY_COUNT = 20;
/** 前の 大きい テストから 何日 たつと 出るか。 */
export const WEEKLY_DAYS = 7;

/** 2つの 日付（YYYY-MM-DD）の 間の 日数。 */
export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T12:00:00`).getTime();
  const b = new Date(`${to}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

export interface WeeklyRecord {
  /** 数え始めた 日（前の 大きい テストの 日。まだ して いなければ、はじめて 今日の 5問を 終えた 日）。 */
  since: string;
  /** 前の 大きい テストの 結果（正解の 数・問題の 数）。 */
  ok?: number;
  total?: number;
}

/** 大きい テストが 出て いるか（前から 7日 たった・ことばノートに テストが できる 数 ある）。 */
export function weeklyDue(rec: WeeklyRecord | undefined, today: string, count: number): boolean {
  return Boolean(rec) && count >= QUIZ_MIN && daysBetween(rec!.since, today) >= WEEKLY_DAYS;
}

/** 大きい テストの 問題。ことばノートから 多くて 20問。4〜5問に 1問は 聞く 問題。 */
export function buildWeeklyQuiz(
  notes: Notes,
  all: WordEntry[],
  rng: () => number = Math.random,
): QuizQuestion[] {
  const ids = shuffle(pickQuizWords(notes, all, rng, WEEKLY_COUNT), rng);
  return questionsFor(ids, all, rng, Math.round(ids.length / 5));
}

/** 大きい テストで まちがえた ことば（次の 日の 5問に 先に 入る）。from は テストの 日。 */
export interface RetryRecord {
  from: string;
  ids: string[];
}

/** 今日の 5問に 先に 入れる ことば（テストの 次の 日から。終えるまで 残る）。 */
export function retryFor(rec: RetryRecord | undefined, today: string): string[] {
  return rec && daysBetween(rec.from, today) >= 1 ? rec.ids : [];
}

export interface DailyRecord {
  /** さいごに 終えた 日（YYYY-MM-DD）。 */
  last: string;
  /** つづけた 日数。 */
  streak: number;
}

/** 今日の 5問を 終えた ときの 記録。同じ 日は 変えない。きのうの 次なら つづき、あけば 1日目から。 */
export function nextDaily(prev: DailyRecord | undefined, today: string): DailyRecord {
  if (prev?.last === today) return prev;
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return { last: today, streak: prev?.last === dateKey(d) ? prev.streak + 1 : 1 };
}
