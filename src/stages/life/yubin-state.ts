/**
 * 不在票と 再配達の ステージの 見た目の 状態（台本の fx で 変わる）。画面に よらない 計算だけ（tests/yubin.test.ts で 見る）。
 * docs/design/08_ランチと飲み会.md §5-7。
 * 前半（s01〜s03）は マンションの 郵便受け（YubinScene）、s04 は 自分の 部屋（HomeScene の yubin）。
 * s05（本人限定受取）は 郵便局の 窓口（HonninParts.tsx）、s06（置き配）は もう 一度 マンションの 前（OkihaiParts.tsx）。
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
  // 本人限定受取（s05。HonninParts.tsx）
  "honnin-tsuchi",
  "honnin-shimau",
  "honnin-cards",
  "honnin-dasu",
  "honnin-ura",
  "honnin-futo",
  // 置き配（s06。OkihaiParts.tsx）
  "okihai-phone",
  "okihai-oku",
  "okihai-yoru",
  "okihai-kami",
  "okihai-aku",
  "okihai-toru",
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

/**
 * 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。s04・s05 は 部屋と 郵便局なので 何も しない。
 * s06 は ちがう 週の 夜なので、郵便受けは しまって いる（不在票も 無い）。
 */
export const YUBIN_DONE_AT: Record<string, string[]> = {
  "s02-yomu": ["open-posuto", "take-slip"],
  "s03-saihaitatsu": ["open-posuto", "take-slip"],
  "s06-okihai": [],
};

/** 本人限定受取（s05）の 窓口の 様子。 */
export interface HonninState {
  /** うかんで いる お知らせの 紙。 */
  paper: boolean;
  /** 台の 上の カード。none = まだ・choose = 3まい・omote = 在留カードを 出した・ura = うらを 見せた。 */
  cards: "none" | "choose" | "omote" | "ura";
  /** 受け取った 封筒。 */
  envelope: boolean;
}
export const initialHonnin = (): HonninState => ({ paper: false, cards: "none", envelope: false });
export function applyHonninFx(s: HonninState, id: string): HonninState {
  switch (id) {
    case "honnin-tsuchi":
      return { ...s, paper: true };
    case "honnin-shimau":
      return { ...s, paper: false };
    case "honnin-cards":
      return { ...s, cards: "choose" };
    case "honnin-dasu":
      return { ...s, cards: "omote" };
    case "honnin-ura":
      return { ...s, cards: "ura" };
    case "honnin-futo":
      return { ...s, cards: "none", envelope: true };
    default:
      return s;
  }
}

/** 置き配（s06）の マンションの 前の 様子。 */
export interface OkihaiState {
  /** スマホの 知らせ（荷物が 届く）。 */
  phone: boolean;
  /** 荷物を 置く 所を 決めた。 */
  placed: boolean;
  /** 次の 夜（郵便受けに 紙が ある）。 */
  yoru: boolean;
  /** 紙を 手に 取った（ボックスの 前に うかぶ）。 */
  paper: boolean;
  /** 郵便受けの ふたが 開いて いる。 */
  opened: boolean;
  /** 3番の とびら。 */
  door: "closed" | "open";
  /** 荷物を 取った。 */
  taken: boolean;
}
export const initialOkihai = (): OkihaiState => ({
  phone: false,
  placed: false,
  yoru: false,
  paper: false,
  opened: false,
  door: "closed",
  taken: false,
});
export function applyOkihaiFx(s: OkihaiState, id: string): OkihaiState {
  switch (id) {
    case "okihai-phone":
      return { ...s, phone: true };
    case "okihai-oku":
      return { ...s, phone: false, placed: true };
    case "okihai-yoru":
      return { ...s, placed: false, yoru: true };
    case "okihai-kami":
      return { ...s, paper: true, opened: true };
    case "okihai-aku":
      return { ...s, paper: false, door: "open" };
    case "okihai-toru":
      return { ...s, taken: true };
    default:
      return s;
  }
}

/** 宅配ボックスの 番号（紙に 書いて ある もの。作り物）。 */
export const BOX_NO = "3";
export const BOX_PIN = "4826";

/** 宅配ボックスの 操作の 画面。step = 今 打つ もの・input = 打った 数字。 */
export interface BoxPad {
  step: "box" | "pin";
  input: string;
}
export const initialPad = (): BoxPad => ({ step: "box", input: "" });
/** けたの 数（ボックス番号は 1けた・暗証番号は 4けた）。 */
export const padMax = (p: BoxPad): number => (p.step === "box" ? BOX_NO : BOX_PIN).length;
/**
 * ボタン 1つ（0〜9・clear・ok）を 押す。event は 台本に 知らせる 合図
 * （box-ok = 開いた・box-ng-no = ボックス番号が ちがう・box-ng-pin = 暗証番号が ちがう）。空の まま ok を 押しても 何も 起きない。
 */
export function pressPad(p: BoxPad, key: string): { pad: BoxPad; event?: string } {
  if (key === "clear") return { pad: p.input ? { ...p, input: "" } : initialPad() };
  if (/^\d$/.test(key))
    return p.input.length < padMax(p) ? { pad: { ...p, input: p.input + key } } : { pad: p };
  if (key !== "ok" || !p.input) return { pad: p };
  if (p.step === "box")
    return p.input === BOX_NO
      ? { pad: { step: "pin", input: "" } }
      : { pad: initialPad(), event: "box-ng-no" };
  return p.input === BOX_PIN
    ? { pad: { ...p }, event: "box-ok" }
    : { pad: { step: "pin", input: "" }, event: "box-ng-pin" };
}
