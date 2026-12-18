import { supabaseClient, useAuth } from "@/lib/auth";
import { SKIT_STATUSES, type SkitRecords, type SkitStatus } from "@/lib/homework";
import { fakeProgress } from "@/lib/progress-fake";

/**
 * スキットの 発表の 記録の 読み書き（先生の 端末。docs/design/04_ことばと読む補助.md §13）。
 * DB の 表は マイグレーション supabase/migrations/20261216000000_itquest_skit_records.sql。tomy さんの OK（2026-12-15）で DB に 入れた。
 * 表が まだ 無い・つながらない ときは、先生の 端末だけに 残す（localStorage。src/lib/jiko/data.ts と 同じ 形）。
 * 声は 残さない（状態と 日時だけ）。
 */

/** DB の 表の 名前。 */
const TABLE = "itquest_skit_records";

const localKey = (classKey: string) => `nexmax-it-quest:skit-records:${classKey}`;

const isStatus = (s: unknown): s is SkitStatus => SKIT_STATUSES.includes(s as SkitStatus);

/** 端末や DB から 読んだ 物を 形に 合わせる。 */
export function cleanSkitRecords(v: unknown): SkitRecords {
  const out: SkitRecords = {};
  if (!v || typeof v !== "object") return out;
  for (const [id, r] of Object.entries(v as Record<string, unknown>)) {
    if (!r || typeof r !== "object") continue;
    const { status, at } = r as { status?: unknown; at?: unknown };
    if (isStatus(status) && status !== "todo" && typeof at === "string") out[id] = { status, at };
  }
  return out;
}

function readLocal(classKey: string): Record<string, SkitRecords> {
  try {
    const raw = JSON.parse(localStorage.getItem(localKey(classKey)) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, cleanSkitRecords(v)]),
    );
  } catch {
    return {};
  }
}

function writeLocal(classKey: string, skitId: string, records: SkitRecords): void {
  try {
    localStorage.setItem(
      localKey(classKey),
      JSON.stringify({ ...readLocal(classKey), [skitId]: records }),
    );
  } catch {
    // 端末が いっぱいでも 止めない
  }
}

export type SkitRead = { where: "db" | "local"; records: SkitRecords };

/** スキット 1本の 記録を 読む（クラスの 学生の 分）。DB が 読めない ときは この 端末の 分。 */
export async function loadSkitRecords(
  classKey: string,
  skitId: string,
  ids: readonly string[],
): Promise<SkitRead> {
  const local = readLocal(classKey)[skitId] ?? {};
  const fake = fakeProgress();
  if (fake) {
    if (!fake.skitRows) return { where: "local", records: local };
    const rows = fake.skitRows.filter((r) => r.skit_id === skitId);
    return {
      where: "db",
      records: cleanSkitRecords(
        Object.fromEntries(rows.map((r) => [r.profile_id, { status: r.status, at: r.updated_at }])),
      ),
    };
  }
  if (!useAuth.getState().session || ids.length === 0) return { where: "local", records: local };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .select("profile_id,status,updated_at")
      .eq("skit_id", skitId)
      .in("profile_id", [...ids]);
    if (error || !Array.isArray(data)) return { where: "local", records: local };
    const rows = data as { profile_id: string; status: string; updated_at: string }[];
    return {
      where: "db",
      records: cleanSkitRecords(
        Object.fromEntries(rows.map((r) => [r.profile_id, { status: r.status, at: r.updated_at }])),
      ),
    };
  } catch {
    return { where: "local", records: local };
  }
}

/**
 * 学生 1人の 状態を 書く（この 端末には いつも 残す。DB に 書けた ときは "db"）。
 * 「まだ」は 行を 消す。
 */
export async function saveSkitRecord(
  classKey: string,
  skitId: string,
  all: SkitRecords,
  id: string,
): Promise<"db" | "local"> {
  writeLocal(classKey, skitId, all);
  const rec = all[id];
  const fake = fakeProgress();
  if (fake) {
    if (!fake.skitRows) return "local";
    const rest = fake.skitRows.filter((r) => !(r.skit_id === skitId && r.profile_id === id));
    fake.skitRows = rec
      ? [...rest, { profile_id: id, skit_id: skitId, status: rec.status, updated_at: rec.at }]
      : rest;
    return "db";
  }
  if (!useAuth.getState().session) return "local";
  try {
    const supabase = await supabaseClient();
    const { error } = rec
      ? await supabase.from(TABLE).upsert({
          profile_id: id,
          skit_id: skitId,
          status: rec.status,
          updated_at: rec.at,
        })
      : await supabase.from(TABLE).delete().eq("profile_id", id).eq("skit_id", skitId);
    return error ? "local" : "db";
  } catch {
    return "local";
  }
}

/**
 * 全部の スキットの 記録を まとめて 読む（半年の 記録の 表。docs/design/05_先生の画面.md §15）。
 * スキットの id → 学生ごとの 状態。DB が 読めない ときは この 端末の 分。
 */
export async function loadAllSkitRecords(
  classKey: string,
  ids: readonly string[],
): Promise<{ where: "db" | "local"; bySkit: Record<string, SkitRecords> }> {
  const local = readLocal(classKey);
  const group = (
    rows: readonly { profile_id: string; skit_id: string; status: string; updated_at: string }[],
  ) => {
    const raw: Record<string, Record<string, unknown>> = {};
    for (const r of rows)
      (raw[r.skit_id] ??= {})[r.profile_id] = { status: r.status, at: r.updated_at };
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, cleanSkitRecords(v)]));
  };
  const fake = fakeProgress();
  if (fake)
    return fake.skitRows
      ? { where: "db", bySkit: group(fake.skitRows) }
      : { where: "local", bySkit: local };
  if (!useAuth.getState().session || ids.length === 0) return { where: "local", bySkit: local };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .select("profile_id,skit_id,status,updated_at")
      .in("profile_id", [...ids]);
    if (error || !Array.isArray(data)) return { where: "local", bySkit: local };
    return {
      where: "db",
      bySkit: group(
        data as { profile_id: string; skit_id: string; status: string; updated_at: string }[],
      ),
    };
  } catch {
    return { where: "local", bySkit: local };
  }
}

// ── 休みで 週を ずらす（先生の 端末。§15） ──

const holidayKey = (classKey: string) => `nexmax-it-quest:hw-holiday:${classKey}`;

/** 休みに した 週（この 週から あとの テストと 発表を 1週 うしろに ずらす）。無ければ null。 */
export function loadHoliday(classKey: string): number | null {
  try {
    const n = Number(localStorage.getItem(holidayKey(classKey)));
    return Number.isInteger(n) && n >= 1 && n <= 30 ? n : null;
  } catch {
    return null;
  }
}

export function saveHoliday(classKey: string, week: number | null): void {
  try {
    if (week === null) localStorage.removeItem(holidayKey(classKey));
    else localStorage.setItem(holidayKey(classKey), String(week));
  } catch {
    // 残せなくても 画面の 中では ずれる
  }
}
