import { useEffect, useRef } from "react";
import { BASE_URL } from "@/lib/env";
import type { SceneRock } from "@/lib/junbi/space-scene";
import { SpaceScene } from "@/lib/junbi/space-scene";
import { useSettings } from "@/lib/store";

/** 見本の 1回: 岩が 出る → 光が たまる → うつ（ミリ秒）。 */
const ROUND = 3400;
/** 光線の 3つの 色を 順に 見せる。 */
const COMBOS = [1, 5, 9];

/**
 * シューティングの はじめの 画面の うしろ（3D）。船が 飛びながら、自分で 岩を うつ 見本を くりかえす。
 * go に なったら 船が 奥へ 飛んで いく。3D が 出せない 端末では、うしろの 色だけが 見える。
 */
export default function TitleSky({ go }: { go: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<SpaceScene | null>(null);
  useEffect(() => {
    if (go) scene.current?.launch();
  }, [go]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let view: SpaceScene;
    try {
      view = new SpaceScene(el, {
        low: useSettings.getState().quality === "low",
        calm: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
        base: BASE_URL,
        title: true,
      });
    } catch {
      return;
    }
    scene.current = view;
    const fit = () => view.resize(el.clientWidth, el.clientHeight, 0);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    let rocks: SceneRock[] = [];
    let n = 0;
    let at = 0;
    let typed = 0;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const before = at;
      at += dt * 1000;
      const passed = (ms: number) => before < ms && at >= ms;
      if (view.launched) {
        view.frame(dt, rocks, 9);
        return;
      }
      const rock = rocks[0];
      if (passed(200)) {
        n += 1;
        typed = 0;
        const r = { uid: n, at: 0.3, lane: [0.25, 0.38, 0.5][n % 3]!, height: 0.1, boss: false };
        rocks = [r];
        view.spawn(r);
      }
      if (rock) {
        rock.at += dt * 0.07;
        if (passed(1200)) view.aim(rock.uid);
        if (at > 1300 + typed * 190 && typed < 5) {
          typed += 1;
          view.type(rock.uid, typed / 5);
        }
        if (passed(2400)) view.fire(rock.uid, COMBOS[n % 3]!, false);
        if (at > 2600) rocks = [];
      }
      if (at > ROUND) at = 0;
      view.frame(dt, rocks, 1);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      view.dispose();
      scene.current = null;
    };
  }, []);

  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />;
}
