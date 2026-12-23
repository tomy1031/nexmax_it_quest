import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { usePlay, type Line } from "@/stages/play-store";
import { cineShot, writeShot, type CineKey } from "@/stages/ses/cinematic";
import { useLayout, type Shot } from "@/three/layout";
import { cameraAim, player } from "@/three/player";

/**
 * 場面の はじめの 見せ場（1回だけ）。着いた 所の いちばん よい ながめ（店の 全体・天守閣・高い 所の 窓）を 見せてから、
 * ふつうの カメラ（自分の うしろ）に もどる。台本の focus（アップ）と 同じ しくみを 使う（src/stages/ses/cinematic.ts）。
 *
 * - sections: この 台本の 場面から 入った ときだけ 見せる（同じ 部屋に もどった ときは 見せない）。
 * - 動き おわっても、はじめの セリフが 出て いる 間は その ながめの まま。「つぎへ」で もどる。
 * - 台本が 別の アップに した ときは やめる。長くても MAX 秒で もどす（アップの 間は 歩けない ため）。
 * - 「動きを へらす」設定の 人には、動かさずに 最後の ながめだけを 見せる。
 */
const NAME = "opening";
const MAX = 12;

export function OpeningShot({ sections, keys }: { sections: string[]; keys: CineKey[] }) {
  const run = useRef<{ shot: Shot; t: number; line: Line | null; ended: boolean } | null>(null);

  useEffect(() => {
    const play = usePlay.getState();
    if (!sections.includes(play.sectionId) || play.focus) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const shot = cineShot(still ? keys.slice(-1) : keys);
    useLayout.setState((s) => ({ shots: { ...s.shots, [NAME]: shot } }));
    run.current = { shot, t: 0, line: null, ended: Boolean(still) };
    usePlay.setState({ focus: NAME });
    return () => {
      if (usePlay.getState().focus === NAME) usePlay.setState({ focus: null });
    };
    // 場面に 入った とき 1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, rawDt) => {
    const r = run.current;
    if (!r) return;
    const play = usePlay.getState();
    if (play.focus !== NAME) {
      run.current = null;
      return;
    }
    // ことばの 予告が 出て いる 間は 画面が かくれて いるので、時間を 止める
    if (play.wordPreview) return;
    r.t += Math.min(rawDt, 0.05);
    if (!r.ended) {
      writeShot(r.shot, keys, r.t);
      r.ended = r.t >= keys[keys.length - 1]!.t;
    }
    // はじめに 出た セリフを 覚えて、それが 次へ 進んだら もどす
    if (!r.line) r.line = play.line;
    const read = r.line ? play.line !== r.line : r.ended && Boolean(play.objective);
    if (!read && r.t < MAX) return;
    run.current = null;
    // 着いた ときの 向き（自分の うしろ）に もどす。アップの 間に 場面が 変わったので、カメラの 向きを 入れ直す
    const cam = useLayout.getState().camera;
    cameraAim.yaw = cam.mode === "follow" && cam.yaw !== undefined ? cam.yaw - Math.PI : player.yaw;
    usePlay.setState({ focus: null });
  });

  return null;
}
