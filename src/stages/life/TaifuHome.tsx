import { useEffect, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { Interactable } from "@/three/Interactable";

/**
 * 台風の ステージの 自分の 部屋（docs/design/25_生活のステージ2.md §4）。テレビを 押すと 天気の 図が 出る。
 *   押せる 物: tv／アップ: taifu-tv（yubinkyoku-parts.ts の 下の TAIFU_HOME_SHOTS）／演出（fx）: tv-news
 * 図は 絵だけ（日本の 形は 大まかな かげ）。字は「台風の ニュース・大阪・火曜日の 朝」。
 */
export function TaifuHomeExtras() {
  const waiting = usePlay((s) => s.waitingFor === "click:tv");
  const [on, setOn] = useState(false);
  useEffect(() => onFx((id) => id === "tv-news" && setOn(true)), []);
  const text = `${t("taifu.tv.title")}${t("taifu.tv.osaka")}${t("taifu.tv.day")}`;
  return (
    <Interactable id="tv" approach={[-0.4, 0.1]} marker={[0.32, 1.35, 0.9]} disabled={!waiting}>
      {on && (
        <CanvasPanel
          width={0.87}
          height={0.5}
          ppm={1100}
          position={[0.375, 0.79, 0.9]}
          rotation={[0, -Math.PI / 2, 0]}
          emissive
          fontText={text}
          draw={drawNews}
        />
      )}
      <mesh position={[0.34, 0.8, 0.9]}>
        <boxGeometry args={[0.2, 0.75, 1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Interactable>
  );
}

function drawNews(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#1f4f86";
  ctx.fillRect(0, 0, w, h);
  // 日本の 大まかな かげ（九州・四国・本州）
  ctx.fillStyle = "#5fa46a";
  for (const [x, y, rx, ry, r] of [
    [0.36, 0.72, 0.055, 0.11, 0.2],
    [0.485, 0.665, 0.06, 0.04, -0.3],
    [0.56, 0.55, 0.15, 0.05, -0.35],
    [0.73, 0.4, 0.06, 0.16, 0.45],
    [0.86, 0.15, 0.08, 0.08, 0],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x * w, y * h, rx * w, ry * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 台風の 道（点線）と 台風
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = h * 0.012;
  ctx.setLineDash([h * 0.035, h * 0.025]);
  ctx.beginPath();
  ctx.moveTo(w * 0.27, h * 0.93);
  ctx.quadraticCurveTo(w * 0.42, h * 0.86, w * 0.56, h * 0.57);
  ctx.stroke();
  ctx.setLineDash([]);
  const [cx, cy] = [w * 0.25, h * 0.84];
  for (let k = 0; k < 3; k += 1) {
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = h * 0.035;
    ctx.beginPath();
    for (let i = 0; i <= 26; i += 1) {
      const a = (k * Math.PI * 2) / 3 + i * 0.13;
      const r = h * (0.02 + i * 0.0048);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.stroke();
  }
  // 大阪の しるし
  ctx.fillStyle = "#ff5a4e";
  ctx.beginPath();
  ctx.arc(w * 0.56, h * 0.57, h * 0.025, 0, Math.PI * 2);
  ctx.fill();
  drawRuby(ctx, t("taifu.tv.osaka"), w * 0.585, h * 0.69, { size: h * 0.075, color: "#ffffff" });
  drawRuby(ctx, t("taifu.tv.day"), w * 0.585, h * 0.86, { size: h * 0.075, color: "#ffffff" });
  ctx.fillStyle = "#a3352c";
  ctx.fillRect(0, 0, w * 0.62, h * 0.2);
  drawRuby(ctx, t("taifu.tv.title"), w * 0.03, h * 0.16, { size: h * 0.095, color: "#ffffff" });
}
