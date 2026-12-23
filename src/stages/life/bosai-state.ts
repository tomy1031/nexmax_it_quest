/**
 * 地震の そなえ（ステージ id "bosai"。docs/design/08_ランチと飲み会.md §5-6）の 3D の 様子。画面に よらない 形（tests/bosai.test.ts）。
 * 台本の fx を 1つずつ 当てて 変わる。復習で とちゅうの 場面から 始めた ときは BOSAI_DONE_AT の fx を 先に 当てる。
 */

export type PhoneScreen = "off" | "eew" | "anpi" | "anpi-done";

export interface BosaiState {
  /** 机の 上の スマホ（オフィス）・うかぶ スマホ（公園）の 画面。 */
  phone: PhoneScreen;
  /** 自分と ヘンディさんが 机の 下に いる。 */
  under: boolean;
  /** ゆれて いる 間。 */
  shaking: boolean;
  /** ゆれで 書類や ファイルが 床に 落ちた。 */
  fallen: boolean;
  /** ストーブが ついて いる。 */
  stoveOn: boolean;
  /** 非常口の ドアが 開いて いる。 */
  doorOpen: boolean;
}

export function initialBosai(): BosaiState {
  return {
    phone: "off",
    under: false,
    shaking: false,
    fallen: false,
    stoveOn: true,
    doorOpen: false,
  };
}

/** 台本の fx 1つを 当てる。知らない fx は そのまま（ほかの 場面の fx を 受けても こわれない）。 */
export function applyBosaiFx(s: BosaiState, id: string): BosaiState {
  switch (id) {
    case "eew":
      return { ...s, phone: "eew" };
    case "under":
      return { ...s, under: true };
    case "shake":
      return { ...s, shaking: true };
    case "shake-stop":
      return { ...s, shaking: false };
    case "fallen":
      return { ...s, fallen: true, shaking: false };
    case "stand":
      return { ...s, under: false, shaking: false };
    case "stove-off":
      return { ...s, stoveOn: false };
    case "door-open":
      return { ...s, doorOpen: true };
    case "anpi-phone":
      return { ...s, phone: "anpi" };
    case "anpi-sent":
      return { ...s, phone: "anpi-done" };
    default:
      return s;
  }
}

/** 場面の はじめに もう 終わって いる 演出（とちゅうから 始めた とき）。 */
export const BOSAI_DONE_AT: Record<string, readonly string[]> = {
  "s01-yure": [],
  "s02-ato": ["eew", "fallen"],
  "s03-kanban": [],
  "s04-anpi": [],
  // 家での そなえ（自分の 部屋。様子は sonae-state.ts）
  "s05-ie": [],
};

/** ゆれの 大きさ（メートル）。3D を 軽く して いる 人・動きを へらす 設定の 人は 0（ゆれなしで 進む）。 */
export function shakeAmp(opts: { quality: "normal" | "low"; reducedMotion: boolean }): number {
  if (opts.quality === "low" || opts.reducedMotion) return 0;
  return 0.045;
}
