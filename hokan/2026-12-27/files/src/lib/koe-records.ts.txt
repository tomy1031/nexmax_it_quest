import { supabaseClient, useAuth } from "@/lib/auth";
import { cleanRecord } from "@/lib/jiko/data";
import type { KoeRecord } from "@/lib/koe";
import { fakeProgress } from "@/lib/progress-fake";

/**
 * 「声で 言う（1分）」の 記録の 読み書き（先生の 端末。docs/design/04_ことばと読む補助.md §14）。
 * DB の 表は マイグレーション supabase/migrations/20261217000000_itquest_koe_records.sql（**入れるのは tomy さんの OK の あと**）。
 * 表が まだ 無い・つながらない ときは、先生の 端末だけに 残す（localStorage。src/lib/homework-records.ts と 同じ 形）。
 * 声（音）は 残さない（文字と 状態と 評価と 日時だけ）。
 */

const TABLE = "itquest_koe_records";

const localKey = (classKey: string) => `nexmax-it-quest:koe-records:${classKey}`;

/** 端末や DB から 読んだ 物を 形に 合わせる。 */
export function cleanKoeRecord(v: unknown): KoeRecord | null {
  if (!v || typeof v !== "object" || typeof (v as { id?: unknown }).id !== "string") return null;
  const raw = v as Partial<KoeRecord> & { id: string };
  const rec: KoeRecord = cleanRecord(raw);
  if ((raw.grade === "ok" || raw.grade === "again") && typeof raw.gradedAt === "string") {
    rec.grade = raw.grade;
    rec.gradedAt = raw.gradedAt;
  }
  return rec;
}

const cleanList = (v: unknown): KoeRecord[] =>
  Array.isArray(v) ? v.map(cleanKoeRecord).filter((r): r is KoeRecord => r !== null) : [];

function readLocal(classKey: string): Record<string, KoeRecord[]> {
  try {
    const raw = JSON.parse(localStorage.getItem(localKey(classKey)) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, cleanList(v)]),
    );
  } catch {
    return {};
  }
}

function writeLocal(classKey: string, setId: string, records: readonly KoeRecord[]): void {
  try {
    localStorage.setItem(
      localKey(classKey),
      JSON.stringify({ ...readLocal(classKey), [setId]: records }),
    );
  } catch {
    // 端末が いっぱいでも 止めない
  }
}

export type KoeRead = { where: "db" | "local"; records: KoeRecord[] };

/** 質問の セット 1つの 記録を 読む（クラスの 学生の 分）。DB が 読めない ときは この 端末の 分。 */
export async function loadKoeRecords(
  classKey: string,
  setId: string,
  ids: readonly string[],
): Promise<KoeRead> {
  const local = readLocal(classKey)[setId] ?? [];
  const fake = fakeProgress();
  if (fake) {
    if (!fake.koeRows) return { where: "local", records: local };
    return {
      where: "db",
      records: cleanList(fake.koeRows.filter((r) => r.set_id === setId).map((r) => r.record)),
    };
  }
  if (!useAuth.getState().session || ids.length === 0) return { where: "local", records: local };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .select("profile_id,record")
      .eq("set_id", setId)
      .in("profile_id", [...ids]);
    if (error || !Array.isArray(data)) return { where: "local", records: local };
    const rows = data as { profile_id: string; record: unknown }[];
    return {
      where: "db",
      records: cleanList(
        rows.map((r) => ({ ...(r.record as object), id: r.profile_id }) as unknown),
      ),
    };
  } catch {
    return { where: "local", records: local };
  }
}

/** 学生 1人の 記録を 書く（この 端末には いつも 残す。DB に 書けた ときは "db"）。 */
export async function saveKoeRecord(
  classKey: string,
  setId: string,
  all: readonly KoeRecord[],
  rec: KoeRecord,
): Promise<"db" | "local"> {
  writeLocal(classKey, setId, all);
  const fake = fakeProgress();
  if (fake) {
    if (!fake.koeRows) return "local";
    const rest = fake.koeRows.filter((r) => !(r.set_id === setId && r.profile_id === rec.id));
    fake.koeRows = [...rest, { profile_id: rec.id, set_id: setId, record: rec }];
    return "db";
  }
  if (!useAuth.getState().session) return "local";
  try {
    const supabase = await supabaseClient();
    const { error } = await supabase.from(TABLE).upsert({
      profile_id: rec.id,
      set_id: setId,
      record: rec,
      updated_at: new Date().toISOString(),
    });
    return error ? "local" : "db";
  } catch {
    return "local";
  }
}

/**
 * 全部の 質問の セットの 記録を まとめて 読む（半年の 記録の 表。docs/design/05_先生の画面.md §15）。
 * セットの id → 記録。DB が 読めない ときは この 端末の 分。
 */
export async function loadAllKoeRecords(
  classKey: string,
  ids: readonly string[],
): Promise<{ where: "db" | "local"; bySet: Record<string, KoeRecord[]> }> {
  const local = readLocal(classKey);
  const group = (rows: readonly { profile_id: string; set_id: string; record: unknown }[]) => {
    const out: Record<string, KoeRecord[]> = {};
    for (const r of rows) {
      const rec = cleanKoeRecord({ ...(r.record as object), id: r.profile_id });
      if (rec) (out[r.set_id] ??= []).push(rec);
    }
    return out;
  };
  const fake = fakeProgress();
  if (fake)
    return fake.koeRows
      ? { where: "db", bySet: group(fake.koeRows) }
      : { where: "local", bySet: local };
  if (!useAuth.getState().session || ids.length === 0) return { where: "local", bySet: local };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .select("profile_id,set_id,record")
      .in("profile_id", [...ids]);
    if (error || !Array.isArray(data)) return { where: "local", bySet: local };
    return {
      where: "db",
      bySet: group(data as { profile_id: string; set_id: string; record: unknown }[]),
    };
  } catch {
    return { where: "local", bySet: local };
  }
}
