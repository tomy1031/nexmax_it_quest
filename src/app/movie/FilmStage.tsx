import { Canvas, useThree } from "@react-three/fiber";
import { lazy, Suspense, useEffect } from "react";
import * as THREE from "three";
import { FILM_SHOTS } from "@/app/movie/film-shots";

/** 動く 絵の 層（組ごとの ファイルを、その 時だけ 読む）。 */
const GraphicsStage = lazy(() => import("@/app/movie/graphics/GraphicsStage"));

/**
 * オープニングの 動画の 撮影台（開発用。/factory?film=<場面>）。
 * 時間は 自分では 進まない。scripts/film/render-cg.mjs が window.__film(秒) を 1コマずつ 呼び、返った 絵を 動画に する。
 * 前もって 撮る ので、1コマに 時間を かけられる（ピント・光の にじみ・動きの ぶれは film-lens.ts）。
 */
function Hook({ id }: { id: string }) {
  const { gl, get } = useThree();
  useEffect(() => {
    const w = window as unknown as { __film?: (t: number, samples?: number) => Promise<string> };
    let live = true;
    // 絵を 仕上げる 部品（postprocessing）は、撮る 時だけ 読む
    void import("@/app/movie/film-lens").then(({ openLens }) => {
      if (live) w.__film = openLens(id, { gl, get });
    });
    return () => {
      live = false;
      delete w.__film;
    };
  }, [gl, get, id]);
  return null;
}

export function FilmStage({ id }: { id: string }) {
  if (id.startsWith("graphics-"))
    return (
      <Suspense fallback={null}>
        <GraphicsStage id={id} />
      </Suspense>
    );
  const Shot = FILM_SHOTS[id];
  if (!Shot) return <p>{Object.keys(FILM_SHOTS).join(" ")}</p>;
  return (
    <main className="h-full w-full bg-black">
      <Canvas
        frameloop="never"
        dpr={window.devicePixelRatio}
        gl={{ toneMapping: THREE.NoToneMapping, preserveDrawingBuffer: true, antialias: false }}
        camera={{ position: [0, 1, 5], fov: 40, near: 0.02, far: 400 }}
      >
        <Suspense fallback={null}>
          <Shot />
          <Hook id={id} />
        </Suspense>
      </Canvas>
    </main>
  );
}
