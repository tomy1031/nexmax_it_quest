import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import jikoJson from "@content/jiko.json";
import type { JikoData } from "@/content/schema";
import { supabaseClient, useAuth } from "@/lib/auth";
import { fakeProgress } from "@/lib/progress-fake";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import type { AvatarConfig } from "@/lib/store";
import {
  emptyPrep,
  JIKO_STATUSES,
  type JikoLive,
  type JikoPrep,
  type JikoRecord,
  type JikoStatus,
  type JikoTurn,
} from "@/lib/jiko/rules";

/**
 * 入社式の 自己紹介の 保存と 読み書き（docs/design/17_自己紹介.md）。
 *
 * - 準備の 答え: 学生の 端末に 残し（useJikoPrep）、答えの 記録（itquest_answers）で 先生の 画面に 届ける。
 * - 学生ごとの 記録（状態・やり取りの 文字起こし・日時）: 先生の 端末が 書く。DB の itquest_jiko（管理者だけ 読み書き）。
 * - 今の 様子（話して いる 人・「次へ 進む」の 合図）: DB の itquest_jiko_live（1行。ログインした 人が 読む。書くのは 管理者）。
 *
 * DB の 表は マイグレーション supabase/migrations/20261215000000_itquest_jiko.sql。**入れるのは tomy さんの OK の あと**。
 * 表が まだ 無い ときは、記録は 先生の 端末だけに 残し（localStorage）、学生の 画面は 自動では 進まない（「先に 進む」で 進める）。
 * 声（音）は 送らない・残さない（docs/constraints.md 2026-12-11）。
 */

export const JIKO = jikoJson as JikoData;

/** 表・列が 無い ときの 合図（Postgres・PostgREST）。 */
const MISSING = new Set(["42P01", "42703", "PGRST204", "PGRST205", "PGRST202"]);

// ── 学生の 端末: 準備の 答え ──

export const useJikoPrep = create<{
  prep: JikoPrep;
  /** 準備を 終えた 日時（終えて いない ときは null）。 */
  doneAt: string | null;
  setPrep: (p: JikoPrep) => void;
  finish: () => void;
  reset: () => void;
}>()(
  persist(
    (set) => ({
      prep: emptyPrep(),
      doneAt: null,
      setPrep: (prep) => set({ prep }),
      finish: () => set({ doneAt: new Date().toISOString() }),
      reset: () => set({ prep: emptyPrep(), doneAt: null }),
    }),
    { name: "nexmax-it-quest:jiko", version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);

/** 答えの 記録の 問題の id（free: が 頭に 付く。src/lib/answers.ts の logInput）。 */
export const PREP_ITEM = (qid: string) => `jiko:prep:${qid}`;
export const PREP_CARDS_ITEM = "jiko:prep:cards";
export const PREP_MODE_ITEM = "jiko:prep:mode";

/** カードの 行の 形（"food=sushi place=kyoto"）。 */
export function cardsLine(prep: JikoPrep): string {
  const parts: string[] = [];
  for (const [qid, ans] of Object.entries(prep.answers)) {
    if (ans.aCard) parts.push(`${qid}=${ans.aCard}`);
    if (ans.bCard) parts.push(`${qid}.b=${ans.bCard}`);
  }
  return parts.join(" ");
}

/** 答えの 記録から、その 学生の いちばん 新しい 準備を 読む（先生の 画面の「ヒント」と 記録）。 */
export function prepFromAnswers(
  rows: readonly ClassAnswerRow[],
  studentId: string,
): { lines: Record<string, string>; cards: Record<string, string>; at: string | null } | null {
  const mine = rows
    .filter((r) => r.profile_id === studentId && r.item_id.startsWith("free:jiko:prep:"))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (mine.length === 0) return null;
  const lines: Record<string, string> = {};
  const cards: Record<string, string> = {};
  for (const r of mine) {
    const key = r.item_id.slice("free:jiko:prep:".length);
    if (key === "cards") {
      if (Object.keys(cards).length > 0) continue;
      for (const part of r.answer.split(/\s+/)) {
        const [k, v] = part.split("=");
        if (k && v) cards[k] = v;
      }
    } else if (key !== "mode" && !(key in lines)) {
      lines[key] = r.answer;
    }
  }
  return { lines, cards, at: mine[0]!.created_at };
}

// ── 今の 様子（学生も 読む） ──

interface LiveRow {
  speaker_id: string | null;
  speaker_name: string | null;
  food: string | null;
  place: string | null;
  like_card: string | null;
  started_at: string | null;
  released_at: string | null;
}

const toLive = (r: LiveRow): JikoLive => ({
  speakerId: r.speaker_id,
  speakerName: r.speaker_name ?? "",
  food: r.food,
  place: r.place,
  like: r.like_card,
  startedAt: r.started_at,
  releasedAt: r.released_at,
});

const fromLive = (l: Partial<JikoLive>): Partial<LiveRow> => {
  const out: Partial<LiveRow> = {};
  if ("speakerId" in l) out.speaker_id = l.speakerId ?? null;
  if ("speakerName" in l) out.speaker_name = l.speakerName ?? "";
  if ("food" in l) out.food = l.food ?? null;
  if ("place" in l) out.place = l.place ?? null;
  if ("like" in l) out.like_card = l.like ?? null;
  if ("startedAt" in l) out.started_at = l.startedAt ?? null;
  if ("releasedAt" in l) out.released_at = l.releasedAt ?? null;
  return out;
};

export const EMPTY_LIVE: JikoLive = {
  speakerId: null,
  speakerName: "",
  food: null,
  place: null,
  like: null,
  startedAt: null,
  releasedAt: null,
};

export type LiveRead = { ok: true; live: JikoLive } | { ok: false; reason: "missing" | "network" };

/** 今の 様子を 読む（学生の 端末が 数秒ごとに 聞きに 行く）。 */
export async function fetchJikoLive(): Promise<LiveRead> {
  const fake = fakeProgress();
  if (fake) {
    if (fake.jikoMissing) return { ok: false, reason: "missing" };
    return { ok: true, live: { ...EMPTY_LIVE, ...(fake.jikoLive ?? {}) } };
  }
  if (!useAuth.getState().session) return { ok: false, reason: "network" };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from("itquest_jiko_live")
      .select("speaker_id,speaker_name,food,place,like_card,started_at,released_at")
      .eq("id", true)
      .maybeSingle();
    if (error) return { ok: false, reason: MISSING.has(error.code) ? "missing" : "network" };
    return { ok: true, live: data ? toLive(data as LiveRow) : EMPTY_LIVE };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type SaveRes = { ok: true } | { ok: false; reason: "missing" | "denied" | "network" };

/** 今の 様子を 書く（管理者だけ。DB の 行の 権限で 止まる）。 */
export async function publishJikoLive(patch: Partial<JikoLive>): Promise<SaveRes> {
  const fake = fakeProgress();
  if (fake) {
    if (fake.jikoMissing) return { ok: false, reason: "missing" };
    fake.jikoLive = { ...EMPTY_LIVE, ...(fake.jikoLive ?? {}), ...patch };
    return { ok: true };
  }
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from("itquest_jiko_live")
      .update({ ...fromLive(patch), updated_at: new Date().toISOString() })
      .eq("id", true)
      .select("id");
    if (error) return { ok: false, reason: MISSING.has(error.code) ? "missing" : "network" };
    if (!data || data.length === 0) return { ok: false, reason: "denied" };
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

// ── 先生の 端末: 学生ごとの 記録 ──

interface RecordRow {
  profile_id: string;
  status: string;
  prep: unknown;
  turns: unknown;
  history: unknown;
  spoke_at: string | null;
  skip_no: number | null;
  live: boolean | null;
}

const isStatus = (s: unknown): s is JikoStatus => JIKO_STATUSES.includes(s as JikoStatus);

function cleanTurns(v: unknown): JikoTurn[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object")
    .map((x) => ({
      q: String(x.q ?? ""),
      heard: String(x.heard ?? ""),
      ...(typeof x.saved === "string" ? { saved: x.saved } : {}),
      ...(typeof x.reply === "string" ? { reply: x.reply } : {}),
    }));
}

function cleanHistory(v: unknown): JikoRecord["history"] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (x): x is { at: string; status: JikoStatus } =>
        Boolean(x) && typeof x === "object" && typeof x.at === "string" && isStatus(x.status),
    )
    .map((x) => ({ at: x.at, status: x.status }));
}

function cleanPrep(v: unknown): JikoPrep | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Partial<JikoPrep>;
  if (p.mode !== "template" && p.mode !== "free") return null;
  return {
    mode: p.mode,
    answers: p.answers && typeof p.answers === "object" ? p.answers : {},
    free: p.free && typeof p.free === "object" ? p.free : {},
  };
}

/** DB や 端末から 読んだ 記録を 形に 合わせる（名前は 名簿から 付ける）。 */
export function cleanRecord(r: Partial<JikoRecord> & { id: string }): JikoRecord {
  return {
    id: r.id,
    name: r.name ?? "",
    status: isStatus(r.status) ? r.status : "todo",
    prep: cleanPrep(r.prep),
    turns: cleanTurns(r.turns),
    history: cleanHistory(r.history),
    spokeAt: typeof r.spokeAt === "string" ? r.spokeAt : null,
    ...(typeof r.skipNo === "number" ? { skipNo: r.skipNo } : {}),
    ...(typeof r.live === "boolean" ? { live: r.live } : {}),
  };
}

const localKey = (classKey: string) => `nexmax-it-quest:jiko-time:${classKey}`;

function readLocal(classKey: string): JikoRecord[] {
  try {
    const raw = localStorage.getItem(localKey(classKey));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(list)) return [];
    return list
      .filter((x): x is JikoRecord => Boolean(x) && typeof x === "object" && "id" in x)
      .map((x) => cleanRecord(x));
  } catch {
    return [];
  }
}

function writeLocal(classKey: string, records: readonly JikoRecord[]): void {
  try {
    localStorage.setItem(localKey(classKey), JSON.stringify(records));
  } catch {
    // 端末が いっぱいでも 止めない
  }
}

export type RecordsRead = { where: "db" | "local"; records: JikoRecord[] };

/** 学生ごとの 記録を 読む。DB が 読めない ときは この 端末の 分。 */
export async function loadJikoRecords(
  classKey: string,
  ids: readonly string[],
): Promise<RecordsRead> {
  const local = readLocal(classKey);
  const fake = fakeProgress();
  if (fake) {
    if (fake.jikoMissing) return { where: "local", records: local };
    return { where: "db", records: (fake.jikoRows ?? []).map((r) => cleanRecord(r)) };
  }
  if (!useAuth.getState().session || ids.length === 0) return { where: "local", records: local };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from("itquest_jiko")
      .select("profile_id,status,prep,turns,history,spoke_at,skip_no,live")
      .in("profile_id", [...ids]);
    if (error || !Array.isArray(data)) return { where: "local", records: local };
    const dbRows = (data as RecordRow[]).map((r) =>
      cleanRecord({
        id: r.profile_id,
        status: r.status as JikoStatus,
        prep: cleanPrep(r.prep),
        turns: cleanTurns(r.turns),
        history: cleanHistory(r.history),
        spokeAt: r.spoke_at,
        ...(r.skip_no !== null ? { skipNo: r.skip_no } : {}),
        ...(r.live !== null ? { live: r.live } : {}),
      }),
    );
    // DB に まだ 無い 学生は、この 端末の 分を 使う（つながらなくて DB に 書けなかった 記録を、開き直しで 失わない）
    const inDb = new Set(dbRows.map((r) => r.id));
    const fromDb = [...dbRows, ...local.filter((r) => !inDb.has(r.id) && ids.includes(r.id))];
    return { where: "db", records: fromDb };
  } catch {
    return { where: "local", records: local };
  }
}

/**
 * 学生 1人の 記録を 書く（この 端末には いつも 残す。DB に 書けた ときは "db"）。
 * 表が まだ 無い・つながらない ときは "local"（画面に「この 端末だけに 保存」と 出す）。
 */
export async function saveJikoRecord(
  classKey: string,
  all: readonly JikoRecord[],
  rec: JikoRecord,
): Promise<"db" | "local"> {
  writeLocal(classKey, all);
  const fake = fakeProgress();
  if (fake) {
    if (fake.jikoMissing) return "local";
    const rows = (fake.jikoRows ?? []).filter((r) => r.id !== rec.id);
    fake.jikoRows = [...rows, rec];
    return "db";
  }
  if (!useAuth.getState().session) return "local";
  try {
    const supabase = await supabaseClient();
    const { error } = await supabase.from("itquest_jiko").upsert({
      profile_id: rec.id,
      status: rec.status,
      prep: rec.prep,
      turns: rec.turns,
      history: rec.history,
      spoke_at: rec.spokeAt,
      skip_no: rec.skipNo ?? null,
      live: rec.live ?? null,
      updated_at: new Date().toISOString(),
    });
    return error ? "local" : "db";
  } catch {
    return "local";
  }
}

// ── 名簿（学校 × 期生の 学生） ──

export interface RosterPerson {
  id: string;
  name: string;
  avatar: Partial<AvatarConfig> | null;
}

/**
 * 名簿を 読む（管理者だけ。DB の 関数 itquest_jiko_roster。呼び名と アバターだけ）。
 * 関数が まだ 無い ときは null（進み具合の 表に 出て いる 学生で 名簿を 作る）。
 */
export async function fetchJikoRoster(
  university: string,
  cohort: number,
): Promise<RosterPerson[] | null> {
  const fake = fakeProgress();
  if (fake) return fake.jikoRoster ?? null;
  if (!useAuth.getState().session) return null;
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase.rpc("itquest_jiko_roster", {
      p_university: university,
      p_cohort: cohort,
    });
    if (error || !Array.isArray(data)) return null;
    return (data as { id: string; display_name: string | null; avatar: unknown }[]).map((r) => ({
      id: r.id,
      name: (r.display_name ?? "").trim() || "?",
      avatar: r.avatar && typeof r.avatar === "object" ? (r.avatar as Partial<AvatarConfig>) : null,
    }));
  } catch {
    return null;
  }
}

// ── 先生の 端末: 準備の 答え（答えの 記録から 読む） ──

/**
 * 準備の 答えの 行だけを 読む（入社初日の ステージの 答えの うち、準備の 行だけを 新しい 順に 1,000行まで）。読めなければ null。
 * 準備の 行だけに しぼってから 数を 切る（しぼらずに 切ると、学生が 先に 進んで 答えが ふえた あと、準備の 行が 1,000行の 外に 出て
 * 記録の タブに 準備の 文が 出なく なる）。
 */
export async function fetchPrepRows(
  university: string,
  cohort: number,
): Promise<ClassAnswerRow[] | null> {
  const pick = (rows: readonly ClassAnswerRow[]) =>
    rows.filter((r) => r.item_id.startsWith("free:jiko:prep:"));
  const fake = fakeProgress();
  if (fake) return pick(fake.classAnswers ?? []);
  if (!useAuth.getState().session) return null;
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .rpc("itquest_class_answers", {
        p_university: university,
        p_cohort: cohort,
        p_stage: "stage1",
        p_since: null,
      })
      .like("item_id", "free:jiko:prep:%")
      .order("id", { ascending: false })
      .range(0, 999);
    if (error || !Array.isArray(data)) return null;
    return pick(data as ClassAnswerRow[]);
  } catch {
    return null;
  }
}

// ── 先生の 端末の 設定 ──

/**
 * 自己紹介タイムの 設定（この 端末だけ）。
 * - live: ヘンディさんを Gemini Live で 話させる（先生の キー）。切ると 先生が 質問する（記録は 準備の 文だけ）。
 * - fixedReaction: ヘンディさんの 反応を 決まった 文（「いいですね。」など）に する（N5 の 短い 答えに 変な 反応が 出る とき）。
 */
export const useJikoSettings = create<{
  live: boolean;
  fixedReaction: boolean;
  set: (p: Partial<{ live: boolean; fixedReaction: boolean }>) => void;
}>()(
  persist(
    (set) => ({
      live: true,
      fixedReaction: false,
      set: (p) => set(p),
    }),
    {
      name: "nexmax-it-quest:jiko-settings",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

type JikoField = JikoData["questions"][number]["a"];

/**
 * 自分で 書く 形で、文から 消えた カードを 外す（聞いて いる 学生の 絵の 問題に、書いて いない 物が 出ない ように）。
 * テンプレートで 選んだ カードも、自分で 書く に 切りかえた ときに 文に 無ければ 外す。
 */
export function syncFreeCards(prep: JikoPrep): JikoPrep {
  if (prep.mode !== "free") return prep;
  const answers: JikoPrep["answers"] = {};
  for (const [qid, ans] of Object.entries(prep.answers)) {
    const q = JIKO.questions.find((x) => x.id === qid);
    const text = prep.free[qid] ?? "";
    const has = (field: JikoField | undefined, id: string | undefined) => {
      if (!field || !id) return false;
      const word = (JIKO.cards[field.cards ?? ""] ?? []).find((c) => c.id === id)?.word;
      return Boolean(word && text.includes(word));
    };
    const next = { ...ans };
    if (!has(q?.a, ans.aCard)) delete next.aCard;
    if (!has(q?.b, ans.bCard)) delete next.bCard;
    answers[qid] = next;
  }
  return { ...prep, answers };
}
