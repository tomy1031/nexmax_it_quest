import { supabaseClient, useAuth } from "@/lib/auth";
import {
  ANSWER_BATCH,
  ANSWER_QUEUE_MAX,
  ANSWER_SEND_GAP_MS,
  FREE_PREFIX,
  nextTry,
  toAnswerPayload,
  type AnswerInput,
  type AnswerPayload,
} from "@/lib/answers-rules";
import { FAKE_PROFILE_ID, fakeProgress } from "@/lib/progress-fake";
import { recordStageResult } from "@/lib/stage-stars";
import { usePlay } from "@/stages/play-store";

/**
 * 学生の 答えを DB（itquest_answers）に 送る（docs/design/05_先生の画面.md §7）。
 * 先生が「どの 問題で・どんな 答えが 多いか」を 見て、授業の 方針を 決める ために 使う（tomy さん 2026-12-11）。
 *
 * - 画面の 部品は、答えを 判定した 所で logAnswer を 呼ぶだけ（送る・ためる・止めるは ここが 決める）。
 * - ログインして いる 人だけ 送る（にせの DB＝window.__fakeProgress が ある ときは それに 書く）。
 * - 10秒に 1回、または 20こ たまったら まとめて 送る。場面が かわった・ステージが 終わった・ページを 閉じる ときにも 送る。
 * - 表が まだ DB に 無い・サーバーが 止まって いる ときは、何も 言わずに やめる（エラーを 画面に 出さない。遊ぶのは 止めない）。
 * - 送るのは 文字だけ。**声（音）は 送らない。**
 */

/** 表が 無い ときの 合図（Postgres・PostgREST）。来たら その ページでは もう 送らない。 */
const MISSING_TABLE = new Set(["42P01", "PGRST205"]);
/** 列が 無い ときの 合図（used_en_hint が まだ DB に 無い 場合）。 */
const MISSING_COL = new Set(["42703", "PGRST204"]);

let started = false;
let disabled = false;
let hasHintCol = true;
let queue: AnswerPayload[] = [];
const tries = new Map<string, number>();
let timer: number | null = null;
let sending: Promise<void> = Promise.resolve();

function loggedIn(): boolean {
  const { session, offline } = useAuth.getState();
  // ネットの 無い 所での 確かめ（管理者）は 記録しない（学生の 記録に まざらない）
  return Boolean(fakeProgress()) || (Boolean(session) && !offline);
}

/** さいごに 出た 答え（確かめる ときの メモに 付ける。docs/design/35_オフラインの確認.md §4）。 */
let last: Pick<AnswerInput, "itemId" | "label" | "answer" | "result"> | null = null;
export const lastAnswer = () => last;

function stripHint(row: AnswerPayload): Omit<AnswerPayload, "used_en_hint"> {
  const { used_en_hint: _unused, ...rest } = row;
  void _unused;
  return rest;
}

async function send(rows: AnswerPayload[]): Promise<void> {
  if (disabled || rows.length === 0) return;
  const fake = fakeProgress();
  if (fake) {
    fake.answers ??= [];
    fake.answers.push(...rows.map((r) => ({ ...r, profile_id: FAKE_PROFILE_ID })));
    return;
  }
  const uid = useAuth.getState().session?.user.id;
  if (!uid) return;
  try {
    const supabase = await supabaseClient();
    const toInsert = rows.map((r) => ({
      ...(hasHintCol ? r : stripHint(r)),
      profile_id: uid,
    }));
    const { error, status } = await supabase.from("itquest_answers").insert(toInsert);
    if (error && MISSING_COL.has(error.code) && hasHintCol) {
      // used_en_hint 列が 未適用の DB では 列を 除いて 送り直す
      hasHintCol = false;
      const retry = await supabase
        .from("itquest_answers")
        .insert(rows.map((r) => ({ ...stripHint(r), profile_id: uid })));
      if (retry.error && (MISSING_TABLE.has(retry.error.code) || retry.status === 404)) {
        disabled = true;
      }
      return;
    }
    if (error && (MISSING_TABLE.has(error.code) || status === 404)) disabled = true;
    // ほかの エラー（決まりに 合わない 行など）は、その 分を 捨てる。同じ 行を 何度も 送らない。
  } catch {
    // つながらない ときは 次の 回に もう一度 送る（ためすぎない）
    queue = [...rows, ...queue].slice(0, ANSWER_QUEUE_MAX);
  }
}

/** たまった 分を すぐ 送る（前の 送信が 終わってから。順番を くずさない）。 */
export function flushAnswers(): Promise<void> {
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
  if (queue.length === 0 || disabled || !loggedIn()) return sending;
  const rows = queue;
  queue = [];
  sending = sending.then(() => send(rows));
  return sending;
}

/**
 * 学生が 1回 答えた ことを 知らせる。判定が 出た 所で 呼ぶ（1回の 答えに 1回。画面を 描きなおす たびに 呼ばない）。
 * ログインして いない ときは 何も しない。失敗しても 何も 投げない（遊ぶのを 止めない）。
 */
export function logAnswer(a: AnswerInput): void {
  try {
    if (typeof window === "undefined") return;
    last = { itemId: a.itemId, label: a.label, answer: a.answer, result: a.result };
    rememberMine(a);
    const play = usePlay.getState();
    const where = a.where ?? { stageId: play.stageId, sectionId: play.sectionId };
    if (!a.itemId.startsWith(FREE_PREFIX) && where.stageId) {
      recordStageResult(where.stageId, a.result);
    }
    if (disabled || !loggedIn()) return;
    const key = `${where.stageId}/${where.sectionId}/${a.itemId}`;
    const row = toAnswerPayload(a, where, nextTry(tries, key));
    if (!row) return;
    if (queue.length >= ANSWER_QUEUE_MAX) queue.shift();
    queue.push(row);
    if (queue.length >= ANSWER_BATCH) {
      void flushAnswers();
      return;
    }
    timer ??= window.setTimeout(() => {
      timer = null;
      void flushAnswers();
    }, ANSWER_SEND_GAP_MS);
  } catch {
    // 記録の 失敗で 遊ぶのを 止めない
  }
}

/** 正解の ない 入力を 知らせる（先生の 画面では「判定なし」。正解の 割合に 数えない）。 */
export function logInput(a: Omit<AnswerInput, "result" | "judge">): void {
  logAnswer({ ...a, itemId: `${FREE_PREFIX}${a.itemId}`, result: "ok" });
}

/** アプリの 起動で 1回 呼ぶ（src/main.tsx）。 */
export function startAnswers(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  usePlay.subscribe((s, prev) => {
    // 場面が かわった・ステージが 終わった ときは、たまった 分を 送る（先生の 画面に 早く 出す）
    if (s.sectionId !== prev.sectionId || s.stageId !== prev.stageId || (s.ended && !prev.ended)) {
      void flushAnswers();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushAnswers();
  });
}

// ── 自分が 書いた 文を 端末にも 残す（あとの ステージで「前に 書いた 文」を 出す。docs/design/19_案件の構成.md §5-2） ──

const MINE_KEY = "nexmax-it-quest:my-answers";
/** 残す 数（古い 物から 消す）。 */
const MINE_MAX = 150;
const MINE_TEXT_MAX = 400;

/** 端末に 残した 1つの 答え（a = 書いた 文・話した 文字。ok = 合格した 文か）。 */
export interface MineEntry {
  a: string;
  ok: boolean;
  at: string;
}

/** 端末に 残した 自分の 答え（itemId → 答え）。読めない ときは 空。 */
export function readMine(): Record<string, MineEntry> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(MINE_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    return v && typeof v === "object" ? (v as Record<string, MineEntry>) : {};
  } catch {
    return {};
  }
}

/** 書いた 文・話した 文字だけ 残す（ログインして いなくても。端末の 外には 送らない）。合格した 文を 不合格の 文で 消さない。 */
function rememberMine(a: AnswerInput): void {
  if (a.kind !== "write" && a.kind !== "speak") return;
  const text = a.answer.trim().slice(0, MINE_TEXT_MAX);
  if (!text) return;
  const ok = a.result === "ok";
  const map = readMine();
  if (map[a.itemId]?.ok && !ok) return;
  map[a.itemId] = { a: text, ok, at: new Date().toISOString() };
  const keys = Object.keys(map);
  if (keys.length > MINE_MAX)
    keys
      .sort((x, y) => (map[x]!.at < map[y]!.at ? -1 : 1))
      .slice(0, keys.length - MINE_MAX)
      .forEach((k) => delete map[k]);
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(map));
  } catch {
    // 入らない ときは 残さない（遊ぶのを 止めない）
  }
}

/**
 * DB に 送った 自分の 答えを 読む（ログインして いる 人だけ。本人は 自分の 行を 読める）。
 * 合格した 文を 先に、同じ なら 新しい 物を 使う。読めない・おそい（4秒）ときは 空。
 */
export async function fetchMine(ids: readonly string[]): Promise<Record<string, MineEntry>> {
  if (typeof window === "undefined" || ids.length === 0) return {};
  const pick = (rows: { item_id: string; answer: string; result: string; at: string }[]) => {
    const out: Record<string, MineEntry> = {};
    for (const r of rows) {
      if (!ids.includes(r.item_id) || !r.answer.trim()) continue;
      const ok = r.result === "ok";
      const old = out[r.item_id];
      if (!old || (ok && !old.ok) || (ok === old.ok && r.at > old.at))
        out[r.item_id] = { a: r.answer.trim(), ok, at: r.at };
    }
    return out;
  };
  const fake = fakeProgress();
  if (fake)
    return pick((fake.answers ?? []).map((r, i) => ({ ...r, at: String(i).padStart(6, "0") })));
  const uid = useAuth.getState().session?.user.id;
  if (!uid) return {};
  const read = (async () => {
    try {
      const supabase = await supabaseClient();
      const { data, error } = await supabase
        .from("itquest_answers")
        .select("item_id, answer, result, created_at")
        .eq("profile_id", uid)
        .in("item_id", [...ids])
        .order("created_at", { ascending: false })
        .limit(200);
      if (error || !data) return {};
      return pick(
        (data as { item_id: string; answer: string; result: string; created_at: string }[]).map(
          (r) => ({ ...r, at: r.created_at }),
        ),
      );
    } catch {
      return {};
    }
  })();
  const late = new Promise<Record<string, MineEntry>>((res) =>
    window.setTimeout(() => res({}), 4000),
  );
  return Promise.race([read, late]);
}
