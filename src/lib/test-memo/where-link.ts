import { whereNow, type Where } from "@/lib/test-memo/memo";
import { screenText } from "@/lib/test-memo/picture";

/**
 * ほかの タブで 遊んで いる 画面の 場所を、画面共有の レビュー（/admin/live-review）に 知らせる。
 * 共有した 絵だけでは、どの 住所の 画面か 分からない ため（tomy さん 2027-01-02）。同じ ブラウザの 中だけで 使う。
 */
export interface Spotted {
  where: Where;
  screen: string;
  /** 見えて いるか・さいごに さわった 時。 */
  seen: boolean;
  at: number;
}
const NAME = "nexmax-it-quest:where";

export function answerWhere(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const line = new BroadcastChannel(NAME);
  let at = Date.now();
  const touch = () => (at = Date.now());
  window.addEventListener("pointerdown", touch, true);
  window.addEventListener("keydown", touch, true);
  line.onmessage = (e: MessageEvent<unknown>) => {
    // 聞いて いる 方（レビューの 画面）は 答えない
    if (e.data !== "where" || window.location.pathname.includes("/admin/live-review")) return;
    line.postMessage({
      where: whereNow(),
      screen: screenText(),
      seen: document.visibilityState === "visible",
      at,
    } satisfies Spotted);
  };
  return () => {
    window.removeEventListener("pointerdown", touch, true);
    window.removeEventListener("keydown", touch, true);
    line.close();
  };
}

/** さいごの 答えを 使って よい 長さ。 */
const FRESH_MS = 15_000;
const ASK_EVERY_MS = 3000;

export interface WhereWatch {
  /** さいごに 分かった 場所（古ければ null）。 */
  latest(): Spotted | null;
  /** いま 聞いて、つぎに 来た 答え（ms 待っても 来なければ null）。 */
  next(ms: number): Promise<Spotted | null>;
  stop(): void;
}

/**
 * 遊んで いる タブの 場所を 聞きつづける。要る ときだけ 聞くと、3D で いそがしい タブの 返事が 間に 合わない
 * （2027-01-02 の テストで 分かった）。いくつも あれば、見えて いる 方・さいごに さわった 方を 使う。
 */
export function watchWhere(): WhereWatch {
  if (typeof BroadcastChannel === "undefined")
    return { latest: () => null, next: () => Promise.resolve(null), stop: () => undefined };
  const line = new BroadcastChannel(NAME);
  const waits = new Set<(x: Spotted) => void>();
  let best: Spotted | null = null;
  let came = 0;
  const fresh = () => (best && Date.now() - came < FRESH_MS ? best : null);
  line.onmessage = (e: MessageEvent<Spotted | "where">) => {
    const x = e.data;
    if (typeof x !== "object") return;
    const old = fresh();
    if (old && (Number(x.seen) - Number(old.seen) || x.at - old.at) < 0) return;
    best = x;
    came = Date.now();
    for (const f of waits) f(x);
    waits.clear();
  };
  const ask = () => line.postMessage("where");
  ask();
  const timer = window.setInterval(ask, ASK_EVERY_MS);
  return {
    latest: fresh,
    next: (ms) =>
      new Promise((ok) => {
        waits.add(ok);
        window.setTimeout(() => {
          waits.delete(ok);
          ok(null);
        }, ms);
        ask();
      }),
    stop: () => {
      window.clearInterval(timer);
      line.close();
    },
  };
}
