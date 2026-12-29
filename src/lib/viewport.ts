import { useSyncExternalStore } from "react";

/**
 * 画面の 形の 決まり（docs/決まり/画面と3D.md「スマホの画面」）。どの 画面も ここだけを 見る。
 * はばの 数字では なく、「形」と「短い 辺」で 分ける。
 *
 * - tall … 縦長（スマホ・タブレットを 縦に 持つ）
 * - low  … 横長で 低い（スマホを 横に 持つ）
 * - wide … ふつう（PC・タブレットの 横。見た目を 変えない）
 *
 * <html data-shape="…" data-phone> に 書くので、CSS と Tailwind からは tall: low: phone: で 使える（src/styles/app.css）。
 */
export type Shape = "tall" | "low" | "wide";

export interface View {
  shape: Shape;
  /** 短い 辺が スマホの 大きさ。 */
  phone: boolean;
}

/** スマホを 横に した ときの 高さは、いちばん 大きい 物でも これより 低い。 */
const PHONE_MAX = 500;
/** これより 広い 横長は、低くても PC の 小さい 窓と 見る（形を 変えない）。 */
const PC_MIN = 1024;

export function viewOf(width: number, height: number): View {
  const phone = Math.min(width, height) <= PHONE_MAX && width < PC_MIN;
  return { shape: height > width ? "tall" : phone ? "low" : "wide", phone };
}

/** 3D を 描く 点の 数の いちばん 多い 所（これより 多い 画面では、点を あらく する）。 */
const PIXELS = 1_600_000;

/**
 * 3D の 細かさ（dpr）の 上限。PC の 横長は 今までと 同じ。
 * スマホは 点が 細かい（3倍）ので、そのまま 描くと 重い。短い 辺と 画質で 決める。
 * 「かるい」は、どの 画面でも 今までより 多く 描かない。
 */
export function dprRange(
  quality: "low" | "normal",
  width: number,
  height: number,
): [min: number, max: number] {
  if (quality === "low") return [0.75, 1];
  const { shape, phone } = viewOf(width, height);
  if (shape === "wide" && !phone) return [1, 1.5];
  const most = Math.sqrt(PIXELS / Math.max(1, width * height));
  return [1, Math.max(1, Math.min(phone ? 1.75 : 1.5, most))];
}

let now: View = { shape: "wide", phone: false };
const listeners = new Set<() => void>();

/** 字を 打って いる 所（キーボードが 出て、画面の 高さだけが ちぢむ）。 */
const typing = () =>
  /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "") ||
  (document.activeElement as HTMLElement | null)?.isContentEditable === true;

/**
 * 画面の 下に はりついた 箱（fixed）の 中で 打って いるか。--kb で ちぢまない ので、ブラウザの 動き
 * （打つ 所が 見える ように 画面を ずらす）に まかせる。
 */
const inFixed = () => {
  for (let el = document.activeElement; el; el = el.parentElement)
    if (getComputedStyle(el).position === "fixed") return true;
  return false;
};

/** これより 大きく かくれたら、キーボードが 出て いると 見る。 */
const KEYBOARD_MIN = 120;

/** アプリの はじめに 1回 呼ぶ。最初の 絵が 出る 前に 形を 決める。 */
export function startViewport(): void {
  const root = document.documentElement;
  let width = 0;

  const size = () => {
    // キーボードで 高さだけ ちぢんだ ときは、縦の スマホを「横」と まちがえない
    if (width === window.innerWidth && typing()) return;
    width = window.innerWidth;
    const next = viewOf(width, window.innerHeight);
    root.dataset.shape = next.shape;
    root.toggleAttribute("data-phone", next.phone);
    if (next.shape === now.shape && next.phone === now.phone) return;
    now = next;
    listeners.forEach((f) => f());
  };

  // iPhone の キーボードは 画面の 上に かぶさる（高さは 変わらない）。かくれた 分だけ アプリを 短く する（--kb）
  const vv = window.visualViewport;
  const keyboard = () => {
    if (!vv) return;
    const hidden = vv.scale > 1.01 ? 0 : window.innerHeight - vv.height;
    const kb = hidden > KEYBOARD_MIN && typing() && !inFixed() ? Math.round(hidden) : 0;
    const px = `${kb}px`;
    if (root.style.getPropertyValue("--kb") === px) return;
    root.style.setProperty("--kb", px);
    if (kb === 0) return;
    window.scrollTo(0, 0);
    window.requestAnimationFrame(() =>
      document.activeElement?.scrollIntoView({ block: "center", inline: "nearest" }),
    );
  };

  size();
  window.addEventListener("resize", size);
  // キーボードを しまった あと、向きが 変わって いれば 直す
  document.addEventListener("focusout", () => window.setTimeout(size, 300));
  vv?.addEventListener("resize", keyboard);
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** いまの 画面の 形（部品の 外から 見る とき）。 */
export const viewNow = (): View => now;

/** いまの 画面の 形（向きを 変えると 変わる）。 */
export function useView(): View {
  return useSyncExternalStore(
    subscribe,
    () => now,
    () => now,
  );
}
