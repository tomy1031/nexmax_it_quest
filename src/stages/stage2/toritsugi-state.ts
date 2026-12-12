import { create } from "zustand";

/**
 * 電話の 取り次ぎ（ステージ id "toritsugi"。docs/design/12_1日目の流れ.md §1-10-1）の 3D の 様子。画面に よらない 形（tests/toritsugi.test.ts）。
 * 台本の fx を 1つずつ 当てて 変わる。とちゅうの 場面から 始めた ときは TORITSUGI_DONE_AT の fx を 先に 当てる。
 */
export interface ToritsugiScene {
  /** ヘンディさんが 下の コンビニに 行って いて、席に いない。 */
  hendyOut: boolean;
  /** 電話が 保留中（オレンジの 光・保留の 音楽）。 */
  hold: boolean;
}

export function initialToritsugi(): ToritsugiScene {
  return { hendyOut: false, hold: false };
}

/** 台本の fx 1つを 当てる。知らない fx は そのまま。 */
export function applyToritsugiFx(s: ToritsugiScene, id: string): ToritsugiScene {
  switch (id) {
    case "hendy-out":
      return { ...s, hendyOut: true };
    case "hendy-back":
      return { ...s, hendyOut: false };
    case "hold-on":
      return { ...s, hold: true };
    case "hold-off":
      return { ...s, hold: false };
    default:
      return s;
  }
}

/** 場面の はじめに もう 終わって いる 演出（とちゅうから 始めた とき）。 */
export const TORITSUGI_DONE_AT: Record<string, readonly string[]> = {
  "s01-orei": [],
  "s02-denwa": ["hendy-out"],
  "s03-tsutaeru": ["hendy-out"],
};

/** 場面の はじめの 様子。 */
export const toritsugiAt = (sectionId: string): ToritsugiScene =>
  (TORITSUGI_DONE_AT[sectionId] ?? []).reduce(applyToritsugiFx, initialToritsugi());

/** 3D の 様子（denwa-parts.tsx が 書き、OfficeFloorScene が ヘンディさんを 出すかに 使う）。 */
export const useToritsugiScene = create<ToritsugiScene>(() => initialToritsugi());
