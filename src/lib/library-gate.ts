import { useExperienceAccess, type ExperienceAccess } from "@/lib/experience-access";

/**
 * ライブラリの ゲームコーナーの 入口の 見張り（docs/design/11_ネクストメイクライブラリ.md §9）。
 * tomy さん 2026-12-10「ログインしないとできないようにしてください。」
 *
 * - Supabase が 本人を 確かめた ときだけ 遊べる。未設定や 障害の ときも ゲームは 開かない。
 * - 本だな（まんが・読みもの）は 見張らない（ログインなしで 読める）。
 */
export type LibraryGate = ExperienceAccess;

export function useLibraryGate(): LibraryGate {
  return useExperienceAccess();
}

/**
 * 空気読みの ゲームの 見張り（public/tools/kuuki-yomi/nexmax-gate.js）との 合図。
 * ゲームは 開くと 親に ASK を 送り、親は 見張りが 通った ときだけ OPEN を 返す。
 * OPEN が 1.5秒 来なければ、ゲームは 自分を 消す（アプリの 外で 開かれたら ライブラリへ もどす）。
 */
export const GATE_ASK_TYPE = "nexmax:gate-ask";
export const GATE_OPEN_TYPE = "nexmax:gate-open";
