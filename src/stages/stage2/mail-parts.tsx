import { useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import type { NitteiTask } from "@/content/schema";
import { cellKey, dayParts, gameYear, nitteiOutcome, NITTEI_TASKS, useNittei } from "@/lib/nittei";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { CAL_H, CAL_SCREEN, CAL_W, CAL_Y } from "@/stages/stage2/mail-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";

/**
 * 日程の メール（ステージ id "mail"。docs/design/09_チケットと朝礼.md §13）だけで オフィスに 足す 物。
 * おくの かべの 大きい 画面（ほかの ステージの CI の 画面の 所）に、来週の 予定の 表。進むのに 要る 情報（2人の 予定）は
 * HTML の 画面だけで なく 3D の 中にも 置く（VR で 困らない ように）。見つけた こまは 緑の ○、決まった 打ち合わせは ピンク。
 * 画面は Interactable（cal-screen）。「日本の なぜ？」3つ（件名・候補日 3つ・様）。
 * 色・並びは HTML の 表（src/ui/hud/NitteiCalendar.tsx）と 同じ。濃い 色の 上の 字と ふりがなは 白。
 */

const TASK = NITTEI_TASKS[0]!;
const NAVY = "#1d3557";
const LINE = "#c9d6e3";

function drawCalendar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  task: NitteiTask,
  year: number,
  found: readonly string[],
  added: string | null,
) {
  ctx.fillStyle = "#f6f8fa";
  ctx.fillRect(0, 0, w, h);
  // 上の 帯: 題と 2人の 色
  const bandH = h * 0.13;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, bandH);
  drawRuby(ctx, task.title, w * 0.03, bandH * 0.8, { size: bandH * 0.42, color: "#ffffff" });
  let lx = w * 0.97;
  for (const p of [...task.people].reverse()) {
    const size = bandH * 0.3;
    ctx.font = `800 ${size}px ${FONT_FAMILY}`;
    const tw = ctx.measureText(p.name).width;
    drawRuby(ctx, p.name, lx, bandH * 0.8, { size, color: "#ffffff", align: "right" });
    lx -= tw + size * 0.4;
    ctx.fillStyle = p.color;
    roundRect(ctx, lx - size * 1.4, bandH * 0.52, size * 1.4, size * 0.7, size * 0.15);
    ctx.fill();
    lx -= size * 2.4;
  }

  // 表
  const top = bandH + h * 0.02;
  const left = w * 0.02;
  const timeW = w * 0.12;
  const colW = (w * 0.96 - timeW) / 5;
  const headH = h * 0.2;
  const rowH = (h - top - headH - h * 0.03) / task.slots.length;
  const gap = Math.max(2, w * 0.004);
  // 見出しの 行（日付と 曜日。白い 字）
  ctx.fillStyle = NAVY;
  roundRect(ctx, left, top, timeW - gap, headH - gap, gap * 2);
  ctx.fill();
  drawRuby(ctx, t("nittei.time"), left + (timeW - gap) / 2, top + headH * 0.68, {
    size: headH * 0.2,
    color: "#ffffff",
    align: "center",
  });
  for (let day = 1; day <= 5; day += 1) {
    const x = left + timeW + colW * (day - 1);
    const p = dayParts(task.weekAfter, day, year);
    ctx.fillStyle = NAVY;
    roundRect(ctx, x, top, colW - gap, headH - gap, gap * 2);
    ctx.fill();
    // 日付と 曜日を 2行に 分ける（1行だと となりの 列に はみ出す）
    drawRuby(ctx, p.md, x + (colW - gap) / 2, top + headH * 0.5, {
      size: headH * 0.22,
      color: "#ffffff",
      align: "center",
    });
    drawRuby(ctx, p.w, x + (colW - gap) / 2, top + headH * 0.9, {
      size: headH * 0.2,
      color: "#ffffff",
      align: "center",
    });
  }
  task.slots.forEach((slot, r) => {
    const y = top + headH + rowH * r;
    ctx.fillStyle = "#eef4fa";
    roundRect(ctx, left, y, timeW - gap, rowH - gap, gap * 2);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.font = `800 ${rowH * 0.2}px ${FONT_FAMILY}`;
    ctx.fillText(slot.start, left + (timeW - gap) / 2, y + rowH * 0.42);
    ctx.fillText(`${t("nittei.wave")}${slot.end}`, left + (timeW - gap) / 2, y + rowH * 0.75);
    ctx.textAlign = "left";
    for (let day = 1; day <= 5; day += 1) {
      const x = left + timeW + colW * (day - 1);
      const cw = colW - gap;
      const ch = rowH - gap;
      ctx.fillStyle = "#ffffff";
      roundRect(ctx, x, y, cw, ch, gap * 2);
      ctx.fill();
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1;
      ctx.stroke();
      // 上 = ヘンディさん、下 = 山本社長
      task.people.forEach((person, i) => {
        const b = person.busy.find((x2) => x2.day === day && x2.slot === slot.id);
        if (!b) return;
        const by = y + gap + (ch / 2 - gap) * i;
        const bh = ch / 2 - gap * 1.5;
        ctx.fillStyle = person.color;
        roundRect(ctx, x + gap, by, cw - gap * 2, bh, gap * 1.5);
        ctx.fill();
        drawRuby(ctx, b.what, x + cw / 2, by + bh * 0.82, {
          size: bh * 0.4,
          color: "#ffffff",
          align: "center",
        });
      });
      const key = cellKey({ day, slot: slot.id });
      if (added === key) {
        ctx.fillStyle = "#b8336a";
        roundRect(ctx, x, y, cw, ch, gap * 2);
        ctx.fill();
        // 「Aoba 打ち合わせ」は 長いので、スペースで 2行に 分ける
        const lines = task.event.split(" ");
        lines.forEach((line, li) => {
          drawRuby(ctx, line, x + cw / 2, y + ch * (lines.length > 1 ? 0.45 + li * 0.36 : 0.66), {
            size: ch * 0.18,
            color: "#ffffff",
            align: "center",
          });
        });
      } else if (found.includes(key)) {
        ctx.strokeStyle = "#1f9b6c";
        ctx.lineWidth = gap * 2.5;
        roundRect(ctx, x + gap, y + gap, cw - gap * 2, ch - gap * 2, gap * 2);
        ctx.stroke();
        ctx.lineWidth = gap * 2;
        ctx.beginPath();
        ctx.arc(x + cw / 2, y + ch / 2, ch * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
}

export function MailParts() {
  const waiting = usePlay((s) => s.waitingFor === "click:cal-screen");
  const found = useNittei((s) => s.found);
  const kouho = useNittei((s) => s.kouho);
  const added = useNittei((s) => s.added);
  const year = useMemo(() => gameYear(), []);
  // 送った あとは 送った 候補日、その 前は 見つけた こまに ○
  const marks = kouho.length > 0 ? kouho.map(cellKey) : found;
  // 予定に 入れた あとは、山本社長の 新しい 予定も 出す（§13-8）
  const task = useMemo(() => (added ? nitteiOutcome(TASK, kouho).task : TASK), [added, kouho]);
  const addedKey = added ? cellKey(added) : null;
  const fontText = useMemo(
    () =>
      [
        TASK.title,
        TASK.event,
        t("nittei.time"),
        ...TASK.people.flatMap((p) => [p.name, ...p.busy.map((b) => b.what)]),
        ...[1, 2, 3, 4, 5].map((d) => {
          const p = dayParts(TASK.weekAfter, d, year);
          return `${p.md}${p.w}`;
        }),
      ].join(""),
    [year],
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
          deps={[marks.join(","), addedKey, year]}
          draw={(ctx, w, h) => drawCalendar(ctx, w, h, task, year, added ? [] : marks, addedKey)}
        />
      </group>
      <Interactable
        id="cal-screen"
        approach={[CAL_SCREEN[0], -3.85]}
        marker={[CAL_SCREEN[0], CAL_Y + CAL_H / 2 + 0.15, CAL_SCREEN[2] + 0.1]}
        disabled={!waiting}
      >
        <mesh position={[CAL_SCREEN[0], CAL_Y, CAL_SCREEN[2] + 0.12]}>
          <boxGeometry args={[CAL_W + 0.1, CAL_H + 0.1, 0.12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 日本の なぜ？（画面の 左右と、自分の 席の パソコンの 横） */}
      <WhySpot
        why="mail-kouho3"
        position={[CAL_SCREEN[0] + CAL_W / 2 + 0.25, 1.1, CAL_SCREEN[2] + 0.15]}
        size={[0.3, 0.3, 0.2]}
      />
      <WhySpot
        why="mail-sama"
        position={[CAL_SCREEN[0] - CAL_W / 2 - 0.2, 1.1, CAL_SCREEN[2] + 0.15]}
        size={[0.25, 0.3, 0.2]}
      />
      <WhySpot why="mail-kenmei" position={[2.3, 0.82, 0.5]} size={[0.25, 0.2, 0.25]} />
    </>
  );
}
