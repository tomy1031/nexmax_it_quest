import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import type { TicketFieldId } from "@/content/schema";
import { t } from "@/lib/t";
import { INITIAL_TICKET, TICKET, ticketBaseOf, useTicket, yen } from "@/lib/ticket";
import { usePlay } from "@/stages/play-store";
import { TICKET_MONITOR } from "@/stages/stage2/ticket-shots";

/**
 * はじめての チケット（ステージ id "ticket"。docs/design/18_はじめてのチケット.md）だけで オフィスに 足す 物。
 * 自分の 席の ノートパソコンの 右に 立てた モニター。左に チケット #31、右に 書いた メモ（何を・どの 画面・いつまで）と 進み具合。
 * 進むのに 要る こと（チケットの 文・どこまで 分かったか）は、HTML の パネルだけで なく この 3D の 画面にも 出す（VR で 困らない ように）。
 * カンバンの 付せんは office-wall.tsx（kanban.ts）が 動かす。
 */

const FIELD_ICON: Record<TicketFieldId, string> = { nani: "📦", doko: "📍", itsu: "🕐" };
const BAND = "#2f5f8f";
const GREEN = "#1f7a4d";
const RED = "#b3261e";

interface Screen {
  read: boolean;
  genin: boolean;
  betsu: boolean;
  told: boolean;
  fixed: boolean;
}

function drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, s: Screen) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  // 上の 帯（リポジトリと チケットの 番号）
  ctx.fillStyle = BAND;
  ctx.fillRect(0, 0, w, h * 0.14);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${h * 0.065}px ${FONT_FAMILY}`;
  ctx.fillText(`${TICKET.repo}  #${TICKET.issue.no}`, w * 0.03, h * 0.1);

  // 左: チケット（Open と bug の 札・題・本文）
  const px = w * 0.03;
  const py = h * 0.19;
  const pw = w * 0.5;
  const ph = h * 0.76;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, px, py, pw, ph, h * 0.02);
  ctx.fill();
  ctx.strokeStyle = "#d0d7de";
  ctx.lineWidth = h * 0.006;
  ctx.stroke();
  const chip = (x: number, text: string, color: string) => {
    ctx.font = `800 ${h * 0.045}px ${FONT_FAMILY}`;
    const cw = ctx.measureText(text).width + h * 0.05;
    ctx.fillStyle = color;
    roundRect(ctx, x, py + h * 0.03, cw, h * 0.075, h * 0.037);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x + h * 0.025, py + h * 0.085);
    return x + cw + h * 0.02;
  };
  const next = chip(px + w * 0.015, s.fixed ? "Fixed" : "Open", s.fixed ? "#8250df" : "#1f883d");
  chip(next, TICKET.issue.label, RED);
  TICKET.issue.body.forEach((line, i) => {
    // 長い 文は「、」で 2行に 分ける
    const parts = line.split("、");
    parts.forEach((part, j) => {
      const text = j < parts.length - 1 ? `${part}、` : part;
      drawRuby(
        ctx,
        text,
        px + w * 0.015,
        py + h * (0.24 + (i === 0 ? j : parts.length + i - 1) * 0.15),
        {
          size: h * 0.048,
          color: "#1f2328",
        },
      );
    });
  });

  // 右: 書いた メモ（3つの 欄）と、分かった こと
  const mx = w * 0.56;
  const mw = w * 0.41;
  const rowH = h * 0.135;
  TICKET.fields.forEach((f, i) => {
    const y = h * 0.19 + i * rowH;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, mx, y, mw, rowH * 0.86, h * 0.02);
    ctx.fill();
    ctx.strokeStyle = s.read ? GREEN : "#ead9bb";
    ctx.lineWidth = h * 0.005;
    ctx.stroke();
    const base = y + rowH * 0.62;
    ctx.fillStyle = "#1f2328";
    ctx.font = `400 ${h * 0.055}px ${FONT_FAMILY}`;
    ctx.fillText(FIELD_ICON[f.id], mx + w * 0.01, base);
    drawRuby(ctx, f.label, mx + w * 0.06, base, { size: h * 0.04, color: "#7a5418" });
    ctx.fillStyle = s.read ? GREEN : "#d9c7a6";
    ctx.font = `800 ${h * 0.06}px ${FONT_FAMILY}`;
    ctx.fillText(s.read ? "✓" : "?", mx + mw - w * 0.04, base);
  });
  // 画面の 合計（原因が 分かるまで 赤・直すと 緑）
  const total = TICKET.shop.rows.find((r) => r.shown !== r.right)!;
  const ty = h * 0.19 + 3 * rowH + h * 0.01;
  ctx.fillStyle = s.fixed ? "#f1fbf5" : "#fdecea";
  roundRect(ctx, mx, ty, mw, h * 0.15, h * 0.02);
  ctx.fill();
  drawRuby(ctx, total.label, mx + w * 0.015, ty + h * 0.105, {
    size: h * 0.045,
    color: s.fixed ? GREEN : RED,
  });
  drawRuby(
    ctx,
    t("tkt.yen", { n: yen(s.fixed ? total.right : total.shown) }),
    mx + mw - w * 0.015,
    ty + h * 0.105,
    { size: h * 0.055, color: s.fixed ? GREEN : RED, align: "right" },
  );
  // 分かった ことの 印（原因・別の バグ・伝えた）
  const marks: [boolean, string][] = [
    [s.genin, "🔍"],
    [s.betsu, "🐞"],
    [s.told, "💬"],
  ];
  marks.forEach(([on, icon], i) => {
    const x = mx + i * mw * 0.34;
    const y = ty + h * 0.19;
    ctx.fillStyle = on ? "#e6f6ec" : "#f1f1ee";
    roundRect(ctx, x, y, mw * 0.3, h * 0.13, h * 0.02);
    ctx.fill();
    ctx.globalAlpha = on ? 1 : 0.3;
    ctx.fillStyle = "#1f2328";
    ctx.font = `400 ${h * 0.065}px ${FONT_FAMILY}`;
    ctx.fillText(icon, x + mw * 0.03, y + h * 0.092);
    ctx.globalAlpha = 1;
    if (on) {
      ctx.fillStyle = GREEN;
      ctx.font = `800 ${h * 0.06}px ${FONT_FAMILY}`;
      ctx.fillText("✓", x + mw * 0.18, y + h * 0.09);
    }
  });
}

export function TicketParts() {
  const sectionId = usePlay((s) => s.sectionId);
  const stored = useTicket((s) => s);
  // ステージに 入る たびに はじめから
  useEffect(() => {
    useTicket.setState({ ...INITIAL_TICKET, notes: {} });
  }, []);
  // 場面から 始めた ときも、そこまでの 画面に する
  const base = ticketBaseOf(sectionId);
  const state: Screen = {
    read: base.read || Object.keys(stored.notes).length > 0,
    genin: base.genin || stored.genin,
    betsu: base.betsu || stored.betsu,
    told: base.told || stored.told !== null,
    fixed: stored.fixed,
  };
  const key = JSON.stringify(state);

  const monitorGeo = useMemo(
    () =>
      merge([
        box(0.22, 0.015, 0.16, "#3a3f47", { pos: [0, 0.7275, 0] }),
        box(0.04, 0.2, 0.03, "#3a3f47", { pos: [0, 0.83, -0.02] }),
        box(0.6, 0.37, 0.025, "#2a2e35", { pos: [0, TICKET_MONITOR[1], -0.01] }),
      ]),
    [],
  );
  useEffect(() => () => monitorGeo.dispose(), [monitorGeo]);

  return (
    <group position={[TICKET_MONITOR[0], 0, TICKET_MONITOR[2]]} rotation={[0, -0.18, 0]}>
      <mesh geometry={monitorGeo} material={FLAT} />
      <CanvasPanel
        width={0.56}
        height={0.33}
        ppm={1400}
        position={[0, TICKET_MONITOR[1], 0.0035]}
        emissive
        fontText={`${TICKET.issue.body.join("")}${TICKET.fields.map((f) => f.label).join("")}${TICKET.shop.rows.map((r) => r.label).join("")}${t("tkt.yen", { n: "0123456789," })}`}
        deps={[key]}
        draw={(ctx, w, h) => drawScreen(ctx, w, h, state)}
      />
    </group>
  );
}
