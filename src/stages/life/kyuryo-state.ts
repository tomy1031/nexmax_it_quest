/**
 * はじめての 給料明細（ステージ id "kyuryo"。docs/design/08_ランチと飲み会.md §5-8）の 3D の 様子。画面に よらない 形（tests/kyuryo.test.ts）。
 * 台本の fx を 1つずつ 当てて 変わる。復習で とちゅうの 場面から 始めた ときは KYURYO_DONE_AT の fx を 先に 当てる。
 */

export type KyuryoPhone = "off" | "bank" | "kakei" | "kakei-done";

export interface KyuryoState {
  /** 机の 上の スマホの 画面（銀行の 振込の 知らせ・予算の アプリ）。 */
  phone: KyuryoPhone;
  /** 机の 上に 給与明細の 紙が ある。 */
  slip: boolean;
}

export function initialKyuryo(): KyuryoState {
  return { phone: "off", slip: false };
}

/** 台本の fx 1つを 当てる。知らない fx は そのまま。 */
export function applyKyuryoFx(s: KyuryoState, id: string): KyuryoState {
  switch (id) {
    case "bank":
      return { ...s, phone: "bank" };
    case "slip":
      return { ...s, slip: true };
    case "kakei":
      return { ...s, phone: "kakei" };
    case "kakei-done":
      return { ...s, phone: "kakei-done" };
    default:
      return s;
  }
}

/** 場面の はじめに もう 終わって いる 演出（とちゅうから 始めた とき）。 */
export const KYURYO_DONE_AT: Record<string, readonly string[]> = {
  "s01-kyuryobi": [],
  "s02-meisai": ["bank"],
  "s03-keisan": ["bank", "slip"],
  "s04-yosan": ["bank", "slip"],
};
