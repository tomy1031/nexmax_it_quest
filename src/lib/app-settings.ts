import { create } from "zustand";
import { supabaseClient } from "@/lib/auth";
import { setRuntimeReadings } from "@/lib/furigana-index";
import { setRuntimeSpeakReadings } from "@/lib/speak-text";
import { t } from "@/lib/t";
import { validateAppSettings, type AppSettings } from "@/lib/app-settings-rules";
import { fakeProgress } from "@/lib/progress-fake";
import { cleanOpenUntil } from "@/lib/progress-rules";
import { hashUnlockWord, isUnlockHash, validUnlockWord } from "@/lib/unlock-word";

export { validateAppSettings, type AppSettings };
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * アプリ全体の設定（管理者が 管理者の画面で決める。DB の public.itquest_settings。1行だけ）。
 * いまは「今後の ことに ついては ○○先生から」の先生の名前と読み（tomy さん 2026-11-23。いまは 冨永先生）。
 *
 * 読むのは だれでも（ログインしていなくても）。Supabase の設定が無い・止まっているときは、下の はじめの値を使う。
 * supabase-js は大きいので、読むときは ふつうの fetch で読む（書くときだけ supabase-js を使う）。
 */

/** はじめの値（いまは 冨永先生。content/ui.json の default.teacher*）。 */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  teacherName: t("default.teacherName"),
  teacherReading: t("default.teacherReading"),
};

export const useAppSettings = create<
  AppSettings & {
    loaded: boolean;
    /** 「今日は ここまで」（ステージ id → 場面 id）。まだ 読めて いない ときは null。 */
    openUntil: Record<string, string> | null;
    /** 先生の パスワードの しるし（SHA-256 の 16進。決まって いない ときは ""。src/lib/unlock-word.ts）。 */
    listenUnlock: string;
  }
>(() => ({
  ...DEFAULT_APP_SETTINGS,
  loaded: false,
  openUntil: null,
  listenUnlock: "",
}));

const TABLE = "itquest_settings";

interface Row {
  teacher_name: string;
  teacher_reading: string;
  open_until?: unknown;
  listen_unlock?: unknown;
}

async function readRows(select: string, signal?: AbortSignal): Promise<Row[] | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}?select=${select}&id=eq.true`, {
    headers: { apikey: SUPABASE_ANON_KEY },
    signal,
  });
  if (!res.ok) {
    await res.text?.().catch(() => "");
    return null;
  }
  return (await res.json()) as Row[];
}

export async function loadAppSettings(): Promise<void> {
  const fake = fakeProgress();
  if (fake)
    useAppSettings.setState({
      openUntil: cleanOpenUntil(fake.openUntil),
      listenUnlock: isUnlockHash(fake.listenUnlock) ? fake.listenUnlock : "",
    });
  if (!isSupabaseConfigured) return;
  try {
    // 列 open_until・listen_unlock が まだ DB に 無い ときは 400 が 返る。そのときは 前の 列だけで 読み直す
    // （先生の 名前まで 読めなく ならないように。supabase/migrations/20261207000000_itquest_progress.sql・
    // 20261214000000_itquest_listen_unlock.sql）
    const rows =
      (await readRows("teacher_name,teacher_reading,open_until,listen_unlock")) ??
      (await readRows("teacher_name,teacher_reading,open_until")) ??
      (await readRows("teacher_name,teacher_reading"));
    if (!rows) return;
    const row = rows[0];
    if (!row) return;
    if (!fake && "open_until" in row)
      useAppSettings.setState({ openUntil: cleanOpenUntil(row.open_until) });
    if (!fake && "listen_unlock" in row)
      useAppSettings.setState({
        listenUnlock: isUnlockHash(row.listen_unlock) ? row.listen_unlock : "",
      });
    const next = { teacherName: row.teacher_name, teacherReading: row.teacher_reading };
    if (validateAppSettings(next) === null) useAppSettings.setState({ ...next, loaded: true });
  } catch {
    // 読めないときは はじめの値のまま
  }
}

/**
 * 「今日は ここまで」だけを 読み直す（場面に 入る たび。軽い GET）。timeoutMs で あきらめる。
 * 読めた ときは その 値、読めない ときは 前に 読んだ 値（一度も 読めて いなければ null＝止めない）。
 */
export async function fetchOpenUntil(timeoutMs = 2000): Promise<Record<string, string> | null> {
  const fake = fakeProgress();
  if (fake) {
    const v = cleanOpenUntil(fake.openUntil);
    useAppSettings.setState({ openUntil: v });
    return v;
  }
  if (!isSupabaseConfigured) return null;
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const rows = await readRows("open_until", ctl.signal);
    if (!rows) return useAppSettings.getState().openUntil;
    const v = cleanOpenUntil(rows[0]?.open_until);
    useAppSettings.setState({ openUntil: v });
    return v;
  } catch {
    return useAppSettings.getState().openUntil;
  } finally {
    window.clearTimeout(timer);
  }
}

/** 「今日は ここまで」を 保存する（管理者だけ。DB の 行の 権限で 止まる）。 */
export async function saveOpenUntil(v: Record<string, string>): Promise<SaveResult> {
  const value = cleanOpenUntil(v);
  const fake = fakeProgress();
  if (fake) {
    fake.openUntil = value;
    useAppSettings.setState({ openUntil: value });
    return { ok: true };
  }
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .update({ open_until: value })
      .eq("id", true)
      .select("id");
    if (error) return { ok: false, reason: error.code === "PGRST301" ? "denied" : "network" };
    if (!data || data.length === 0) return { ok: false, reason: "denied" };
    useAppSettings.setState({ openUntil: value });
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * 「今日は ここまで」の 設定の 一部だけを 変える（null の キーは 消す）。同じ 欄を 使う 画面が 2つ あるので
 * （場面の 止める 所・ステージの 並び）、いちばん 新しい 値を 読んでから、変えた キーだけを 書く。
 */
export async function patchOpenUntil(
  patch: Readonly<Record<string, string | null>>,
): Promise<SaveResult> {
  const next = { ...((await fetchOpenUntil(4000)) ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  return saveOpenUntil(next);
}

/**
 * 先生の パスワードの しるしを 読み直す（学生が パスワードを 入れた とき。先生が あとから 決めても 効くように）。
 * 読めない ときは 前に 読んだ 値。列が まだ DB に 無い ときは ""（パスワードは 使えない）。
 */
export async function fetchListenUnlock(timeoutMs = 2500): Promise<string> {
  const fake = fakeProgress();
  if (fake) {
    const v = isUnlockHash(fake.listenUnlock) ? fake.listenUnlock : "";
    useAppSettings.setState({ listenUnlock: v });
    return v;
  }
  if (!isSupabaseConfigured) return useAppSettings.getState().listenUnlock;
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const rows = await readRows("listen_unlock", ctl.signal);
    if (!rows) return useAppSettings.getState().listenUnlock;
    const raw = rows[0]?.listen_unlock;
    const v = isUnlockHash(raw) ? raw : "";
    useAppSettings.setState({ listenUnlock: v });
    return v;
  } catch {
    return useAppSettings.getState().listenUnlock;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 先生の パスワードを 決める（管理者だけ。DB の 行の 権限で 止まる）。"" で 消す。
 * 列が まだ DB に 無い ときは "missing"（マイグレーションを 入れる 前）。
 */
export async function saveListenUnlock(word: string): Promise<SaveResult> {
  const clear = word.trim() === "";
  if (!clear && !validUnlockWord(word)) return { ok: false, reason: "invalid" };
  const value = clear ? "" : await hashUnlockWord(word);
  const fake = fakeProgress();
  if (fake) {
    fake.listenUnlock = value;
    useAppSettings.setState({ listenUnlock: value });
    return { ok: true };
  }
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .update({ listen_unlock: value })
      .eq("id", true)
      .select("id");
    if (error)
      return {
        ok: false,
        reason:
          error.code === "PGRST301"
            ? "denied"
            : error.code === "PGRST204" || error.code === "42703"
              ? "missing"
              : "network",
      };
    if (!data || data.length === 0) return { ok: false, reason: "denied" };
    useAppSettings.setState({ listenUnlock: value });
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type SaveResult =
  { ok: true } | { ok: false; reason: "invalid" | "denied" | "network" | "missing" };

/** 管理者だけが書ける（DB の行の権限で止まる。ここでは 管理者かどうかを見ない）。 */
export async function saveAppSettings(v: AppSettings): Promise<SaveResult> {
  if (validateAppSettings(v) !== null) return { ok: false, reason: "invalid" };
  const value = { teacherName: v.teacherName.trim(), teacherReading: v.teacherReading.trim() };
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from(TABLE)
      .update({ teacher_name: value.teacherName, teacher_reading: value.teacherReading })
      .eq("id", true)
      .select("teacher_name");
    // 行の権限で止まったときは、エラーではなく「0行」が返る
    if (error) return { ok: false, reason: error.code === "PGRST301" ? "denied" : "network" };
    if (!data || data.length === 0) return { ok: false, reason: "denied" };
    useAppSettings.setState({ ...value, loaded: true });
    return { ok: true };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** 先生の名前の読みを、画面のふりがなと読み上げに足す（はじめの値も、DB から読んだ値も）。 */
export function syncTeacherReading(): void {
  const apply = (s: AppSettings) => {
    setRuntimeReadings([[s.teacherName, s.teacherReading]]);
    setRuntimeSpeakReadings([[s.teacherName, s.teacherReading]]);
  };
  apply(useAppSettings.getState());
  useAppSettings.subscribe(apply);
}
