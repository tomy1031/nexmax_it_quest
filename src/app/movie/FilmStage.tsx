import { advance, Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { FILM_SHOTS } from "@/app/movie/film-shots";
import { makeCanvas } from "@/factory/text-canvas";

/** 光の にじみの 強さ（書いて いない 場面は 弱い）。夜だけ 強く する。 */
const GLOW: Record<string, number> = {
  "room-f": 0.3,
  "room-m": 0.3,
  "phone-f": 0.35,
  "phone-m": 0.35,
  pair: 0.45,
  promise: 0.4,
  "first-light": 0.9,
  finale: 0.9,
  merge: 0.2,
};

/** 1コマの 間に シャッターが 開いて いる 長さ（秒）。動く 物が 自然に ぶれる。 */
const SHUTTER = 0.55 / 24;

/**
 * オープニングの 動画の 撮影台（開発用。/factory?film=<場面>）。
 * 時間は 自分では 進まない。scripts/film/render.mjs が window.__film(秒) を 1コマずつ 呼び、返った 絵を 動画に する。
 * 前もって 撮る ので、1コマに 時間を かけられる: 少しずつ 時間を ずらして 何回か 描いて 重ね（動きの ぶれ）、
 * 明るい 所を にじませる（光の にじみ）。
 */
function Hook({ glow }: { glow: number }) {
  const { gl } = useThree();
  useEffect(() => {
    const w = window as unknown as {
      __film?: (t: number, samples?: number, bloom?: number) => Promise<string>;
    };
    const { width: W, height: H } = gl.domElement;
    const [out, o] = makeCanvas(W, H);
    const [small, s] = makeCanvas(Math.round(W / 4), Math.round(H / 4));
    w.__film = async (t, samples = 5, bloom = glow) => {
      advance(t);
      await new Promise((r) => setTimeout(r, 0));
      for (let i = 0; i < samples; i += 1) {
        advance(t + (SHUTTER * i) / samples);
        o.globalAlpha = 1 / (i + 1);
        o.drawImage(gl.domElement, 0, 0);
      }
      o.globalAlpha = 1;
      if (bloom > 0) {
        s.filter = `brightness(0.62) contrast(3.6) blur(${W / 260}px)`;
        s.drawImage(out, 0, 0, small.width, small.height);
        s.globalCompositeOperation = "lighter";
        s.filter = `blur(${W / 90}px)`;
        s.globalAlpha = 0.6;
        s.drawImage(small, 0, 0);
        s.globalAlpha = 1;
        s.globalCompositeOperation = "copy";
        o.globalCompositeOperation = "screen";
        o.globalAlpha = bloom;
        o.drawImage(small, 0, 0, W, H);
        o.globalCompositeOperation = "source-over";
        o.globalAlpha = 1;
      }
      return out.toDataURL("image/jpeg", 0.96);
    };
    return () => {
      delete w.__film;
    };
  }, [gl, glow]);
  return null;
}

export function FilmStage({ id }: { id: string }) {
  const Shot = FILM_SHOTS[id];
  if (!Shot) return <p>{Object.keys(FILM_SHOTS).join(" ")}</p>;
  return (
    <main className="h-full w-full bg-black">
      <Canvas
        frameloop="never"
        dpr={window.devicePixelRatio}
        gl={{ toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true, antialias: true }}
        camera={{ position: [0, 1, 5], fov: 40, near: 0.02, far: 400 }}
      >
        <Suspense fallback={null}>
          <Shot />
          <Hook glow={GLOW[id] ?? 0.05} />
        </Suspense>
      </Canvas>
    </main>
  );
}
