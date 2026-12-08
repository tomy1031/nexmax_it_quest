import { create } from "zustand";

/**
 * 食品サンプルの ケースで、いま 見て いる サンプル（料理の id）。
 * 3D の 場面（SampleShopScene）が 大きく 見せ、画面の カード（SamplePick）が 名前と 説明を 出す。
 */
export const useSamplePick = create<{ openId: string | null }>(() => ({ openId: null }));

/** 台本が 待つ 合図（サンプルから 料理を 1つ 決めた）。 */
export const FOOD_CHOSEN = "food:chosen";
