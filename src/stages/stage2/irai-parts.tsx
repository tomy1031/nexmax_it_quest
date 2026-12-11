import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import type { IraiFieldId } from "@/content/schema";
import {
  answeredByFx,
  baseOf,
  INITIAL_IRAI,
  IRAI,
  mergeIrai,
  rightChip,
  useIrai,
  type IraiState,
} from "@/lib/irai";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { IRAI_MONITOR } from "@/stages/stage2/irai-shots";
import { WhySpot } from "@/three/WhySpot";

/**
 * 先輩の 依頼（ステージ id "irai"。docs/design/12_1日目の流れ.md §5-3）だけで オフィスに 足す 物。
 * 自分の 席の ノートパソコンの 右に 立てた モニター。左に 画面の 見本（お知らせの 画面）、右に 依頼メモの 4つの 欄。
 * 進むのに 要る こと（どの 欄が「？」か・聞いた 答え・準備 OK）は、HTML の パネルだけで なく この 3D の 画面にも 出す（VR で 困らない ように）。
 * 「日本の なぜ？」1つ（なぜ 依頼は 短い？）を モニターの 横に 置く。
 */

const FIELD_ICON: Record<IraiFieldId, string> = { nani: "📦", doko: "📍", itsu: "🕐", ok: "✅" };
const BAND = "#2f5f8f";
const AMBER = "#e0a21c";
const GREEN = "#1f7a4d";

function drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, s: IraiState) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  // 上の 帯（依頼メモ #9）
  ctx.fillStyle = BAND;
  ctx.fillRect(0, 0, w, h * 0.14);
  drawRuby(ctx, `📋 ${t("irai.memoTitle")} #9`, w * 0.03, h * 0.11, {
    size: h * 0.065,
    color: "#ffffff",
  });

  // 左: 画面の 見本（お知らせの 画面）
  const px = w * 0.03;
  const py = h * 0.2;
  const pw = w * 0.4;
  const ph = h * 0.74;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, px, py, pw, ph, h * 0.02);
  ctx.fill();
  ctx.strokeStyle = "#c9d3df";
  ctx.lineWidth = h * 0.006;
  ctx.stroke();
  ctx.fillStyle = "#e6e9ee";
  ctx.fillRect(px, py, pw, ph * 0.1);
  ctx.fillStyle = "#2f4a6b";
  ctx.fillRect(px, py + ph * 0.1, pw * 0.18, ph * 0.9);
  drawRuby(ctx, `📢 ${IRAI.portal.title}`, px + pw * 0.22, py + ph * 0.27, {
    size: h * 0.05,
    color: "#1f2328",
  });
  for (let i = 0; i < IRAI.portal.items.length; i += 1) {
    ctx.fillStyle = "#e9edf2";
    ctx.fillRect(px + pw * 0.22, py + ph * (0.36 + i * 0.14), pw * (0.7 - i * 0.1), ph * 0.08);
  }
  // 「どこ？」の 候補（？を 置く 謎解きの 間だけ 光る）
  const spotAt: Record<string, [number, number]> = {
    migiue: [px + pw * 0.84, py + ph * 0.22],
    hidari: [px + pw * 0.09, py + ph * 0.75],
    shita: [px + pw * 0.5, py + ph * 0.88],
  };
  if (!s.hatena) {
    for (const [x, y] of Object.values(spotAt)) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = h * 0.008;
      ctx.setLineDash([h * 0.015, h * 0.012]);
      ctx.beginPath();
      ctx.arc(x, y, h * 0.045, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = AMBER;
      ctx.font = `800 ${h * 0.05}px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.fillText("?", x, y + h * 0.018);
      ctx.textAlign = "left";
    }
  }
  // AI が 作った ボタン（4つの メモ → 右上・依頼の 文だけ → 下）
  if (s.ai !== "none") {
    const at = s.ai === "memo" ? spotAt[IRAI.portal.right]! : spotAt.shita!;
    ctx.fillStyle = s.ai === "memo" ? "#1aa6c9" : "#7a8796";
    roundRect(ctx, at[0] - w * 0.04, at[1] - h * 0.035, w * 0.08, h * 0.07, h * 0.015);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${h * 0.05}px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText("+", at[0], at[1] + h * 0.018);
    ctx.textAlign = "left";
  }

  // 右: 依頼メモの 4つの 欄
  const mx = w * 0.47;
  const rowH = h * 0.19;
  IRAI.fields.forEach((f, i) => {
    const y = h * 0.2 + i * rowH;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, mx, y, w * 0.5, rowH * 0.86, h * 0.02);
    ctx.fill();
    ctx.strokeStyle = "#ead9bb";
    ctx.lineWidth = h * 0.005;
    ctx.stroke();
    const base = y + rowH * 0.6;
    ctx.font = `400 ${h * 0.06}px ${FONT_FAMILY}`;
    ctx.fillText(FIELD_ICON[f.id], mx + w * 0.01, base);
    drawRuby(ctx, f.label, mx + w * 0.07, base, { size: h * 0.045, color: "#7a5418" });
    const vx = mx + w * 0.25;
    if (f.known) {
      drawRuby(ctx, f.draft ?? "", vx, base, { size: h * 0.045, color: "#1f2328" });
      return;
    }
    if (s.memo) {
      drawRuby(ctx, rightChip(f.id)?.text ?? "", vx, base, { size: h * 0.045, color: GREEN });
      return;
    }
    if (s.hatena) {
      // ？の 札（聞いた 欄は 🔊 の 印。メモに 書く 前）
      ctx.fillStyle = s.answered.includes(f.id) ? "#1aa6c9" : AMBER;
      roundRect(ctx, vx, y + rowH * 0.15, h * 0.11, h * 0.11, h * 0.015);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 ${h * 0.07}px ${FONT_FAMILY}`;
      ctx.fillText(s.answered.includes(f.id) ? "✓" : "?", vx + h * 0.028, base + h * 0.005);
      return;
    }
    if (f.draft) drawRuby(ctx, f.draft, vx, base, { size: h * 0.045, color: "#8c7a5e" });
    else {
      ctx.fillStyle = "#d9c7a6";
      ctx.fillRect(vx, base, w * 0.18, h * 0.006);
    }
  });

  // できた メモに「準備 OK」の スタンプ
  if (s.memo) {
    ctx.save();
    ctx.translate(w * 0.86, h * 0.09);
    ctx.rotate(-0.15);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-w * 0.1, -h * 0.06, w * 0.2, h * 0.1);
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = h * 0.01;
    ctx.strokeRect(-w * 0.1, -h * 0.06, w * 0.2, h * 0.1);
    drawRuby(ctx, t("irai.ready"), 0, h * 0.025, { size: h * 0.05, color: GREEN, align: "center" });
    ctx.restore();
  }
}

export function IraiParts() {
  const sectionId = usePlay((s) => s.sectionId);
  const stored = useIrai((s) => s);
  // ステージに 入る たびに はじめから。台本の fx（irai-ans-doko など）で 聞いた 欄を 足す
  useEffect(() => {
    useIrai.setState({ ...INITIAL_IRAI, answered: [] });
    return onFx((id) => {
      const f = answeredByFx(id);
      if (f) useIrai.setState((s) => ({ answered: [...new Set([...s.answered, f])] }));
    });
  }, []);
  // 場面から 始めた ときも、そこまでの 画面に する
  const state = mergeIrai(baseOf(sectionId), stored);
  const key = JSON.stringify(state);

  const monitorGeo = useMemo(
    () =>
      merge([
        box(0.22, 0.015, 0.16, "#3a3f47", { pos: [0, 0.7275, 0] }),
        box(0.04, 0.2, 0.03, "#3a3f47", { pos: [0, 0.83, -0.02] }),
        box(0.6, 0.37, 0.025, "#2a2e35", { pos: [0, IRAI_MONITOR[1], -0.01] }),
      ]),
    [],
  );
  useEffect(() => () => monitorGeo.dispose(), [monitorGeo]);

  return (
    <>
      <group position={[IRAI_MONITOR[0], 0, IRAI_MONITOR[2]]} rotation={[0, -0.18, 0]}>
        <mesh geometry={monitorGeo} material={FLAT} />
        <CanvasPanel
          width={0.56}
          height={0.33}
          ppm={1400}
          position={[0, IRAI_MONITOR[1], 0.0035]}
          emissive
          fontText={`${t("irai.memoTitle")}${t("irai.ready")}${IRAI.fields.map((f) => `${f.label}${f.draft ?? ""}`).join("")}${IRAI.memo.chips.map((c) => c.text).join("")}${IRAI.portal.title}`}
          deps={[key]}
          draw={(ctx, w, h) => drawScreen(ctx, w, h, state)}
        />
      </group>
      {/* 日本の なぜ？（なぜ 依頼は 短い？）。押しても 話は 進まない */}
      <WhySpot
        why="irai-mijikai"
        position={[IRAI_MONITOR[0] + 0.5, 0.85, IRAI_MONITOR[2] + 0.15]}
        size={[0.2, 0.25, 0.2]}
      />
    </>
  );
}
