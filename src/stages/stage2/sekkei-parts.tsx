import { useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { SEKKEI, sekkeiItems, useSekkei } from "@/lib/sekkei";
import { t } from "@/lib/t";
import { hitotsuSaved, kataSaved, mine, useYoyaku } from "@/lib/yoyaku-store";
import { usePlay } from "@/stages/play-store";
import { CAL_H, CAL_SCREEN, CAL_W, CAL_Y } from "@/stages/stage2/mail-shots";
import { Interactable } from "@/three/Interactable";
import type { Shot } from "@/three/layout";

/**
 * 設計書を 読む（ステージ id "sekkei"。docs/design/19_案件の構成.md §16）の 3D の 物。
 * SekkeiScreen: オフィスの おくの かべの 画面（日程の メールの 予定の 表と 同じ 所）に、設計書 2.1 の 項目の 表。
 * 学生が 表を 書いて いる 間（s01-hyo）は 出さない（答えが 先に 見えて しまうため）。
 * 合わない 所を 見つけると、人数の 行と チケットの 数字が 赤く 光る。ヘンディさんが 答えると、チケットの 数字が 8人に なる
 * （進むのに 要る 情報を 3D の 中にも 置く。AGENTS.md ルール10）。濃い 色の 上の 字と ふりがなは 白。
 */

export const SEKKEI_SHOTS: Record<string, Shot> = {
  "doc-screen": {
    pos: [CAL_SCREEN[0], 1.1, -2.75],
    look: [CAL_SCREEN[0], 1.06, CAL_SCREEN[2]],
    fov: 44,
  },
};

export function SekkeiScreen() {
  const waiting = usePlay((s) => s.waitingFor === "click:doc-screen");
  const found = useSekkei((s) => s.found);
  const answered = useSekkei((s) => s.answered);
  const sh = SEKKEI.shiryo;
  // メモの 行は、学生が 打ち合わせで 決めた 形
  const save = useYoyaku();
  const items = useMemo(() => sekkeiItems(kataSaved(mine(save)), hitotsuSaved(mine(save))), [save]);
  const people = SEKKEI.ticket.lines.find((l) => l.id === SEKKEI.awanai.ticketLine);
  const ticketText = answered ? SEKKEI.ticket.fixed.text : (people?.text ?? "");
  const fontText = useMemo(
    () =>
      [
        t("sekkei.screenTitle"),
        t("sekkei.screenTicket"),
        t("sekkei.hissu"),
        t("sekkei.nini"),
        sh.head.item,
        sh.head.need,
        sh.head.limit,
        sh.head.ex,
        ...items.flatMap((i) => [i.label, i.limit, i.ex]),
        SEKKEI.ticket.fixed.text,
        ...SEKKEI.ticket.lines.map((l) => l.text),
        "0123456789",
      ].join(""),
    [items, sh],
  );
  return (
    <>
      <group position={CAL_SCREEN}>
        <Prop url="office/wall-display" position={[0, 0, 0]} />
        <CanvasPanel
          width={CAL_W}
          height={CAL_H}
          ppm={640}
          position={[0, CAL_Y, 0.075]}
          emissive
          fontText={fontText}
          deps={[String(found), String(answered), items]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#f6f8fa";
            ctx.fillRect(0, 0, w, h);
            const band = h * 0.13;
            ctx.fillStyle = "#1d3557";
            ctx.fillRect(0, 0, w, band);
            drawRuby(ctx, t("sekkei.screenTitle"), w * 0.03, band * 0.8, {
              size: band * 0.42,
              color: "#ffffff",
            });
            // 表
            const cols = [w * 0.04, w * 0.22, w * 0.47, w * 0.68];
            const top = band + h * 0.04;
            const rowH = h * 0.105;
            ctx.fillStyle = "#1d3557";
            ctx.fillRect(w * 0.03, top, w * 0.94, rowH);
            [sh.head.item, sh.head.need, sh.head.limit, sh.head.ex].forEach((s, i) => {
              drawRuby(ctx, s, cols[i]!, top + rowH * 0.8, { size: rowH * 0.36, color: "#ffffff" });
            });
            items.forEach((it, r) => {
              const y = top + rowH * (r + 1);
              const lit = found && it.id === SEKKEI.awanai.docItem;
              ctx.fillStyle = lit ? "#ffe3d3" : r % 2 ? "#ffffff" : "#eef2f6";
              ctx.fillRect(w * 0.03, y, w * 0.94, rowH);
              if (lit) {
                ctx.strokeStyle = "#d9480f";
                ctx.lineWidth = 6;
                ctx.strokeRect(w * 0.03 + 3, y + 3, w * 0.94 - 6, rowH - 6);
              }
              const base = y + rowH * 0.8;
              const size = rowH * 0.36;
              drawRuby(ctx, it.label, cols[0]!, base, { size, color: "#1f2328" });
              // 必須・任意の 札（濃い 色の 上は 白い 字）
              ctx.fillStyle = it.hissu ? "#b3261e" : "#57606a";
              roundRect(ctx, cols[1]!, y + rowH * 0.18, w * 0.13, rowH * 0.68, rowH * 0.3);
              ctx.fill();
              drawRuby(
                ctx,
                it.need ?? t(it.hissu ? "sekkei.hissu" : "sekkei.nini"),
                cols[1]! + w * 0.065,
                base,
                {
                  size,
                  color: "#ffffff",
                  align: "center",
                },
              );
              drawRuby(ctx, it.limit, cols[2]!, base, { size, color: lit ? "#b3261e" : "#1f2328" });
              drawRuby(ctx, it.ex, cols[3]!, base, { size: size * 0.9, color: "#424a53" });
            });
            // チケットの 人数（見つけた あと）
            if (found) {
              const y = top + rowH * (items.length + 1) + h * 0.025;
              ctx.fillStyle = answered ? "#1f7a55" : "#d9480f";
              roundRect(ctx, w * 0.03, y, w * 0.94, rowH * 0.95, rowH * 0.3);
              ctx.fill();
              drawRuby(
                ctx,
                `${t("sekkei.screenTicket")} #${SEKKEI.ticket.no} ${ticketText}`,
                w * 0.05,
                y + rowH * 0.72,
                { size: rowH * 0.38, color: "#ffffff" },
              );
            }
          }}
        />
      </group>
      {waiting && (
        <Interactable
          id="doc-screen"
          approach={[CAL_SCREEN[0], -3.85]}
          marker={[CAL_SCREEN[0], CAL_Y + CAL_H / 2 + 0.15, CAL_SCREEN[2] + 0.1]}
        >
          <mesh position={[CAL_SCREEN[0], CAL_Y, CAL_SCREEN[2] + 0.12]}>
            <boxGeometry args={[CAL_W + 0.1, CAL_H + 0.1, 0.12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}
