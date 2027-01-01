import { supabaseClient, useAuth } from "@/lib/auth";
import { FAKE_PROFILE_ID, fakeProgress } from "@/lib/progress-fake";
import {
  changedWords,
  newPending,
  raiseHint,
  sendDelay,
  toPayload,
  type ClassRow,
  type Pending,
} from "@/lib/progress-rules";
import { useGame, type WordNote } from "@/lib/store";
import { usePlay } from "@/stages/play-store";

/**
 * 学生の 進み具合を DB（itquest_progress）に 送る（docs/design/05_先生の画面.md §2）。
 * 学生 1人 × 場面 1つで 1行。文・声は 送らない（数と 言葉の id だけ）。
 *
 * - ログインして いる 人だけ 送る（にせの DB＝window.__fakeProgress が ある ときは それに 書く）。
 * - 節目（場面に 入った・終えた・ことば チェックが 終わった）は すぐ 送る。
 *   その 間（ヒント・不正解・言葉）は 30秒に 1回までに まとめる。ページを 閉じる ときに たまった 分を 送る。
 * - 表・列が まだ DB に 無い ときは 何も 言わずに 送るのを やめる（エラーを 画面に 出さない）。
 *
 * 台本を 進める 仕組み（runner）からは 呼ばない。usePlay と useGame を 見て 集める。
 * ことば チェックの 結果だけは、画面（src/ui/hud/WordCheck.tsx）が reportWordCheck で 知らせる。
 */

/** 表・関数・列が 無い ときの 合図（Postgres・PostgREST）。来たら その 回は もう 送らない。 */
const MISSING = new Set(["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"]);

let started = false;
let disabled = false;
let pending: Pending | null = null;
/** この ページで もう 入った 場面（jump で 入りなおしても 数を 消さない）。 */
const visits = new Map<string, Pending>();
let wordsAtEnter: Record<string, WordNote> = {};
let dirty = false;
let lastSentAt: number | null = null;
let timer: number | null = null;
let sending: Promise<void> = Promise.resolve();

function loggedIn(): boolean {
  const { session, offline } = useAuth.getState();
  return Boolean(fakeProgress()) || (Boolean(session) && !offline);
}

const keyOf = (stageId: string, sectionId: string) => `${stageId}/${sectionId}`;

async function send(p: Pending): Promise<void> {
  if (disabled) return;
  const fake = fakeProgress();
  const row = toPayload(p);
  if (fake) {
    fake.rows.push({ ...row, profile_id: FAKE_PROFILE_ID });
    p.fresh = false;
    return;
  }
  const uid = useAuth.getState().session?.user.id;
  if (!uid) return;
  try {
    const supabase = await supabaseClient();
    const { error, status } = await supabase
      .from("itquest_progress")
      .upsert({ ...row, profile_id: uid }, { onConflict: "profile_id,stage_id,section_id" });
    if (error) {
      if (MISSING.has(error.code) || status === 404) disabled = true;
      return;
    }
    p.fresh = false;
  } catch {
    // つながらない ときは 次の 回に また 送る
    dirty = true;
  }
}

/** いまの 分を すぐ 送る（前の 送信が 終わってから。順番を くずさない）。 */
function flushNow(): Promise<void> {
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
  const p = pending;
  if (!p || !loggedIn() || disabled) return sending;
  dirty = false;
  lastSentAt = Date.now();
  sending = sending.then(() => send(p));
  return sending;
}

/** 間の 送信（30秒に 1回まで）。 */
function flushSoon(): void {
  dirty = true;
  if (timer !== null || !pending) return;
  const wait = sendDelay(lastSentAt, Date.now());
  if (wait === 0) {
    void flushNow();
    return;
  }
  timer = window.setTimeout(() => {
    timer = null;
    if (dirty) void flushNow();
  }, wait);
}

function enter(stageId: string, sectionId: string): void {
  const key = keyOf(stageId, sectionId);
  let p = visits.get(key);
  if (!p) {
    p = newPending(stageId, sectionId);
    visits.set(key, p);
  } else {
    // 同じ ページで 入りなおした（まちがえて 前の 場面へ もどった など）。
    // DB に 始めた 時を 押しなおして もらい、「いま 居る 場面」に 出るように する。数は 消さない。
    p.fresh = true;
    p.finishedAt = null;
  }
  pending = p;
  wordsAtEnter = useGame.getState().words;
  void flushNow();
}

/** 場面を 終えた（1回だけ すぐ 送る）。 */
function finish(stageId: string, sectionId: string): void {
  const p = visits.get(keyOf(stageId, sectionId));
  if (!p || p.finishedAt) return;
  p.finishedAt = new Date().toISOString();
  if (p === pending) {
    void flushNow();
  } else {
    sending = sending.then(() => send(p));
  }
}

/** ことば チェックが 終わった（画面から 知らせる）。不正解の 数も 足す。 */
export function reportWordCheck(ok: number, total: number): void {
  const p = pending;
  if (!p) return;
  p.checkOk = ok;
  p.checkTotal = total;
  p.wrong += Math.max(0, total - ok);
  void flushNow();
}

/** アプリの 起動で 1回 呼ぶ（src/main.tsx）。 */
export function startProgress(): void {
  if (started || typeof window === "undefined") return;
  started = true;

  // にせの DB で 管理者の ふり（テストだけ）
  if (fakeProgress()?.admin) useAuth.setState({ isAdmin: true, ready: true });

  usePlay.subscribe((s, prev) => {
    // 場面が かわった（前の 場面が 後ろなら、前の 場面は 終えた）
    if (s.sectionId && (s.sectionId !== prev.sectionId || s.stageId !== prev.stageId)) {
      if (prev.sectionId && prev.stageId === s.stageId && pending?.stageId === prev.stageId)
        maybeFinishedByMove(prev.sectionId, s.sectionId);
      enter(s.stageId, s.sectionId);
      return;
    }
    if (!pending || pending.stageId !== s.stageId || pending.sectionId !== s.sectionId) return;
    // 「今日は ここまで」で 止まった＝いまの 場面は 終えた
    if (s.lock && !prev.lock) finish(s.stageId, s.sectionId);
    if (s.ended && !prev.ended) finish(s.stageId, s.sectionId);
    if (s.hintLevel !== prev.hintLevel) {
      const next = raiseHint(pending.hintLevel, s.hintLevel);
      if (next !== pending.hintLevel) {
        pending.hintLevel = next;
        flushSoon();
      }
    }
    if (s.verdict && s.verdict !== prev.verdict && !s.verdict.ok) {
      pending.wrong += 1;
      flushSoon();
    }
  });

  useGame.subscribe((s, prev) => {
    const p = pending;
    if (!p) return;
    const done = s.stages[p.stageId]?.done;
    if (done !== prev.stages[p.stageId]?.done && done?.includes(p.sectionId)) {
      finish(p.stageId, p.sectionId);
    }
    if (s.words !== prev.words) {
      const words = changedWords(wordsAtEnter, s.words);
      if (JSON.stringify(words) !== JSON.stringify(p.words)) {
        p.words = { ...p.words, ...words };
        flushSoon();
      }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && dirty) void flushNow();
  });
}

/** 次の 場面へ 進んだ（前へ もどる jump では ない）なら、前の 場面は 終えた。 */
function maybeFinishedByMove(from: string, to: string): void {
  const p = pending;
  if (!p || p.sectionId !== from) return;
  // 場面の id は "s07-gate" の 形。番号で 前後を くらべる（番号が 無い ときは 何も しない）
  const n = (id: string) => Number(/^s(\d+)/.exec(id)?.[1] ?? NaN);
  if (n(to) > n(from)) finish(p.stageId, from);
}

// ── 先生の 画面（クラスの 進み具合を 読む） ──

export type ClassResult = { ok: true; rows: ClassRow[] } | { ok: false };

/** 学校 × 期生の 進み具合（管理者だけ。DB の 関数 itquest_class_progress）。 */
export async function fetchClassProgress(university: string, cohort: number): Promise<ClassResult> {
  const fake = fakeProgress();
  if (fake) return { ok: true, rows: fake.classRows ?? [] };
  if (!useAuth.getState().session) return { ok: false };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase.rpc("itquest_class_progress", {
      p_university: university,
      p_cohort: cohort,
    });
    if (error || !Array.isArray(data)) return { ok: false };
    return { ok: true, rows: data as ClassRow[] };
  } catch {
    return { ok: false };
  }
}
