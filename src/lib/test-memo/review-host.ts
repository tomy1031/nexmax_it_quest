import { useSettings } from "@/lib/store";
import {
  addReviewed,
  loadMemos,
  newMemoId,
  patchMemo,
  useMemos,
  type Memo,
  type Priority,
} from "@/lib/test-memo/memo";
import { watchWhere, type Spotted, type WhereWatch } from "@/lib/test-memo/where-link";

/**
 * 画面共有の レビュー（tools/live-review）で 見つけた 物を、メモと 同じ 一覧に 入れる 係
 * （docs/design/35_オフラインの確認.md §5）。道具の 中から window.parent.__reviewHost と して 呼ばれる。
 * Gemini の キーは、設定の 画面の 物だけを 使う。
 */
interface Item {
  id: string;
  screen: string;
  summary: string;
  detail: string;
  priority: string;
  screenshot: string | null;
  said?: string;
}
export interface ReviewHost {
  key(): string;
  add(item: Item): void;
  update(item: Item): void;
  stop(): void;
}
/** いま 聞いた 答えを「この ときの 場所」と みなす 長さと、場所が まだ 無い ときに 待つ 長さ。 */
const NOW_MS = 2000;
const LATE_MS = 60_000;
const LEVEL: Record<string, Priority> = { 高: "high", 中: "mid", 低: "low" };
const OLD_ITEMS = "nexmax_live_review_items_v1";
const OLD_KEY = "nexmax_live_review_api_key_v1";
const OLD_DONE = "nexmax_live_review_items_moved";

const words = (x: Item) => ({
  title: x.summary,
  want: x.detail,
  priority: LEVEL[x.priority] ?? "mid",
});
const toBlob = (url: string | null) =>
  url
    ? fetch(url).then(
        (r) => r.blob(),
        () => null,
      )
    : Promise.resolve(null);

async function keep(x: Item, id: string, at: number, tabs?: WhereWatch): Promise<void> {
  const spot = tabs?.latest() ?? null;
  const asked = Date.now();
  const answer = tabs?.next(LATE_MS);
  await addReviewed(
    {
      id,
      at,
      // 場所が 分からない ときは、AI が 絵から 読んだ 画面の 名前
      where: spot?.where ?? { path: x.screen },
      screen: spot?.screen ?? "",
      ...words(x),
    },
    await toBlob(x.screenshot),
  );
  if (x.said) await patchMemo(id, { heard: x.said });
  // 一覧には すぐ 出す。場所は、答えが 来てから 入れる（いそがしい タブは 返事が おそい）
  void answer?.then((got: Spotted | null) => {
    if (got && (!spot || Date.now() - asked < NOW_MS))
      return patchMemo(id, { where: got.where, screen: got.screen });
  });
}

export function reviewHost(): ReviewHost {
  const tabs = watchWhere();
  const ids = new Map<string, { id: string; saved: Promise<void> }>();
  return {
    key: () => useSettings.getState().geminiKey.trim(),
    add(x) {
      let at = Date.now();
      const used = new Set([...ids.values()].map((v) => v.id));
      while (used.has(newMemoId(at))) at += 1;
      const id = newMemoId(at);
      ids.set(x.id, { id, saved: keep(x, id, at, tabs).catch(() => undefined) });
    },
    update(x) {
      const mine = ids.get(x.id);
      void mine?.saved.then(() => patchMemo(mine.id, words(x)));
    },
    stop: () => tabs.stop(),
  };
}

/** 前の 形で ためて あった 物（この ブラウザの 中だけ）を、1回だけ 一覧に 入れる。元の 物は 消さない。 */
export async function moveOldItems(): Promise<void> {
  try {
    // 前は 道具の 中に キーを 入れて いた。設定が 空なら、その キーを 設定へ 移す
    const key = localStorage.getItem(OLD_KEY)?.trim();
    if (key && !useSettings.getState().geminiKey.trim()) useSettings.setState({ geminiKey: key });
    if (key) localStorage.removeItem(OLD_KEY);
    if (!useMemos.getState().loaded) await loadMemos();
    const moved = new Set(JSON.parse(localStorage.getItem(OLD_DONE) ?? "[]") as string[]);
    for (const x of JSON.parse(localStorage.getItem(OLD_ITEMS) ?? "[]") as Item[]) {
      if (!x?.id || moved.has(x.id)) continue;
      const at = Number.parseInt(x.id, 10) || Date.now();
      let n = at;
      while (useMemos.getState().list.some((m: Memo) => m.id === newMemoId(n))) n += 1;
      await keep(x, newMemoId(n), at);
      moved.add(x.id);
      localStorage.setItem(OLD_DONE, JSON.stringify([...moved]));
    }
  } catch {
    /* 読めない 物は そのまま 残す */
  }
}
