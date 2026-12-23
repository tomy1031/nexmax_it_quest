/**
 * 今の 円の レート（1ドルが 何円か）を 無料の サービス Frankfurter から 読む（docs/design/27_買い物と印鑑.md §3）。
 * tomy さん 2026-12-23「無料のドル換算APIとかないすかね？」。
 *
 * - 読むのは、値段を くらべる 板を 出す ときだけ。1日 1回まで。読めたら 端末に 保存する。
 * - 待つのは 3秒まで。だめなら 保存して ある 値、それも 無ければ 決まった 値（161円・日付なし）で 進む。エラーは 出さない。
 * - 送るのは 下の URL だけ（名前などは 付けない）。鍵は いらない。
 */
export const RATE_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY";
const KEY = "nexmax-it-quest:rate";
export const RATE_WAIT_MS = 3000;
const MIN = 80;
const MAX = 300;

/** date は レートの 日（YYYY-MM-DD）。決まった 値の ときは 無い。 */
export interface Rate {
  yen: number;
  date?: string;
}
export const DEFAULT_RATE: Rate = { yen: 161 };

const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isYen = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= MIN && v <= MAX;

/** サービスの 答えを 確かめる。形か 数が おかしければ null。 */
export function parseRate(data: unknown): Rate | null {
  const d = data as { base?: unknown; date?: unknown; rates?: { JPY?: unknown } } | null;
  const yen = d?.rates?.JPY;
  if (d?.base !== "USD" || !isDate(d.date) || !isYen(yen)) return null;
  return { yen, date: d.date };
}

type Saved = Rate & { date: string; readOn: string };
function readSaved(storage: Pick<Storage, "getItem">): Saved | null {
  try {
    const s = JSON.parse(storage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    return s && isYen(s.yen) && isDate(s.date) && isDate(s.readOn) ? (s as Saved) : null;
  } catch {
    return null;
  }
}

const dayOf = (now: Date) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** 今の レート。かならず 答えを 返す（失敗しても 投げない）。 */
export async function loadRate(
  o: {
    fetchImpl?: typeof fetch;
    storage?: Pick<Storage, "getItem" | "setItem">;
    now?: Date;
    waitMs?: number;
  } = {},
): Promise<Rate> {
  const storage = o.storage ?? localStorage;
  const today = dayOf(o.now ?? new Date());
  const saved = readSaved(storage);
  const old: Rate = saved ? { yen: saved.yen, date: saved.date } : DEFAULT_RATE;
  if (saved?.readOn === today) return old;
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = (async () => {
      const res = await (o.fetchImpl ?? fetch)(RATE_URL, {
        signal: stop.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      return res.ok ? parseRate(await res.json()) : null;
    })();
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        stop.abort();
        resolve(null);
      }, o.waitMs ?? RATE_WAIT_MS);
    });
    // 時間切れの あとに 読みこみが 失敗しても、ここで 受ける
    const got = await Promise.race([read.catch(() => null), late]);
    if (!got) return old;
    try {
      storage.setItem(KEY, JSON.stringify({ ...got, readOn: today }));
    } catch {
      /* 保存できなくても、読めた 値は 使う */
    }
    return got;
  } catch {
    return old;
  } finally {
    clearTimeout(timer);
  }
}

/** ドルを 円に する（四捨五入）。 */
export const usdToYen = (usd: number, rate: Rate): number => Math.round(usd * rate.yen);
