import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { idoPlan, type IdoPlan } from "@/content/schema";
import { judgeIdoStoryRule } from "@/lib/ido";

/**
 * 企画シート（IdoPlan。docs/design/11_三つの働き方.md §4-4）の 端末の 保存。DB には 送らない（§4-8）。
 * 現地調査（ido-chosa）で スポットと 立て札の 場所を 書き、あとの ido-kikaku で 物語・値段・店・ごほうびを 書く。
 * 画面に よらない 計算だけ（tests/ido.test.ts）。
 */

export const IDO_SPOT_MAX = 5;

export function emptyIdoPlan(placeId: string): IdoPlan {
  return {
    placeId,
    teamName: "",
    spots: [],
    reason: "",
    freeSpotId: "",
    price: 0,
    shops: [],
    reward: "",
  };
}

/** 選んだ スポットを 入れる（前に 書いた 物語・立て札は、同じ スポットなら 残す）。 */
export function withPicked(
  plan: IdoPlan,
  picked: readonly { id: string; name: string }[],
): IdoPlan {
  const spots = picked.slice(0, IDO_SPOT_MAX).map((p) => {
    const old = plan.spots.find((s) => s.id === p.id);
    return old ? { ...old, name: p.name } : { id: p.id, name: p.name, story: [], qr: null };
  });
  return { ...plan, spots };
}

export function withQr(plan: IdoPlan, id: string, qr: { x: number; z: number } | null): IdoPlan {
  return { ...plan, spots: plan.spots.map((s) => (s.id === id ? { ...s, qr } : s)) };
}

/** 立て札を まだ 置いて いない 最初の スポット（全部 置いたら -1）。 */
export function firstUnplaced(plan: IdoPlan): number {
  return plan.spots.findIndex((s) => !s.qr);
}

// ── 物語と 売り方（ido-kikaku。docs/design/19_案件の構成.md §25） ──

/** 企画シートの タブ（1つの 画面に 1つの こと）。 */
export const IDO_TABS = ["story", "free", "price", "shop", "reward"] as const;
export type IdoTab = (typeof IDO_TABS)[number];

/** ステージの 中で 開く ときの mode（story1 は 最初の スポットだけ）。 */
export type IdoPlanMode = "story1" | IdoTab;

export function parsePlanMode(mode: string | undefined): IdoPlanMode {
  if (mode === "story1") return mode;
  return (IDO_TABS as readonly string[]).includes(mode ?? "") ? (mode as IdoTab) : "story";
}

export const tabOfMode = (m: IdoPlanMode): IdoTab => (m === "story1" ? "story" : m);

/** スポットが まだ 無い（現地調査を とばした・端末を 替えた）ときに 入れる 5つ。 */
export function withDefaultSpots(
  plan: IdoPlan,
  placeId: string,
  candidates: readonly { id: string; name: string }[],
): IdoPlan {
  const base = plan.placeId === placeId ? plan : emptyIdoPlan(placeId);
  if (base.spots.length > 0) return base;
  return withPicked(base, candidates.slice(0, IDO_SPOT_MAX));
}

export function withStory(plan: IdoPlan, id: string, story: readonly string[]): IdoPlan {
  return {
    ...plan,
    spots: plan.spots.map((s) => (s.id === id ? { ...s, story: story.slice(0, 3) } : s)),
  };
}

/** チームの モード: スポットを 自分たちで 書いて 足す（5つまで。同じ 名前は 足さない）。 */
export function withTeamSpot(plan: IdoPlan, rawName: string): IdoPlan {
  const name = rawName.normalize("NFKC").trim();
  if (!name || plan.spots.length >= IDO_SPOT_MAX) return plan;
  if (plan.spots.some((s) => s.name === name)) return plan;
  let n = plan.spots.length + 1;
  while (plan.spots.some((s) => s.id === `team-${n}`)) n += 1;
  return { ...plan, spots: [...plan.spots, { id: `team-${n}`, name, story: [], qr: null }] };
}

export function withoutSpot(plan: IdoPlan, id: string): IdoPlan {
  return {
    ...plan,
    spots: plan.spots.filter((s) => s.id !== id),
    freeSpotId: plan.freeSpotId === id ? "" : plan.freeSpotId,
  };
}

export function toggleShop(plan: IdoPlan, shop: string): IdoPlan {
  return {
    ...plan,
    shops: plan.shops.includes(shop) ? plan.shops.filter((x) => x !== shop) : [...plan.shops, shop],
  };
}

/** チームの モードの 店は「種類:名前」で 持つ（大阪城は 用意した 店の id）。 */
export function teamShopKey(kind: string, rawName: string): string {
  return `${kind}:${rawName.normalize("NFKC").trim()}`;
}

export function splitTeamShop(key: string): { kind: string; name: string } {
  const i = key.indexOf(":");
  return i < 0 ? { kind: "", name: key } : { kind: key.slice(0, i), name: key.slice(i + 1) };
}

/** 決まりで「いつ・だれが・何を」が そろった スポットか。 */
export function storyOk(story: readonly string[]): boolean {
  return judgeIdoStoryRule(story).miss === null;
}

/** ステージで 学生が 書く 物語の 数（ほかの スポットには、あとで 事実の カードの 文が 入る）。 */
export const IDO_STORY_NEED = 2;

/** まだ 書いて いない スポットに、事実の カードの 文を 入れる（学生が 書いた 物は 変えない）。 */
export function withFactStories(
  plan: IdoPlan,
  facts: readonly { id: string; text: string; more?: string }[],
): IdoPlan {
  return {
    ...plan,
    spots: plan.spots.map((s) => {
      const f = facts.find((x) => x.id === s.id);
      if (!f || s.story.some((l) => l.trim())) return s;
      return { ...s, story: f.more ? [f.text, f.more] : [f.text] };
    }),
  };
}

/** タブごとに、終わったか（ステージの「次へ」と、タブの ✓）。okIds は 確かめて OK に なった スポット。need は 書く 物語の 数（無ければ 全部）。 */
export function tabDone(
  plan: IdoPlan,
  tab: IdoTab,
  okIds: ReadonlySet<string>,
  need: number = IDO_SPOT_MAX,
): boolean {
  switch (tab) {
    case "story":
      return (
        plan.spots.length > 0 &&
        plan.spots.filter((s) => okIds.has(s.id)).length >= Math.min(need, plan.spots.length)
      );
    case "free":
      return plan.spots.some((s) => s.id === plan.freeSpotId);
    case "price":
      return plan.price > 0;
    case "shop":
      return plan.shops.length > 0;
    case "reward":
      return plan.reward.trim().length > 0;
  }
}

// ── ファイルに 書き出す・読みこむ（チームの モードで、ほかの パソコンへ 渡す。§25-5） ──

export const PLAN_FILE_KIND = "nexmax-ido-plan";

export interface PlanFile {
  kind: typeof PLAN_FILE_KIND;
  version: 1;
  savedAt: string;
  plan: IdoPlan;
}

export function planToFile(plan: IdoPlan, savedAt: string): string {
  const file: PlanFile = { kind: PLAN_FILE_KIND, version: 1, savedAt, plan };
  return JSON.stringify(file, null, 2);
}

/** 読みこんだ 文字から 企画シートを 取り出す（形が 合わなければ null）。 */
export function planFromFile(text: string): IdoPlan | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const body =
    raw && typeof raw === "object" && "plan" in raw ? (raw as { plan: unknown }).plan : raw;
  const parsed = idoPlan.safeParse(body);
  return parsed.success ? parsed.data : null;
}

/** 企画シートの 端末の 保存の 名前（発表の カードも ここから 読む。src/lib/happyo.ts）。 */
export const IDO_PLAN_STORAGE = "nexmax-it-quest:ido-plan";

interface PlanStore {
  plan: IdoPlan;
  save: (plan: IdoPlan) => void;
}

export const useIdoPlan = create<PlanStore>()(
  persist(
    (set) => ({
      plan: emptyIdoPlan("osaka-castle"),
      save: (plan) => set({ plan }),
    }),
    {
      name: IDO_PLAN_STORAGE,
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
