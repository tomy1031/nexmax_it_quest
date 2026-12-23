import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/app/library/games/waterfall/quest-parts";
import { TAKI_STYLES } from "@/ui/taki/taki-styles";
import TakiQuest from "@/ui/taki/TakiQuest";
import { TakiMapView } from "@/ui/taki/TakiMapCard";

/**
 * 台本が 開く「ウォーターフォールの 時間」の 画面（panel: taki。docs/design/24_レクチャーの時間.md）。
 * mode play = 部屋が ドット絵に 変わって、ゲームの 世界に 入る ／ map = かべの 滝の 地図。
 */
export function TakiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const [inside, setInside] = useState(prefersReducedMotion);
  if (mode === "map")
    return (
      <div className="pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-[#3b2c23]/45 px-3 pt-[var(--hud-bar)] pb-3">
        <TakiMapView onClose={onDone} />
      </div>
    );
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 bg-[#04050b] pt-[var(--hud-bar)]">
      {inside ? <TakiQuest onDone={onDone} /> : <Mosaic onDone={() => setInside(true)} />}
    </div>
  );
}

/** ドットの 細かさ（横の 数）。だんだん 粗く なる。 */
const DOTS = [200, 120, 72, 44, 26, 15, 8];
const STEP_MS = 170;

/** いまの 3D の 画面の 写しを、だんだん 粗い ドットに して いく。 */
function Mosaic({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const out = ref.current;
    const ctx = out?.getContext("2d");
    const world = document.querySelector<HTMLCanvasElement>('[data-testid="world"] canvas');
    if (!out || !ctx || !world || world.width === 0) {
      done.current();
      return;
    }
    let i = 0;
    const paint = () => {
      const w = DOTS[i];
      if (!w) {
        done.current();
        return;
      }
      out.width = w;
      out.height = Math.max(1, Math.round((w * world.height) / world.width));
      ctx.drawImage(world, 0, 0, out.width, out.height);
      i += 1;
    };
    paint();
    const id = window.setInterval(paint, STEP_MS);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="tk-mosaic" data-testid="taki-mosaic" aria-hidden>
      <style>{TAKI_STYLES}</style>
      <canvas ref={ref} />
    </div>
  );
}
