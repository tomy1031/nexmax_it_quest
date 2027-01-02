import { SUPABASE_URL } from "@/lib/env";

/**
 * ネットの 無い 所で 開いて よい 印（管理者の 端末だけ。docs/design/35_オフラインの確認.md §3）。
 *
 * - ネットが ある ときに 本人と 管理者を 確かめた 端末にだけ 置く。14日で 切れる（ネットの ある 所で 開くと のびる）。
 * - ログインの 保存（Supabase）が 同じ 人で 残って いる ときだけ 使う。ログアウトすると 消える。
 * - 使うのは、Supabase に つながらない ときだけ。つながれば、いつもの 確かめ方に なる。
 * - DB の 中身は これでは 読めない・書けない（DB が 自分で 確かめる）。
 */
export interface OfflinePass {
  id: string;
  until: number;
}

const KEY = "nexmax-it-quest:offline-pass";
export const PASS_DAYS = 14;

/** Supabase が この 端末に 残した ログインの 持ち主。 */
function savedLoginId(): string | null {
  try {
    const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
    const raw = localStorage.getItem(`sb-${ref}-auth-token`);
    const v = raw ? (JSON.parse(raw) as { user?: { id?: unknown } } | null) : null;
    return typeof v?.user?.id === "string" ? v.user.id : null;
  } catch {
    return null;
  }
}

export function checkPass(raw: unknown, loginId: string | null, now: number): OfflinePass | null {
  const p = raw as Partial<OfflinePass> | null;
  if (!p || typeof p.id !== "string" || !p.id || typeof p.until !== "number") return null;
  if (p.id !== loginId) return null;
  // 切れた 物と、時計を もどして のばした 物は 使わない
  if (now > p.until || p.until - now > PASS_DAYS * 86_400_000 + 60_000) return null;
  return { id: p.id, until: p.until };
}

export function readPass(now = Date.now()): OfflinePass | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? checkPass(JSON.parse(raw), savedLoginId(), now) : null;
  } catch {
    return null;
  }
}

export function givePass(id: string, now = Date.now()): void {
  try {
    const pass: OfflinePass = { id, until: now + PASS_DAYS * 86_400_000 };
    localStorage.setItem(KEY, JSON.stringify(pass));
  } catch {
    /* 保存できない 端末では、ネットの 無い 所で 開けない だけ */
  }
}

export function dropPass(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* 同じ */
  }
}

const SEEN_KEY = "nexmax-it-quest:offline-seen";
/** 「つながらなかった」を 覚えて おく 長さ。 */
export const SEEN_MS = 30 * 60_000;

/**
 * 印で 開いた ことを 覚える。機内の Wi-Fi の ように「つながった ふり」を する 所では、
 * 開く たびに 同じ だけ 待たされるので、2回目からは 待たずに 開く（うしろで いつもどおり 確かめる）。
 */
export function markOffline(now: number | null = Date.now()): void {
  try {
    if (now === null) localStorage.removeItem(SEEN_KEY);
    else localStorage.setItem(SEEN_KEY, String(now));
  } catch {
    /* 覚えられない 端末では、毎回 待つ だけ */
  }
}

export function wasOffline(now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(SEEN_KEY) ?? 0);
    return at > 0 && at <= now && now - at < SEEN_MS;
  } catch {
    return false;
  }
}
