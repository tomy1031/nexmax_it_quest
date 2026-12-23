import { useMemo } from "react";
import type { SeiriColumn } from "@/content/schema";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import {
  daysOf,
  dropSeiriCard,
  pickSeiriCard,
  SEIRI,
  SEIRI_CARDS,
  SEIRI_PAGES,
  totalDays,
  useSeiri,
} from "@/lib/seiri";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { CAL_H, CAL_SCREEN, CAL_W, CAL_Y } from "@/stages/stage2/mail-shots";
import { BOARD_H, BOARD_W, drawBlock, emoji, pill } from "@/stages/stage2/Whiteboard";
import { Interactable } from "@/three/Interactable";
import type { Shot } from "@/three/layout";

/**
 * 整理と 見積もり（ステージ id "aoba-seiri"。docs/design/19_案件の構成.md §15）の 3D の 物。
 * - SeiriBoard: 会議室A の ホワイトボード（stage3 の 白板と 同じ 所）。上に まだ 分けて いない カード、下に 3つの 列。
 *   カードを 押して 列を 押すと 動く（下の 画面と 同じ。VR では コントローラーの 光線。AGENTS.md ルール10）。
 * - SeiriScreen: オフィスの おくの かべの 画面（日程の メールの 予定の 表と 同じ 所）。基準の ページ（2日）と 作る ページ 4枚。
 *   数えた 番号・選んだ 大きさの 日数・合計の 日数も ここに 出る（進むのに 要る 情報を 3D の 中にも 置く）。
 * 濃い 色の 上の 字と ふりがなは 白。
 */

const BOARD_POS: [number, number, number] = [-0.8, 1.6, -3.47];
const PPM = 400;

const COL_BG: Record<SeiriColumn, string> = { must: "#fff1f1", nice: "#fff9e6", later: "#eef5fd" };
const COL_HEAD: Record<SeiriColumn, string> = {
  must: "#b5403a",
  nice: "#9a6a00",
  later: "#3a64a0",
};

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface CardRect extends Rect {
  id: string;
}

/** 板の 中の 並び（押した 所の 判定にも 使う。px）。 */
function layout(w: number, h: number, placed: Partial<Record<string, SeiriColumn>>) {
  const pad = w * 0.018;
  const pool = SEIRI_CARDS.filter((c) => !placed[c.id]);
  const poolTop = h * 0.11;
  const poolH = h * 0.2;
  const slotW = (w - pad * 2) / SEIRI_CARDS.length;
  const poolCards: CardRect[] = pool.map((c, i) => ({
    id: c.id,
    x: pad + i * slotW + 4,
    y: poolTop,
    w: slotW - 8,
    h: poolH,
  }));
  const colTop = h * 0.36;
  const colW = (w - pad * 4) / 3;
  const cols: (Rect & { id: SeiriColumn })[] = SEIRI.board.columns.map((c, i) => ({
    id: c.id,
    x: pad + i * (colW + pad),
    y: colTop,
    w: colW,
    h: h - colTop - pad,
  }));
  const colCards: CardRect[] = [];
  for (const col of cols) {
    const inCol = SEIRI_CARDS.filter((c) => placed[c.id] === col.id);
    const headH = h * 0.085;
    const cw = (col.w - 18) / 2;
    const ch = (col.h - headH - 24) / 4;
    inCol.forEach((c, i) => {
      colCards.push({
        id: c.id,
        x: col.x + 6 + (i % 2) * (cw + 6),
        y: col.y + headH + 12 + Math.floor(i / 2) * ch,
        w: cw,
        h: ch - 6,
      });
    });
  }
  return { pad, poolCards, cols, colCards };
}

const inRect = (r: Rect, x: number, y: number) =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function drawCard(
  ctx: CanvasRenderingContext2D,
  r: CardRect,
  selected: boolean,
  mark: "ok" | "ng" | undefined,
  mine: boolean,
) {
  const c = SEIRI_CARDS.find((x) => x.id === r.id)!;
  ctx.fillStyle =
    mark === "ng" ? "#fde8e6" : mark === "ok" ? "#e6f6ec" : selected ? "#fff3c4" : "#ffffff";
  roundRect(ctx, r.x, r.y, r.w, r.h, 16);
  ctx.fill();
  ctx.lineWidth = selected ? 9 : 4;
  ctx.strokeStyle =
    mark === "ng" ? "#b03a2e" : mark === "ok" ? "#1f7a4d" : selected ? "#e08a1e" : "#e2cfae";
  ctx.stroke();
  emoji(ctx, c.icon, r.x + r.h * 0.32, r.y + r.h * 0.5, Math.min(r.h * 0.42, 40));
  drawBlock(ctx, c.label, r.x + r.h * 0.62, r.y - 4, r.w - r.h * 0.7, r.h, 24, "#3a2c23", "left");
  // 自分が 聞いた カードの 印（緑の 点）
  if (mine) {
    ctx.fillStyle = "#1f8a5c";
    ctx.beginPath();
    ctx.arc(r.x + r.w - 12, r.y + 12, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function SeiriBoard() {
  const placed = useSeiri((s) => s.placed);
  const selected = useSeiri((s) => s.selected);
  const marks = useSeiri((s) => s.marks);
  const heard = useSeiri((s) => s.heard);
  const waiting = usePlay((s) => s.waitingFor === "click:board");
  const fontText = useMemo(
    () =>
      [
        t("seiri.boardPool"),
        ...SEIRI.board.columns.flatMap((c) => [c.label, c.sub]),
        ...SEIRI_CARDS.map((c) => c.label),
      ].join(""),
    [],
  );
  const placedKey = SEIRI_CARDS.map((c) => placed[c.id] ?? "-").join(",");
  const marksKey = marks ? Object.entries(marks).join(",") : "";
  const heardKey = Object.entries(heard)
    .map(([k, v]) => `${k}:${String(v?.mine)}`)
    .join(",");

  return (
    <>
      <group position={BOARD_POS}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[BOARD_W + 0.12, BOARD_H + 0.12, 0.04]} />
          <meshStandardMaterial color="#c9ced6" metalness={0.3} roughness={0.5} />
        </mesh>
        <mesh position={[0, -BOARD_H / 2 - 0.06, 0.05]}>
          <boxGeometry args={[BOARD_W * 0.9, 0.04, 0.1]} />
          <meshStandardMaterial color="#b8bec7" />
        </mesh>
        <CanvasPanel
          width={BOARD_W}
          height={BOARD_H}
          ppm={PPM}
          fontText={fontText}
          deps={[placedKey, selected, marksKey, heardKey]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fdfdfb";
            ctx.fillRect(0, 0, w, h);
            const L = layout(w, h, placed);
            pill(ctx, t("seiri.boardPool"), L.pad, h * 0.02, h * 0.075, "#5c463a");
            for (const r of L.poolCards)
              drawCard(ctx, r, selected === r.id, undefined, Boolean(heard[r.id]?.mine));
            for (const col of L.cols) {
              const def = SEIRI.board.columns.find((c) => c.id === col.id)!;
              ctx.fillStyle = COL_BG[col.id];
              roundRect(ctx, col.x, col.y, col.w, col.h, 22);
              ctx.fill();
              ctx.lineWidth = selected ? 8 : 3;
              ctx.strokeStyle = selected ? "#f0b44c" : "#d9dde3";
              ctx.stroke();
              const headH = h * 0.085;
              ctx.fillStyle = COL_HEAD[col.id];
              roundRect(ctx, col.x + 6, col.y + 6, col.w - 12, headH, 16);
              ctx.fill();
              emoji(ctx, def.icon, col.x + headH * 0.55, col.y + 6 + headH / 2, headH * 0.5);
              drawRuby(ctx, def.label, col.x + headH, col.y + headH * 0.82, {
                size: headH * 0.46,
                color: "#ffffff",
              });
              drawRuby(ctx, def.sub, col.x + col.w - 16, col.y + headH * 0.82, {
                size: headH * 0.3,
                color: "#ffffff",
                align: "right",
              });
            }
            for (const r of L.colCards)
              drawCard(ctx, r, selected === r.id, marks?.[r.id], Boolean(heard[r.id]?.mine));
          }}
          onPick={(x, y) => {
            const L = layout(BOARD_W * PPM, BOARD_H * PPM, useSeiri.getState().placed);
            const card = [...L.poolCards, ...L.colCards].find((r) => inRect(r, x, y));
            if (card) return pickSeiriCard(card.id);
            const col = L.cols.find((r) => inRect(r, x, y));
            if (col) dropSeiriCard(col.id);
          }}
        />
      </group>
      {/* 「ホワイトボードを 見よう」の 間だけ、板の 前に 押せる 箱を 置く（カードを 押す 時は じゃまを しない） */}
      {waiting && (
        <Interactable
          id="board"
          approach={[BOARD_POS[0], -2.4]}
          marker={[BOARD_POS[0], BOARD_POS[1] + BOARD_H / 2 + 0.2, BOARD_POS[2] + 0.1]}
        >
          <mesh position={[BOARD_POS[0], BOARD_POS[1], BOARD_POS[2] + 0.1]}>
            <boxGeometry args={[BOARD_W, BOARD_H, 0.1]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}

// ── オフィスの かべの 画面 ─────────────────────────────

/** 台本の focus で 使う カメラ（日程の メールの かべの 画面と 同じ 向き）。OfficeFloorScene の shots に 足す。 */
export const SEIRI_SHOTS: Record<string, Shot> = {
  "page-screen": {
    pos: [CAL_SCREEN[0], 1.1, -2.75],
    look: [CAL_SCREEN[0], 1.06, CAL_SCREEN[2]],
    fov: 44,
  },
};

function drawThumb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  blocks: number,
  unit: number,
  accent: string,
) {
  const h = unit * (blocks + 1) + unit * 0.6;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = "#c9d6e3";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = accent;
  roundRect(ctx, x + 6, y + 6, w - 12, unit * 0.6, 4);
  ctx.fill();
  ctx.fillStyle = "#dfe7ef";
  for (let i = 0; i < blocks; i += 1) {
    roundRect(ctx, x + 6, y + 6 + unit * (i + 1), w - 12, unit * 0.7, 4);
    ctx.fill();
  }
  return h;
}

export function SeiriScreen() {
  const waiting = usePlay((s) => s.waitingFor === "click:page-screen");
  const counted = useSeiri((s) => s.counted);
  const sizes = useSeiri((s) => s.sizes);
  const est = SEIRI.estimate;
  const allSized = SEIRI_PAGES.every((p) => sizes[p.id]);
  const fontText = useMemo(
    () =>
      [
        t("seiri.screenTitle"),
        t("seiri.screenPages"),
        t("seiri.base"),
        t("seiri.daysLabel"),
        est.base.label,
        ...SEIRI_PAGES.map((p) => p.label),
        "0123456789",
        t("seiri.daysN", { n: 0 }),
      ].join(""),
    [est.base.label],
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
          deps={[counted.join(","), JSON.stringify(sizes)]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#f6f8fa";
            ctx.fillRect(0, 0, w, h);
            const band = h * 0.13;
            ctx.fillStyle = "#1d3557";
            ctx.fillRect(0, 0, w, band);
            drawRuby(ctx, t("seiri.screenTitle"), w * 0.03, band * 0.8, {
              size: band * 0.42,
              color: "#ffffff",
            });
            const unit = h * 0.07;
            // 左: 基準の ページ
            const lx = w * 0.04;
            const tw = w * 0.13;
            drawRuby(ctx, t("seiri.base"), lx, band + h * 0.09, {
              size: h * 0.05,
              color: "#1d3557",
            });
            const th = drawThumb(ctx, lx, band + h * 0.12, tw, est.base.blocks, unit, "#8c959f");
            ctx.fillStyle = "#1d3557";
            roundRect(ctx, lx, band + h * 0.14 + th, tw, h * 0.09, h * 0.045);
            ctx.fill();
            drawRuby(
              ctx,
              t("seiri.daysN", { n: est.base.days }),
              lx + tw / 2,
              band + h * 0.21 + th,
              {
                size: h * 0.055,
                color: "#ffffff",
                align: "center",
              },
            );
            drawBlock(
              ctx,
              est.base.label,
              lx + tw / 2,
              h * 0.84,
              tw + w * 0.04,
              h * 0.15,
              26,
              "#424a53",
            );
            // 区切り
            ctx.fillStyle = "#c9d6e3";
            ctx.fillRect(w * 0.22, band + h * 0.04, 3, h * 0.8);
            // 右: 作る ページ
            drawRuby(ctx, t("seiri.screenPages"), w * 0.25, band + h * 0.09, {
              size: h * 0.05,
              color: "#1d3557",
            });
            const n = SEIRI_PAGES.length;
            const gw = (w * 0.72) / n;
            SEIRI_PAGES.forEach((p, i) => {
              const x = w * 0.25 + i * gw + gw * 0.18;
              const pw = gw * 0.5;
              const ph = drawThumb(ctx, x, band + h * 0.12, pw, p.blocks, unit, "#2f7a52");
              const no = counted.indexOf(p.id);
              if (no >= 0) {
                ctx.fillStyle = "#1f7a4d";
                ctx.beginPath();
                ctx.arc(x + pw, band + h * 0.12, h * 0.035, 0, Math.PI * 2);
                ctx.fill();
                drawRuby(ctx, String(no + 1), x + pw, band + h * 0.135, {
                  size: h * 0.045,
                  color: "#ffffff",
                  align: "center",
                });
              }
              const sz = sizes[p.id];
              if (sz) {
                drawRuby(
                  ctx,
                  t("seiri.daysN", { n: daysOf(sz) }),
                  x + pw / 2,
                  band + h * 0.2 + ph,
                  {
                    size: h * 0.055,
                    color: "#1f7a4d",
                    align: "center",
                  },
                );
              }
              drawBlock(ctx, p.label, x + pw / 2, h * 0.75, gw * 0.95, h * 0.2, 24, "#1f2328");
            });
            if (allSized) {
              drawRuby(
                ctx,
                `${t("seiri.daysLabel")} ${t("seiri.daysN", { n: totalDays() })}`,
                w * 0.97,
                band * 0.8,
                { size: band * 0.38, color: "#ffffff", align: "right" },
              );
            }
          }}
        />
      </group>
      {waiting && (
        <Interactable
          id="page-screen"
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
