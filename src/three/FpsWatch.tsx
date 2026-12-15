import { useProgress } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { pushFps, shouldWatchFps } from "@/lib/quality-start";
import { panelFreezes3D, usePlay } from "@/stages/play-store";

/** 読みこみが 終わった あと、数えはじめる までに 待つ 時間（形の 準備で はじめの コマが おそいため）。 */
const WARMUP_MS = 1000;

/**
 * 1秒あたりの コマ数を 数える（docs/design/12_日本の3D素材.md「画質の切りかえ」）。
 * 24 コマより 少ない 状態が 5 秒 続いたら、「軽く する？」の カードを 出す 合図を 立てる（src/lib/quality-start.ts）。
 * タブが かくれて いる 間・読みこみ中・暗い 幕の パネルの 間は 数えない（記録を 捨てて 数え直す）。何も 描かない。
 */
export function FpsWatch() {
  const samples = useRef<number[]>([]);
  const start = useRef(0);
  const frames = useRef(0);
  const readyAt = useRef(0);
  const wasLoading = useRef(true);

  const reset = () => {
    samples.current = [];
    frames.current = 0;
    start.current = 0;
  };

  useEffect(() => {
    const onVis = () => {
      reset();
      readyAt.current = performance.now() + WARMUP_MS;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // 読みこみ中かは、毎コマ 読む（フックで 見張ると、読みこみの 途中の 描画と ぶつかる）
  useFrame(() => {
    const loading = useProgress.getState().active;
    const now = performance.now();
    // 暗い 幕の パネルの 間は 変わった ときだけ 描く（World）。その コマは 数えない（遅いと まちがえない）
    if (panelFreezes3D(usePlay.getState().panel)) {
      reset();
      readyAt.current = now + WARMUP_MS;
      return;
    }
    if (loading !== wasLoading.current) {
      wasLoading.current = loading;
      reset();
      readyAt.current = now + WARMUP_MS;
    }
    if (loading || document.hidden || !shouldWatchFps()) return;
    if (now < readyAt.current) return;
    if (start.current === 0) {
      start.current = now;
      frames.current = 0;
      return;
    }
    frames.current += 1;
    const span = now - start.current;
    if (span < 1000) return;
    // 1 コマが 5 秒より 長い（止まって いた）ときは 数えない
    if (span > 5000) {
      reset();
      return;
    }
    pushFps(samples.current, (frames.current * 1000) / span);
    start.current = now;
    frames.current = 0;
  });

  return null;
}
