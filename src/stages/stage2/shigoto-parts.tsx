import { useEffect, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby } from "@/factory/text-canvas";
import type { ShigotoTypeId } from "@/content/schema";
import { SHIGOTO, shigotoTypeOf } from "@/lib/shigoto";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { HendyAtMap } from "@/stages/stage2/taki-parts";
import type { Shot, V3 } from "@/three/layout";

/**
 * 会社の かべの「仕事の 地図」（SES・受託開発・自社開発。docs/design/24_レクチャーの時間.md §12-2）。
 * 第5週に ヘンディさんが 見せて、そのあとも かべに 残る。「今の 仕事」の 札は、案件が かわると 動く
 * （決めて いるのは content/shigoto-chizu.json だけ）。
 */
/** 手前の かべの、ソファの 上（何も かかって いない 所）。 */
const MAP_AT: V3 = [-4.75, 1.78, 4.87];
const MAP_W = 2.0;
const MAP_H = 1.44;
/** 地図の となり（ソファと 植木の 前）。 */
const HENDY_AT: V3 = [-3.15, 0, 3.6];
const FIRST = { stage: "skillsheet", section: "s01-ticket" };

/** 配属の 日の 朝礼で、りささんが 立つ 所（ヘンディさんの となり）。 */
export const CHOREI_HOUKOKU_RISA: { pos: V3; yaw: number } = { pos: [-1.7, 0, 1.75], yaw: 0.1 };

export const SHIGOTO_SHOTS: Record<string, Shot> = {
  "shigoto-map": {
    pos: [-4.55, 1.6, 1.9],
    look: [-4.7, 1.4, 4.87],
    fov: 50,
    fit: { width: 2.3, drop: 0.2 },
  },
  "shigoto-hendy": { pos: [-3.9, 1.5, 1.3], look: [-3.15, 0.95, 3.6], fov: 48 },
};

const MAP_FOCUS: ReadonlySet<string> = new Set(["shigoto-map", "listen-ses-shigoto"]);
/** 今、仕事の 地図を 見て いるか（前を 歩く 社員を 出さない）。 */
export const useShigotoMapView = (): boolean => usePlay((s) => MAP_FOCUS.has(s.focus ?? ""));

function useFirstTime(): boolean {
  return usePlay((s) => s.stageId === FIRST.stage && s.sectionId === FIRST.section);
}

/** ヘンディさんが 地図の 前に いるか（台本の fx shigoto-hendy の あと、その 場面の 間だけ）。 */
export function useHendyAtShigotoMap(): boolean {
  const first = useFirstTime();
  const [here, setHere] = useState(false);
  useEffect(() => onFx((id) => id === "shigoto-hendy" && setHere(true)), []);
  return first && here;
}

export const HendyAtShigotoMap = () => <HendyAtMap at={HENDY_AT} yaw={-2.75} />;

export function ShigotoWallMap() {
  const stageId = usePlay((s) => s.stageId);
  const first = useFirstTime();
  // はじめて 見る 時は、どの タイプかを 答えてから 札を はる（台本の fx shigoto-mark）
  const [marked, setMarked] = useState(false);
  useEffect(() => onFx((id) => id === "shigoto-mark" && setMarked(true)), []);
  const type = shigotoTypeOf(stageId);
  if (!type) return null;
  const mark = first && !marked ? null : type;
  return (
    <CanvasPanel
      width={MAP_W}
      height={MAP_H}
      ppm={520}
      position={MAP_AT}
      rotation={[0, Math.PI, 0]}
      fontText={
        SHIGOTO.title + SHIGOTO.now + SHIGOTO.types.map((x) => x.name + x.text + x.icon).join("")
      }
      deps={[mark]}
      draw={(ctx, w, h) => drawMap(ctx, w, h, mark)}
    />
  );
}

function drawMap(ctx: CanvasRenderingContext2D, w: number, h: number, mark: ShigotoTypeId | null) {
  ctx.fillStyle = "#fffdf4";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#2b3f57";
  ctx.fillRect(0, 0, w, h * 0.18);
  drawRuby(ctx, SHIGOTO.title, w * 0.04, h * 0.142, { size: h * 0.085, color: "#ffffff" });
  const top = h * 0.215;
  const rowH = h * 0.255;
  SHIGOTO.types.forEach((x, i) => {
    const y = top + i * rowH;
    const on = x.id === mark;
    ctx.fillStyle = on ? "#fff1b8" : "#ffffff";
    ctx.strokeStyle = x.color;
    ctx.lineWidth = on ? h * 0.014 : h * 0.007;
    ctx.beginPath();
    ctx.roundRect(w * 0.025, y, w * 0.95, rowH * 0.88, h * 0.025);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = x.color;
    ctx.beginPath();
    ctx.roundRect(w * 0.025, y, w * 0.3, rowH * 0.88, h * 0.025);
    ctx.fill();
    drawRuby(ctx, x.name, w * 0.175, y + rowH * 0.6, {
      size: h * 0.075,
      color: "#ffffff",
      align: "center",
    });
    ctx.fillStyle = "#2c3a40";
    ctx.textAlign = "left";
    ctx.font = `${h * 0.075}px sans-serif`;
    ctx.fillText(x.icon, w * 0.35, y + rowH * 0.36);
    drawRuby(ctx, x.text, w * 0.35, y + rowH * 0.76, { size: h * 0.068, color: "#2c3a40" });
    if (on) {
      ctx.fillStyle = "#b0452e";
      ctx.beginPath();
      ctx.roundRect(w * 0.7, y + rowH * 0.04, w * 0.265, rowH * 0.4, h * 0.02);
      ctx.fill();
      drawRuby(ctx, SHIGOTO.now, w * 0.832, y + rowH * 0.35, {
        size: h * 0.055,
        color: "#ffffff",
        align: "center",
      });
    }
  });
}
