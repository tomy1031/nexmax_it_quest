/**
 * 画質の 自動の 切りかえ（docs/design/12_日本の3D素材.md「画質の切りかえ」）。
 * ここは 判定だけの 純粋な 関数。端末の 情報を 読む 所と、遊んでいる 間に 測る 所は、別の ファイル
 * （src/lib/quality-start.ts・src/three/FpsWatch.tsx）。
 */

export type AutoQuality = "low" | "normal";

export interface DeviceInfo {
  /** WebGL の 描画の 名前（WEBGL_debug_renderer_info）。読めなければ undefined。 */
  renderer?: string;
  /** navigator.deviceMemory（GB）。Chrome 系だけ。無ければ undefined。 */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency（CPU の コア数）。無ければ undefined。 */
  cores?: number;
}

/** ソフトウェアで 描いて いる（GPU を 使って いない）ときの 名前の 一部。 */
const SOFTWARE = [/swiftshader/i, /llvmpipe/i, /software/i, /basic render/i];

/**
 * 端末の 情報から、はじめの 画質を 決める。
 * ソフトウェア描画・メモリ 4 GB 以下・CPU 4 コア以下の どれかなら low。分からない 値は 判定に 使わない。
 */
export function pickQuality({ renderer, deviceMemory, cores }: DeviceInfo): AutoQuality {
  if (renderer && SOFTWARE.some((re) => re.test(renderer))) return "low";
  if (typeof deviceMemory === "number" && deviceMemory > 0 && deviceMemory <= 4) return "low";
  if (typeof cores === "number" && cores > 0 && cores <= 4) return "low";
  return "normal";
}

/**
 * 1秒ごとの コマ数の 記録（古い順）から、「おそい 状態が 続いた」かを 決める。
 * 最後の seconds 個が すべて fpsLimit より 少なければ true。記録が 足りなければ false。
 */
export function slowFor(samples: readonly number[], fpsLimit = 24, seconds = 5): boolean {
  if (seconds <= 0 || samples.length < seconds) return false;
  return samples.slice(-seconds).every((fps) => fps < fpsLimit);
}
