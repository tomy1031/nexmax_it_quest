import { useAuth } from "@/lib/auth";
import { isDevTools, isSupabaseConfigured } from "@/lib/env";

/**
 * ライブラリの ゲームコーナーの 入口の 見張り（docs/design/11_ネクストメイクライブラリ.md §9）。
 * tomy さん 2026-12-10「ログインしないとできないようにしてください。」
 *
 * - ログインの 設定（Supabase）が ある ときは、ログインした 人（session が ある 人）だけ 遊べる。
 * - 設定が 無い 環境（開発・テストの デモモード）では 止めない（academy と 同じ）。
 * - 開発の 道具が ある ときだけ、テストが `window.__fakeLibraryLogin = "out" | "in"` で
 *   ログインして いない／して いる ことに できる（`__fakeProgress` と 同じ 書き方）。
 * - 本だな（まんが・読みもの）は 見張らない（ログインなしで 読める）。
 */
export type LibraryGate = "checking" | "open" | "login";

export type FakeLibraryLogin = "out" | "in";

declare global {
  interface Window {
    __fakeLibraryLogin?: FakeLibraryLogin;
  }
}

/** テストの にせの ログイン（開発の 道具が ある ときだけ 読む）。 */
export function fakeLibraryLogin(): FakeLibraryLogin | null {
  if (!isDevTools || typeof window === "undefined") return null;
  const v = window.__fakeLibraryLogin;
  return v === "out" || v === "in" ? v : null;
}

/** 決め方（テストしやすい ように 値だけで 決める）。 */
export function decideLibraryGate(input: {
  configured: boolean;
  ready: boolean;
  signedIn: boolean;
  fake: FakeLibraryLogin | null;
}): LibraryGate {
  if (input.fake) return input.fake === "in" ? "open" : "login";
  if (!input.configured) return "open";
  if (input.signedIn) return "open";
  // ログインの 様子を まだ 確かめて いる 間は 決めない（ログインした 人が 一瞬 止められない ように）
  return input.ready ? "login" : "checking";
}

/** いまの 見張りの 答え（画面の 部品が 使う）。 */
export function useLibraryGate(): LibraryGate {
  const ready = useAuth((s) => s.ready);
  const signedIn = useAuth((s) => Boolean(s.session));
  return decideLibraryGate({
    configured: isSupabaseConfigured,
    ready,
    signedIn,
    fake: fakeLibraryLogin(),
  });
}

/**
 * 空気読みの ゲームの 見張り（public/tools/kuuki-yomi/nexmax-gate.js）との 合図。
 * ゲームは 開くと 親に ASK を 送り、親は 見張りが 通った ときだけ OPEN を 返す。
 * OPEN が 1.5秒 来なければ、ゲームは 自分を 消す（アプリの 外で 開かれたら ライブラリへ もどす）。
 */
export const GATE_ASK_TYPE = "nexmax:gate-ask";
export const GATE_OPEN_TYPE = "nexmax:gate-open";
