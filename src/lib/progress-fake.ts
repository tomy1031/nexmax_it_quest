import { isDevTools } from "@/lib/env";
import type { AnswerPayload, ClassAnswerRow } from "@/lib/answers-rules";
import type { ClassRow, ProgressPayload } from "@/lib/progress-rules";
import type { JikoLive, JikoRecord } from "@/lib/jiko/rules";
import type { AvatarConfig } from "@/lib/store";

/**
 * にせの DB（e2e の テスト・開発の 道具だけ。isDevTools の ときだけ 見る）。
 * src/lib/classmates.ts の __fakeClassmates と 同じ 書き方。あれば 本物の DB の 代わりに 使う。
 * - rows: 学生の 端末が 送った 行が 足されて いく（テストが 見る）
 * - classRows: 先生の 画面が 読む クラスの 行（itquest_class_progress の 代わり）
 * - openUntil: 「今日は ここまで」（itquest_settings.open_until の 代わり。テストが 書きかえて よい）
 * - admin: true なら 管理者として あつかう（ログイン しなくても 管理者の 画面が 開く）
 * - answers: 学生の 端末が 送った 答えが 足されて いく（itquest_answers の 代わり。テストが 見る）
 * - classAnswers: 先生の 画面が 読む クラスの 答え（itquest_class_answers の 代わり）
 * - listenUnlock: 先生の パスワードの しるし（itquest_settings.listen_unlock の 代わり。src/lib/unlock-word.ts）
 * - jikoLive・jikoRows・jikoRoster: 自己紹介の 今の 様子・学生ごとの 記録・名簿（itquest_jiko_live・itquest_jiko・
 *   itquest_jiko_roster の 代わり。docs/design/17_自己紹介.md）。jikoMissing なら 表が まだ 無い ときの 動き
 * - photoUploads・photoDeletes: 学生の 端末が 送った 顔写真・消した パス（Storage の itquest-photos の 代わり。テストが 見る）
 * - classPhotos: 先生の 画面が 読む 顔写真の URL（学生の id → URL。署名付き URL の 代わり。src/lib/photo-sync.ts）
 * - skitRows: スキットの 発表の 記録（itquest_skit_records の 代わり。docs/design/04_ことばと読む補助.md §13）。
 *   無い ときは 表が まだ 無い ときの 動き（先生の 端末だけに 残す）
 * - koeRows: 「声で 言う（1分）」の 記録（itquest_koe_records の 代わり。§14）。無い ときは 表が まだ 無い ときの 動き
 */
export interface FakeProgress {
  rows: (ProgressPayload & { profile_id: string })[];
  classRows?: ClassRow[];
  openUntil?: Record<string, unknown>;
  admin?: boolean;
  answers?: (AnswerPayload & { profile_id: string })[];
  classAnswers?: ClassAnswerRow[];
  listenUnlock?: string;
  jikoLive?: Partial<JikoLive> | null;
  jikoRows?: JikoRecord[];
  jikoRoster?: { id: string; name: string; avatar: Partial<AvatarConfig> | null }[];
  jikoMissing?: boolean;
  photoUploads?: { path: string; type: string; size: number; width: number }[];
  photoDeletes?: string[];
  classPhotos?: Record<string, string>;
  skitRows?: { profile_id: string; skit_id: string; status: string; updated_at: string }[];
  koeRows?: { profile_id: string; set_id: string; record: unknown }[];
}

declare global {
  interface Window {
    __fakeProgress?: FakeProgress;
  }
}

export function fakeProgress(): FakeProgress | null {
  if (!isDevTools || typeof window === "undefined") return null;
  const f = window.__fakeProgress;
  if (!f || typeof f !== "object") return null;
  f.rows ??= [];
  return f;
}

/** にせの 学生の id（ログイン しない テストで 送る 行に 入れる）。 */
export const FAKE_PROFILE_ID = "00000000-0000-4000-8000-000000000001";
