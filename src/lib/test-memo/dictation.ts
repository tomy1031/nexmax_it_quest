import type { UiKey } from "@/lib/t";

/**
 * 端末の 音声入力の 始め方（字の メモの 中に 出す）。始める ボタンは 端末の 側に あり、アプリからは 押せない。
 * iPad の Safari は Mac と 名乗るので、指で さわれるかで 分ける。
 */
export function dictationHint(
  nav: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator,
): UiKey | null {
  if (/iPad|iPhone|Android/.test(nav.userAgent)) return "tmemo.dictateTouch";
  if (!/Macintosh/.test(nav.userAgent)) return null;
  return nav.maxTouchPoints > 1 ? "tmemo.dictateTouch" : "tmemo.dictateMac";
}
