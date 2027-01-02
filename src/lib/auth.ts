import { create } from "zustand";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { BASE_URL, isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { dropPass, givePass, markOffline, readPass, wasOffline } from "@/lib/offline/pass";
import { testMode } from "@/lib/test-mode";

/**
 * Google ログイン（Supabase）。設定が無いときは外部に接続しない。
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
  adminStatus: "checking" | "ready" | "unavailable";
  /** ログインの道（Supabase）が使えないとき、その理由（画面に出す）。 */
  problem: "unreachable" | null;
  /** 準備した 管理者の 端末を、ネットの 無い 所で 開いて いる（docs/design/35_オフラインの確認.md §3）。 */
  offline: boolean;
}

export const useAuth = create<AuthState>(() => ({
  ready: !isSupabaseConfigured,
  session: null,
  email: null,
  isAdmin: false,
  adminStatus: "ready",
  problem: null,
  offline: false,
}));

let client: Promise<SupabaseClient> | null = null;

/** 音声の既定値には、本人確認と講師権限の確認を終えたアカウントだけを使う。 */
export function verifiedTeacherId(s: AuthState): string | null {
  return s.isAdmin ? (s.session?.user.id ?? null) : null;
}

/**
 * ログインの 確かめを あきらめる までの 時間。8秒では、遅い 回線の 学生や 重い 機械で
 * 本当は つながって いるのに「つながりません」に なる ことが あった（2026-12-17 の CI で 何度も）。
 * 待って いる 間は「確かめて います」と 出て いるので、長めに 待つ。
 */
const AUTH_WAIT_MS = 20_000;

/** Supabase の口（ログインした人として DB を読み書きするときにも使う）。 */
export function supabaseClient(): Promise<SupabaseClient> {
  // ネットの 無い 所では 待たせず、すぐ「つながらない」と 返す（遊ぶのを 止めない。記録も 送らない）
  if (useAuth.getState().offline) return Promise.reject(new Error("offline"));
  return loginClient();
}

function loginClient(): Promise<SupabaseClient> {
  client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
    }),
  );
  return client;
}

async function refreshAdmin(session: Session, n: number): Promise<void> {
  const isCurrent = () =>
    n === verification && useAuth.getState().session?.access_token === session.access_token;
  const timeout = window.setTimeout(() => {
    if (isCurrent()) useAuth.setState({ isAdmin: false, adminStatus: "unavailable" });
  }, AUTH_WAIT_MS);
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", session.user.id)
      .maybeSingle();
    // 別の人に入れかわっていたら使わない
    if (!isCurrent()) return;
    const isAdmin = !error && data?.is_admin === true;
    useAuth.setState({ isAdmin, adminStatus: error ? "unavailable" : "ready" });
    // 準備した 端末の 印は、管理者だと 確かめる たびに 14日 のばす。管理者で なくなったら 消す
    if (isAdmin && readPass()) givePass(session.user.id);
    else if (!error && !isAdmin) dropPass();
  } catch {
    if (isCurrent()) useAuth.setState({ isAdmin: false, adminStatus: "unavailable" });
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * ログインの道（Supabase の Auth）が答えるかを先に見る。止まっているとき（無料の枠を超えた など）に、
 * Google の画面へ飛んでから 英語のエラーの画面で止まる、ということが ないように。
 */
async function loginServiceOk(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(AUTH_WAIT_MS),
    });
    await res.text?.().catch(() => "");
    return res.ok;
  } catch {
    return false;
  }
}

let verification = 0;
let eventGeneration = 0;

function clearSession() {
  ++verification;
  ++eventGeneration;
  useAuth.setState({
    ready: true,
    session: null,
    email: null,
    isAdmin: false,
    adminStatus: "ready",
    offline: false,
  });
  testMode.offline = false;
}

/**
 * Supabase に つながらない とき。準備した 管理者の 端末だけは、印（offline-pass）で 開く。
 * ほかの 端末は いままで どおり 開かない（「つながりません」を 出す）。
 */
function unreachable(): void {
  if (openOffline()) return;
  clearSession();
  useAuth.setState({ problem: "unreachable" });
}

function openOffline(): boolean {
  const pass = readPass();
  if (!pass) return false;
  // もう 本人を 確かめた あとに 切れた ときは、そのまま 続ける
  if (useAuth.getState().session) return true;
  testMode.offline = true;
  markOffline();
  useAuth.setState({
    ready: true,
    // DB には つながない。名前だけの 形（access_token は 空なので、ネットが 戻ると 必ず 確かめ直す）
    session: {
      access_token: "",
      refresh_token: "",
      token_type: "bearer",
      expires_in: 0,
      user: { id: pass.id, aud: "", app_metadata: {}, user_metadata: {}, created_at: "" },
    },
    email: null,
    isAdmin: true,
    adminStatus: "ready",
    problem: null,
    offline: true,
  });
  return true;
}

/** 端末に保存した情報だけで体験を開かない。Supabase が本人を確かめたあとに状態を渡す。 */
async function verifySession(supabase: SupabaseClient, session: Session | null): Promise<void> {
  if (!session) {
    clearSession();
    return;
  }
  const current = useAuth.getState().session;
  if (current?.access_token === session.access_token) return;
  if (current && current.user.id !== session.user.id) {
    useAuth.setState({
      ready: false,
      session: null,
      email: null,
      isAdmin: false,
      adminStatus: "checking",
    });
  }
  const n = ++verification;
  const deadline = window.setTimeout(() => {
    if (n === verification) unreachable();
  }, AUTH_WAIT_MS);
  try {
    const { data, error } = await supabase.auth.getUser(session.access_token);
    if (n !== verification) return;
    if (error && (!error.status || error.status >= 500)) {
      unreachable();
      return;
    }
    if (error || !data.user || data.user.id !== session.user.id) {
      clearSession();
      return;
    }
    const verified = { ...session, user: data.user };
    useAuth.setState({
      ready: true,
      session: verified,
      email: data.user.email ?? null,
      isAdmin: false,
      adminStatus: "checking",
      problem: null,
      offline: false,
    });
    testMode.offline = false;
    markOffline(null);
    void refreshAdmin(verified, n);
  } catch {
    if (n === verification) unreachable();
  } finally {
    window.clearTimeout(deadline);
  }
}

/** 準備した 端末で、つながるかを 待つ 時間（機内の Wi-Fi の ように「つながった ふり」を する 所が ある）。 */
const PASS_WAIT_MS = 6_000;

export async function initAuth(): Promise<void> {
  if (!isSupabaseConfigured) return;
  watchNetwork();
  if (readPass()) {
    if (!navigator.onLine && openOffline()) return;
    // 少し 前に つながらなかった 所では、先に 開いて、うしろで 確かめる
    if (wasOffline()) openOffline();
    window.setTimeout(() => {
      if (!useAuth.getState().session) openOffline();
    }, PASS_WAIT_MS);
  }
  await startLogin();
}

/** 準備した 端末で、遊んで いる 間に ネットが 切れた・戻った とき（印の 無い 端末では 何も しない）。 */
function watchNetwork(): void {
  window.addEventListener("offline", () => {
    if (!useAuth.getState().session || !readPass()) return;
    testMode.offline = true;
    useAuth.setState({ offline: true });
  });
  window.addEventListener("online", () => {
    const { offline, session } = useAuth.getState();
    if (!offline) return;
    testMode.offline = false;
    useAuth.setState({ offline: false });
    navigator.serviceWorker?.controller?.postMessage("online");
    // 印だけで 開いて いた ときは、いつもの とおり Supabase で 確かめ直す
    if (!session?.access_token) void startLogin();
  });
}

let watching = false;

async function startLogin(): Promise<void> {
  void loginServiceOk().then((ok) => {
    if (ok || useAuth.getState().session) return;
    if (!openOffline()) useAuth.setState({ problem: "unreachable" });
  });
  try {
    const supabase = await loginClient();
    const { data, error } = await supabase.auth.getSession();
    if (error && (!error.status || error.status >= 500)) {
      // 期限の 切れた ログインは、つながらないと 読み直せない
      if (!data.session && openOffline()) return;
      if (!useAuth.getState().offline) useAuth.setState({ problem: "unreachable" });
    }
    const first = verifySession(supabase, data.session);
    if (watching) {
      await first;
      return;
    }
    watching = true;
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") return;
      if (!session) {
        clearSession();
        return;
      }
      if (useAuth.getState().session?.access_token === session.access_token) return;
      // 遅い本人・管理者の確認で、ログアウトや新しいアカウントの状態が戻らないようにする。
      ++verification;
      const eventId = ++eventGeneration;
      const current = useAuth.getState().session;
      if (current && current.user.id !== session.user.id)
        useAuth.setState({
          ready: false,
          session: null,
          email: null,
          isAdmin: false,
          adminStatus: "checking",
        });
      // Supabase の通知の中では認証の処理を待たない。
      window.setTimeout(() => {
        if (eventId === eventGeneration) void verifySession(supabase, session);
      }, 0);
    });
    await first;
  } catch {
    unreachable();
  }
}

export async function signInWithGoogle(): Promise<void> {
  const supabase = await loginClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // すでに Supabase に 許可した URL。戻ったら アプリの タイトルを 開く。
    options: { redirectTo: `${window.location.origin}${BASE_URL}settings` },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const supabase = await loginClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  dropPass();
  clearSession();
}
