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
/** 3D が 動いて いる タブは 返事が おそい。見えて いる タブが 答えたら、ほかの 返事は 少しだけ 待つ。 */
const WAIT_MS = 2000;
const MORE_MS = 150;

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

/** いま 遊んで いる タブの 場所（見えて いる 方・さいごに さわった 方）。無ければ null。 */
export function askWhere(): Promise<Spotted | null> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(null);
  return new Promise((ok) => {
    const line = new BroadcastChannel(NAME);
    let best: Spotted | null = null;
    line.onmessage = (e: MessageEvent<Spotted | "where">) => {
      const x = e.data;
      if (typeof x !== "object") return;
      const rank = best ? Number(x.seen) - Number(best.seen) || x.at - best.at : 1;
      if (rank > 0) best = x;
      if (x.seen) window.setTimeout(end, MORE_MS);
    };
    const end = () => {
      line.close();
      ok(best);
    };
    window.setTimeout(end, WAIT_MS);
    line.postMessage("where");
  });
}
