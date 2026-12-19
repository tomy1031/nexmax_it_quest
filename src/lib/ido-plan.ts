import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { IdoPlan } from "@/content/schema";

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
      name: "nexmax-it-quest:ido-plan",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
