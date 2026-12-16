import { create } from "zustand";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { BASE_URL, isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Google ログイン（Supabase）。設定が無いときは何もしない（デモモード）。
 * supabase-js は大きいので、ログインを使うときだけ読みこむ。
 *
 * Supabase は academy と同じプロジェクト（学生の Google ログインと、管理者の印を共通にする。tomy さん 2026-11-23
 * 「supabaseでのGoogleログインを可能にして欲しい」「DBで管理者の場合は管理者画面の表示を可能としたい」）。
 * 管理者の印は academy と同じ public.profiles.is_admin（本人は自分の行だけ読める。書きかえは DB が止める）。
 */

interface AuthState {
  ready: boolean;
  session: Session | null;
  email: string | null;
  /** DB で管理者になっている人か（profiles.is_admin）。ログインしていないときは false。 */
  isAdmin: boolean;
  /** ログインの道（Supabase）が使えないとき、その理由（画面に出す）。 */
  problem: "unreachable" | null;
}

export const useAuth = create<AuthState>(() => ({
  ready: !isSupabaseConfigured,
  session: null,
  email: null,
  isAdmin: false,
  problem: null,
}));

let client: Promise<SupabaseClient> | null = null;
let adminCheck = 0;

/** 音声の 既定値には、確認した 管理者の アカウントだけを 使う。 */
export function verifiedTeacherId(s: AuthState): string | null {
  return s.isAdmin ? (s.session?.user.id ?? null) : null;
}

/** Supabase の口（ログインした人として DB を読み書きするときにも使う）。 */
export function supabaseClient(): Promise<SupabaseClient> {
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
    }),
  );
  return client;
}

function applySession(session: Session | null, extra: Partial<AuthState> = {}): number {
  const check = ++adminCheck;
  useAuth.setState((previous) => ({
    ...extra,
    session,
    email: session?.user.email ?? null,
    // ログアウト・アカウントの 切りかえと 同時に、前の 人の 印を 消す。
    isAdmin: Boolean(session && previous.session?.user.id === session.user.id && previous.isAdmin),
  }));
  return check;
}

async function refreshAdmin(session: Session | null, check: number): Promise<void> {
  if (!session || check !== adminCheck) return;
  let isAdmin = false;
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", session.user.id)
      .maybeSingle();
    isAdmin = !error && data?.is_admin === true;
  } catch {
    // 読めない ときは、確認した 管理者として 扱わない。
  }
  // 別の 人に 入れかわった とき、古い 成功・失敗の どちらも 使わない。
  if (check !== adminCheck || useAuth.getState().session?.user.id !== session.user.id) return;
  useAuth.setState({ isAdmin });
}

/**
 * ログインの道（Supabase の Auth）が答えるかを先に見る。止まっているとき（無料の枠を超えた など）に、
 * Google の画面へ飛んでから 英語のエラーの画面で止まる、ということが ないように。
 */
async function loginServiceOk(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function initAuth(): Promise<void> {
  if (!isSupabaseConfigured) return;
  void loginServiceOk().then((ok) => {
    if (!ok) useAuth.setState({ problem: "unreachable" });
  });
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase.auth.getSession();
    const check = applySession(error ? null : data.session, {
      ready: true,
      ...(error ? { problem: "unreachable" as const } : {}),
    });
    void refreshAdmin(error ? null : data.session, check);
    supabase.auth.onAuthStateChange((_event, session) => {
      const nextCheck = applySession(session);
      // onAuthStateChange の中で待つと supabase-js が止まることがあるので、外で読む
      window.setTimeout(() => void refreshAdmin(session, nextCheck), 0);
    });
  } catch {
    useAuth.setState({ ready: true, problem: "unreachable" });
  }
}

export async function signInWithGoogle(): Promise<void> {
  const supabase = await supabaseClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // すでに Supabase に 許可した URL。戻ったら アプリの タイトルを 開く。
    options: { redirectTo: `${window.location.origin}${BASE_URL}settings` },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const supabase = await supabaseClient();
  await supabase.auth.signOut();
  ++adminCheck;
  useAuth.setState({ isAdmin: false });
}
