/**
 * 進み具合（先生の画面）の 計算だけを 置く所（DB にも 画面にも さわらない。単体テストで 確かめる）。
 * docs/design/05_先生の画面.md。送る 仕組みは src/lib/progress.ts、表の 画面は src/app/admin/。
 */

import { withSplitSections } from "@/lib/section-splits";

/** 間の 送信（ヒント・不正解・言葉）は 30秒に 1回まで。 */
export const SEND_GAP_MS = 30_000;
/** ヒントの 段の いちばん 上（runner の HINT_AFTER の 数）。 */
export const MAX_HINT = 3;
/** 「止まって いる 人」に 出す 時間（いまの 場面に 入ってから）。 */
export const STUCK_MS = 5 * 60_000;
/** 「つまずいた 言葉」に 数える 段（3 やさしい 日本語・4 英語まで 見た）。 */
export const HARD_WORD_LEVEL = 3;
/** 1行に 入れる 言葉の 数の 上限（DB の words は 4000 バイトまで）。 */
export const MAX_WORDS = 60;

/** 学生の 端末で ためて いる、いまの 場面の 分。 */
export interface Pending {
  stageId: string;
  sectionId: string;
  hintLevel: number;
  wrong: number;
  /** この 場面の 間に 段が 上がった 言葉（id → 段 1〜4）。 */
  words: Record<string, number>;
  checkOk: number | null;
  checkTotal: number | null;
  /** 終えた 時（ISO）。終えて いなければ null。 */
  finishedAt: string | null;
  /** この ページで はじめて 入った（DB に 始めた 時を 押しなおして もらう）。 */
  fresh: boolean;
}

/** DB に 送る 1行（itquest_progress。profile_id は 送る 所で 足す）。 */
export interface ProgressPayload {
  stage_id: string;
  section_id: string;
  hint_level: number;
  wrong: number;
  words: Record<string, number>;
  check_ok: number | null;
  check_total: number | null;
  finished_at: string | null;
  /** null を 送ると、DB が 始めた 時を いまに する（場面に 入りなおした とき）。 */
  started_at?: null;
}

export function newPending(stageId: string, sectionId: string): Pending {
  return {
    stageId,
    sectionId,
    hintLevel: 0,
    wrong: 0,
    words: {},
    checkOk: null,
    checkTotal: null,
    finishedAt: null,
    fresh: true,
  };
}

const clampInt = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : 0)));

/** ヒントの 段は 上がるだけ（新しい「いま する こと」で 0 に もどっても、行の 段は 下げない）。 */
export function raiseHint(prev: number, next: number): number {
  return Math.max(clampInt(prev, 0, MAX_HINT), clampInt(next, 0, MAX_HINT));
}

/**
 * この 場面の 間に 段が 上がった 言葉だけを 出す（場面に 入った ときの ことばノートと くらべる）。
 * 段 0（予告・チェックで ノートに 入った だけ）は 入れない。
 */
export function changedWords(
  before: Record<string, { level: number }>,
  after: Record<string, { level: number }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, note] of Object.entries(after)) {
    const level = clampInt(note.level, 0, 4);
    if (level >= 1 && level > (before[id]?.level ?? 0)) out[id] = level;
  }
  return limitWords(out);
}

/** 言葉は 段の 深い 順に MAX_WORDS まで。 */
export function limitWords(words: Record<string, number>): Record<string, number> {
  const entries = Object.entries(words);
  if (entries.length <= MAX_WORDS) return words;
  return Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, MAX_WORDS));
}

/** 間の 送信を いま して よいか。よくなければ、何ミリ秒 待てば よいか。 */
export function sendDelay(lastSentAt: number | null, now: number, gap = SEND_GAP_MS): number {
  if (lastSentAt === null) return 0;
  return Math.max(0, lastSentAt + gap - now);
}

export function toPayload(p: Pending): ProgressPayload {
  const row: ProgressPayload = {
    stage_id: p.stageId,
    section_id: p.sectionId,
    hint_level: clampInt(p.hintLevel, 0, MAX_HINT),
    wrong: clampInt(p.wrong, 0, 999),
    words: limitWords(p.words),
    check_ok: p.checkOk === null ? null : clampInt(p.checkOk, 0, 9),
    check_total: p.checkTotal === null ? null : clampInt(p.checkTotal, 0, 9),
    finished_at: p.finishedAt,
  };
  if (p.fresh) row.started_at = null;
  return row;
}

// ── 今日は ここまで ──

/** ステージの 並びと 隠す ステージの キー（src/app/stage-order.ts の stageLayoutOf）。値は 保存の id を「.」で つなぐ。 */
const LAYOUT_KEY = /^(?:hidden-stages|order-[a-z0-9]{1,30})$/;

/** DB の open_until を 決まった 形（ステージ id → 場面 id）に そろえる。変な 値は 捨てる。 */
export function cleanOpenUntil(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, s] of Object.entries(v as Record<string, unknown>)) {
    if (typeof s !== "string" || !/^[a-z0-9-]{1,40}$/.test(k)) continue;
    if ((LAYOUT_KEY.test(k) ? /^[a-z0-9.-]{1,900}$/ : /^[a-z0-9-]{1,60}$/).test(s)) out[k] = s;
  }
  return out;
}

/**
 * その 場面に 入るのを 止めるか。open_until の 場面より 後ろの 場面だけ 止める。
 * ステージに 設定が 無い・場面の id が 台本に 無い ときは 止めない（遊べなく なるのを さける）。
 */
export function isLocked(
  sectionIds: readonly string[],
  stageId: string,
  sectionId: string,
  openUntil: Record<string, string> | null,
): boolean {
  const until = openUntil?.[stageId];
  if (!until) return false;
  const limit = sectionIds.indexOf(until);
  const at = sectionIds.indexOf(sectionId);
  if (limit < 0 || at < 0) return false;
  return at > limit;
}

// ── 先生の 画面の 表 ──

/** DB の 関数 itquest_class_progress() が 返す 1行（進み具合の 無い 学生は stage_id などが null）。 */
export interface ClassRow {
  profile_id: string;
  display_name: string | null;
  stage_id: string | null;
  section_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  hint_level: number | null;
  wrong: number | null;
  words: Record<string, number> | null;
  check_ok: number | null;
  check_total: number | null;
  updated_at: string | null;
}

export interface Cell {
  state: "none" | "doing" | "done";
  hint: number;
  wrong: number;
  checkOk: number | null;
  checkTotal: number | null;
  /** その 学生が いま 居る 場面。 */
  current: boolean;
}

export interface StudentLine {
  id: string;
  name: string;
  cells: Record<string, Cell>;
  /** いま 居る 場面（どの ステージでも）。居ない（終えた・まだ）ときは null。 */
  current: { stageId: string; sectionId: string; startedAt: string } | null;
}

const EMPTY: Cell = {
  state: "none",
  hint: 0,
  wrong: 0,
  checkOk: null,
  checkTotal: null,
  current: false,
};

const time = (s: string | null) => (s ? Date.parse(s) || 0 : 0);

/**
 * いま 居る 場面: いちばん 新しく 更新された 行が、終えて いない（または 終えた あとに 入りなおした）なら その 場面。
 * いちばん 新しい 行が 終えた 行なら、次の 場面に まだ 入って いない（「今日は ここまで」で 待って いる など）。
 */
export function currentOf(
  rows: readonly ClassRow[],
): { stageId: string; sectionId: string; startedAt: string } | null {
  let latest: ClassRow | null = null;
  for (const r of rows) {
    if (!r.stage_id || !r.section_id || !r.started_at) continue;
    if (!latest || time(r.updated_at) > time(latest.updated_at)) latest = r;
  }
  if (!latest?.stage_id || !latest.section_id || !latest.started_at) return null;
  const done = latest.finished_at !== null && time(latest.finished_at) >= time(latest.started_at);
  if (done) return null;
  return { stageId: latest.stage_id, sectionId: latest.section_id, startedAt: latest.started_at };
}

/** 学生ごとの 行に まとめる（DB の 順＝登録の 順の まま）。 */
export function groupStudents(
  rows: readonly ClassRow[],
): { id: string; name: string; rows: ClassRow[] }[] {
  const map = new Map<string, { id: string; name: string; rows: ClassRow[] }>();
  for (const r of rows) {
    let s = map.get(r.profile_id);
    if (!s) {
      s = { id: r.profile_id, name: (r.display_name ?? "").trim() || "?", rows: [] };
      map.set(r.profile_id, s);
    }
    if (r.stage_id && r.section_id) s.rows.push(r);
  }
  return [...map.values()];
}

/** 表を 作る（行＝学生、列＝その ステージの 場面）。 */
export function buildClassTable(
  rows: readonly ClassRow[],
  stageId: string,
  sectionIds: readonly string[],
): StudentLine[] {
  return groupStudents(rows).map((s) => {
    const current = currentOf(s.rows);
    const cells: Record<string, Cell> = {};
    const mine = s.rows.filter((x) => x.stage_id === stageId);
    const finished = withSplitSections(
      stageId,
      mine.filter((x) => x.finished_at).map((x) => x.section_id!),
      mine.map((x) => x.section_id!),
    );
    for (const id of sectionIds) {
      const r = s.rows.find((x) => x.stage_id === stageId && x.section_id === id);
      cells[id] = r
        ? {
            state: r.finished_at ? "done" : "doing",
            hint: r.hint_level ?? 0,
            wrong: r.wrong ?? 0,
            checkOk: r.check_total ? (r.check_ok ?? 0) : null,
            checkTotal: r.check_total ? r.check_total : null,
            current: current?.stageId === stageId && current.sectionId === id,
          }
        : finished.includes(id)
          ? { ...EMPTY, state: "done" }
          : EMPTY;
    }
    return { id: s.id, name: s.name, cells, current };
  });
}

/** いちばん 最近 だれかが 進めた ステージ（先生の 画面が はじめに 開く 所）。まだ 無ければ null。 */
export function latestStage(rows: readonly ClassRow[], known: ReadonlySet<string>): string | null {
  let best: ClassRow | null = null;
  for (const r of rows)
    if (r.stage_id && known.has(r.stage_id) && r.updated_at)
      if (!best?.updated_at || Date.parse(r.updated_at) > Date.parse(best.updated_at)) best = r;
  return best?.stage_id ?? null;
}

/** いまの 場面に 入ってから STUCK_MS を こえた 人（長い 順）。 */
export function stuckStudents(
  rows: readonly ClassRow[],
  now: number,
  limitMs = STUCK_MS,
): { id: string; name: string; stageId: string; sectionId: string; minutes: number }[] {
  const out: { id: string; name: string; stageId: string; sectionId: string; ms: number }[] = [];
  for (const s of groupStudents(rows)) {
    const cur = currentOf(s.rows);
    if (!cur) continue;
    const ms = now - time(cur.startedAt);
    if (ms > limitMs) out.push({ id: s.id, name: s.name, ...cur, ms });
  }
  return out
    .sort((a, b) => b.ms - a.ms)
    .map(({ ms, ...rest }) => ({ ...rest, minutes: Math.floor(ms / 60_000) }));
}

/**
 * つまずいた 言葉: 段が HARD_WORD_LEVEL 以上（やさしい 日本語・英語まで 見た）の 人数を 言葉ごとに 数え、多い 順に。
 * 1人が いくつかの 場面で 見ても 1人と 数える。stageId を わたすと その ステージの 行だけ 数える。
 */
export function hardWords(
  rows: readonly ClassRow[],
  opts: { stageId?: string; limit?: number; minLevel?: number } = {},
): { id: string; n: number }[] {
  const minLevel = opts.minLevel ?? HARD_WORD_LEVEL;
  const who = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.words || typeof r.words !== "object") continue;
    if (opts.stageId && r.stage_id !== opts.stageId) continue;
    for (const [id, level] of Object.entries(r.words)) {
      if (typeof level !== "number" || level < minLevel) continue;
      let set = who.get(id);
      if (!set) who.set(id, (set = new Set()));
      set.add(r.profile_id);
    }
  }
  return [...who.entries()]
    .map(([id, set]) => ({ id, n: set.size }))
    .sort((a, b) => b.n - a.n || a.id.localeCompare(b.id))
    .slice(0, opts.limit ?? 10);
}
