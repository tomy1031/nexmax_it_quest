import { create } from "zustand";
import { isDevTools } from "@/lib/env";
import { pickQuality, slowFor, type DeviceInfo } from "@/lib/quality-auto";
import { useSettings } from "@/lib/store";

/**
 * 画質の 自動の 切りかえの、ブラウザの 側（docs/design/12_日本の3D素材.md「画質の切りかえ」）。
 * 1. はじめて 開いた ときに 1回だけ、端末の 情報で 決める（startQualityAuto）。
 * 2. 遊んで いる 間に おそい 状態が 続いたら、「軽く する？」の カードを 1回だけ 出す（useQualityAsk）。
 * 学生が 自分で 選んだ あと（qualityChosen）は、どちらも しない。
 * テストの ブラウザ（navigator.webdriver）では 自動では 何も しない（今までの テストの 見た目を 変えない）。
 */

/** WebGL の 描画の 名前を 読む。読めなければ undefined。 */
function readRenderer(): string | undefined {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return undefined;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : undefined;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof name === "string" && name.length > 0 ? name : undefined;
  } catch {
    return undefined;
  }
}

/** 端末の 情報（分からない 値は undefined）。 */
export function readDeviceInfo(): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    renderer: readRenderer(),
    deviceMemory: typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
    cores: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : undefined,
  };
}

/**
 * 端末の 情報で 画質を 決める（まだ 決めて いなくて、学生が 選んで いない ときだけ）。
 * 下げる だけ（low に する）。normal の 判定の ときは 今の 値を そのまま 残す
 * （しるしが 入る 前に「かるい」を 選んで いた 学生の 設定を 上げない）。
 */
export function applyAutoQuality(info: DeviceInfo): void {
  const s = useSettings.getState();
  if (s.qualityChosen || s.qualityAuto) return;
  const pick = pickQuality(info);
  s.setSettings(pick === "low" ? { quality: "low", qualityAuto: true } : { qualityAuto: true });
}

/** 遊んで いる 間の「おそい」の 記録と、カードを 出すか。 */
interface QualityAsk {
  /** おそい 状態が 続いた（カードを 出したい）。 */
  slow: boolean;
}
export const useQualityAsk = create<QualityAsk>(() => ({ slow: false }));

/** 1秒ごとの コマ数を 足し、おそい 状態が 続いたら カードを 出す 合図を 立てる。 */
export function pushFps(samples: number[], fps: number): void {
  samples.push(fps);
  if (samples.length > 30) samples.splice(0, samples.length - 30);
  if (slowFor(samples)) useQualityAsk.setState({ slow: true });
}

/** いま 測る か（学生が 選んで いない・ふつうの 画質・まだ カードを 出して いない・テストでない）。 */
export function shouldWatchFps(): boolean {
  if (isWebdriver()) return false;
  const s = useSettings.getState();
  return !s.qualityChosen && s.quality === "normal" && !useQualityAsk.getState().slow;
}

/** カードに 答えた（はい＝軽く する／いいえ＝この まま）。どちらも あとで 設定で 変えられる。 */
export function answerQualityAsk(lighter: boolean): void {
  useSettings
    .getState()
    .setSettings(lighter ? { quality: "low", qualityChosen: true } : { qualityChosen: true });
  useQualityAsk.setState({ slow: false });
}

function isWebdriver(): boolean {
  return typeof navigator !== "undefined" && navigator.webdriver === true;
}

/** アプリの はじめに 1回 呼ぶ。 */
export function startQualityAuto(): void {
  if (isDevTools) {
    // テストの 入口（e2e は navigator.webdriver なので 自動では 動かない。ここから 直接 ためす）
    (window as unknown as Record<string, unknown>).__qualityAuto = {
      pick: pickQuality,
      device: readDeviceInfo,
      apply: applyAutoQuality,
      showCard: () => useQualityAsk.setState({ slow: true }),
      state: () => {
        const s = useSettings.getState();
        return {
          quality: s.quality,
          qualityChosen: Boolean(s.qualityChosen),
          qualityAuto: Boolean(s.qualityAuto),
          slow: useQualityAsk.getState().slow,
        };
      },
    };
  }
  if (isWebdriver()) return;
  applyAutoQuality(readDeviceInfo());
}
