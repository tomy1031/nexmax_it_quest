/**
 * 不在票と 再配達の ステージの 見た目の 状態（台本の fx で 変わる）。画面に よらない 計算だけ（tests/yubin.test.ts で 見る）。
 * docs/design/08_ランチと飲み会.md §5-5。
 * 前半（s01〜s03）は マンションの 郵便受け（YubinScene）、後半（s04）は 自分の 部屋（HomeScene の yubin）。
 */

export interface YubinState {
  /** 203の 郵便受けの ふた。 */
  posuto: "closed" | "open";
  /** 不在票。in = 郵便受けの 中・float = 手に 取って 目の 前に うかぶ。 */
  slip: "in" | "float";
  /** スマホの 画面（再配達の 受付 完了）。 */
  phone: boolean;
  /** インターホンの 画面。ring = 鳴って いる・on = 話して いる。 */
  monitor: "off" | "ring" | "on";
  /** 玄関の ドア と 配達の 人。 */
  door: "closed" | "open";
  /** 封筒（書留）。carrier = 配達の 人が 持つ・held = 自分が 持つ・open = 開けた（カードが 出る）。 */
  envelope: "carrier" | "held" | "open";
}

export function initialYubin(): YubinState {
  return {
    posuto: "closed",
    slip: "in",
    phone: false,
    monitor: "off",
    door: "closed",
    envelope: "carrier",
  };
}

export const YUBIN_FX = [
  "open-posuto",
  "take-slip",
  "phone-done",
  "ring",
  "intercom-on",
  "intercom-off",
  "open-door",
  "receive",
  "close-door",
  "open-envelope",
] as const;

export function applyYubinFx(s: YubinState, id: string): YubinState {
  switch (id) {
    case "open-posuto":
      return { ...s, posuto: "open" };
    case "take-slip":
      return { ...s, posuto: "open", slip: "float" };
    case "phone-done":
      return { ...s, phone: true };
    case "ring":
      return { ...s, monitor: "ring" };
    case "intercom-on":
      return { ...s, monitor: "on" };
    case "intercom-off":
      return { ...s, monitor: "off" };
    case "open-door":
      return { ...s, monitor: "off", door: "open" };
    case "receive":
      return { ...s, envelope: "held" };
    case "close-door":
      return { ...s, door: "closed" };
    case "open-envelope":
      return { ...s, envelope: "open" };
    default:
      return s;
  }
}

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。s04 は 部屋なので 何も しない。 */
export const YUBIN_DONE_AT: Record<string, string[]> = {
  "s02-yomu": ["open-posuto", "take-slip"],
  "s03-saihaitatsu": ["open-posuto", "take-slip"],
};
