import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { LaptopScreen } from "@/factory/small-parts";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import {
  applyYukyuFx,
  deadline,
  grantDate,
  leftDays,
  md,
  useYukyuScene,
  wOf,
  YUKYU,
  yoteiDate,
  yoteiFreeDays,
  yukyuAt,
  yukyuYear,
  type YukyuScene,
} from "@/lib/yukyu";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { KINTAI_MY_DESK } from "@/stages/stage2/kintai-shots";
import {
  YUKYU_SCREEN,
  YUKYU_SCREEN_H,
  YUKYU_SCREEN_W,
  YUKYU_SCREEN_Y,
} from "@/stages/stage2/yukyu-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";

/**
 * 有給休暇（ステージ id "yukyu"。docs/design/12_1日目の流れ.md §6 の 11）だけで オフィスに 足す 物。
 * - 自分の ノートパソコンの 画面: 勤怠の 画面（Nexmax Kintai）の 有給の 所（のこりの 日数・もらえる 日・選んだ 休み）。
 * - おくの かべの 大きい 画面（ほかの ステージの CI の 画面の 所）: 11月の 第2週の チームの 予定と、選んだ 休み・締め切り。
 * 進むのに 要る 情報（予定・日付）は HTML の 画面だけで なく 3D の 中にも 置く（必ず守るルール10）。クリックは Interactable。
 * 色は HTML の 画面（src/ui/hud/YukyuPanel.tsx）と 同じ。濃い 色の 上の 字と ふりがなは 白。
 */

const WHITE = "#ffffff";
const NAVY = "#1d3557";
const PALM = "#2f6f5e";
const RED = "#b03a2e";
const INK = "#3a332c";

export function YukyuParts() {
  useEffect(() => {
    useYukyuScene.setState(yukyuAt(usePlay.getState().sectionId));
    const off = onFx((id) => useYukyuScene.setState((s) => applyYukyuFx(s, id)));
    return () => {
      off();
      useYukyuScene.setState(yukyuAt(""));
    };
  }, []);
  const st = useYukyuScene();
  const waiting = usePlay((s) => s.waitingFor === "click:yukyu-cal");
  const year = useMemo(() => yukyuYear(), []);
  const fontText = useMemo(
    () =>
      [
        t("yukyu.left"),
        t("yukyu.title"),
        t("yukyu.week"),
        t("yukyu.me"),
        t("yukyu.deadline"),
        t("yukyu.grantDay"),
        ...YUKYU.yotei.rows.flatMap((r) => [r.name, ...r.busy.map((b) => b.what)]),
        ...[1, 2, 3, 4, 5].map((d) => `${md(yoteiDate(year, d))}${wOf(yoteiDate(year, d))}`),
        md(deadline(year)),
        md(grantDate(year)),
        "0123456789",
      ].join(""),
    [year],
  );
  const [sx, , sz] = YUKYU_SCREEN;
  return (
    <>
      {/* 自分の ノートパソコンの 画面（OfficeFloorScene の 画面の 代わり） */}
      <LaptopScreen
        key={`${st.morau}-${st.picked}-${st.october}-${st.approved}`}
        position={[KINTAI_MY_DESK[0], 0.72, KINTAI_MY_DESK[1] - 0.05]}
        ppm={900}
        fontText={fontText}
        draw={(ctx, w, h) => drawLaptop(ctx, w, h, st, year)}
      />

      {/* おくの かべの 大きい 画面（11月の 予定） */}
      <group position={YUKYU_SCREEN}>
        <Prop url="office/wall-display" position={[0, 0, 0]} />
        <CanvasPanel
          width={YUKYU_SCREEN_W}
          height={YUKYU_SCREEN_H}
          ppm={640}
          position={[0, YUKYU_SCREEN_Y, 0.075]}
          emissive
          fontText={fontText}
          deps={[st.picked, st.shimekiri, st.approved, year]}
          draw={(ctx, w, h) => drawWeek(ctx, w, h, st, year)}
        />
      </group>
      <Interactable
        id="yukyu-cal"
        approach={[sx, -3.85]}
        marker={[sx, YUKYU_SCREEN_Y + YUKYU_SCREEN_H / 2 + 0.15, sz + 0.1]}
        disabled={!waiting}
      >
        <mesh position={[sx, YUKYU_SCREEN_Y, sz + 0.12]}>
          <boxGeometry args={[YUKYU_SCREEN_W + 0.1, YUKYU_SCREEN_H + 0.1, 0.12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* ことばの 印（画面の 左上の「有給休暇」）・日本の なぜ？（画面の 左右と、パソコンの 横） */}
      <WordSpot
        word="yukyu"
        position={[
          sx - YUKYU_SCREEN_W / 2 + 0.25,
          YUKYU_SCREEN_Y + YUKYU_SCREEN_H / 2 - 0.08,
          sz + 0.1,
        ]}
        size={[0.4, 0.12]}
        markerUp={0.06}
      />
      <WhySpot
        why="yukyu-hikitsugi"
        position={[sx + YUKYU_SCREEN_W / 2 + 0.25, 1.1, sz + 0.15]}
        size={[0.3, 0.3, 0.2]}
      />
      <WhySpot why="yukyu-riyu" position={[2.3, 0.82, 0.5]} size={[0.25, 0.2, 0.25]} />
    </>
  );
}

/** パソコンの 勤怠の 画面（紺の 帯・のこりの 有給・もらえる 日・選んだ 休み）。 */
function drawLaptop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: YukyuScene,
  year: number,
) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h * 0.18);
  ctx.fillStyle = WHITE;
  ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
  ctx.fillText(t("yukyu.system"), w * 0.04, h * 0.13);
  // のこりの 有給（大きい 数）
  drawRuby(ctx, t("yukyu.left"), w * 0.06, h * 0.38, { size: h * 0.09, color: NAVY });
  drawRuby(ctx, t("yukyu.days", { n: leftDays(st) }), w * 0.94, h * 0.52, {
    size: h * 0.2,
    color: PALM,
    weight: 900,
    align: "right",
  });
  // 下の 行: もらえる 日（4月の 間）か、選んだ 休み
  ctx.fillStyle = st.october ? "#dff3ea" : "#eef1f5";
  roundRect(ctx, w * 0.05, h * 0.62, w * 0.9, h * 0.3, h * 0.04);
  ctx.fill();
  if (st.picked) {
    const free = yoteiFreeDays().map((d) => md(yoteiDate(year, d)));
    drawRuby(ctx, `${t("yukyu.title")} ${free.join(t("nittei.bullet"))}`, w * 0.5, h * 0.82, {
      size: h * 0.09,
      color: INK,
      align: "center",
    });
  } else if (st.morau) {
    drawRuby(ctx, `${t("yukyu.grantDay")} ${md(grantDate(year))}`, w * 0.5, h * 0.82, {
      size: h * 0.09,
      color: INK,
      align: "center",
    });
  } else {
    ctx.fillStyle = "#8c959f";
    ctx.textAlign = "center";
    ctx.font = `900 ${h * 0.14}px ${FONT_FAMILY}`;
    ctx.fillText("?", w * 0.5, h * 0.83);
    ctx.textAlign = "left";
  }
}

/** かべの 画面: 11月の 第2週（家族・チーム・ヘンディさん・あなた）。締め切りが 分かったら 下に 赤い 帯。 */
function drawWeek(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  st: YukyuScene,
  year: number,
) {
  ctx.fillStyle = "#f6f8fa";
  ctx.fillRect(0, 0, w, h);
  const bandH = h * 0.13;
  ctx.fillStyle = "#d9772b";
  ctx.fillRect(0, 0, w, bandH);
  drawRuby(ctx, t("yukyu.week"), w * 0.03, bandH * 0.8, { size: bandH * 0.42, color: WHITE });
  const left = w * 0.02;
  const nameW = w * 0.2;
  const colW = (w * 0.96 - nameW) / 5;
  const top = bandH + h * 0.02;
  const headH = h * 0.15;
  const rows = [...YUKYU.yotei.rows.map((r) => r.id), "me"];
  const footH = st.shimekiri ? h * 0.12 : 0;
  const rowH = (h - top - headH - footH - h * 0.03) / rows.length;
  const gap = Math.max(2, w * 0.004);
  // 見出しの 行（日付と 曜日。白い 字）
  for (let d = 1; d <= 5; d += 1) {
    const x = left + nameW + colW * (d - 1);
    const date = yoteiDate(year, d);
    ctx.fillStyle = NAVY;
    roundRect(ctx, x, top, colW - gap, headH - gap, gap * 2);
    ctx.fill();
    // 日付と 曜日を 2行に 分ける（1行だと となりの 列に はみ出す）
    const size = Math.min(headH * 0.24, colW * 0.17);
    drawRuby(ctx, md(date), x + (colW - gap) / 2, top + headH * 0.5, {
      size,
      color: WHITE,
      align: "center",
    });
    drawRuby(ctx, t("nittei.wParen", { w: wOf(date) }), x + (colW - gap) / 2, top + headH * 0.92, {
      size,
      color: WHITE,
      align: "center",
    });
  }
  const free = yoteiFreeDays();
  rows.forEach((id, i) => {
    const y = top + headH + rowH * i;
    const row = YUKYU.yotei.rows.find((r) => r.id === id);
    const name = row ? row.name : t("yukyu.me");
    const color = row ? row.color : PALM;
    drawRuby(ctx, name, left + gap, y + rowH * 0.66, { size: rowH * 0.3, color });
    for (let d = 1; d <= 5; d += 1) {
      const x = left + nameW + colW * (d - 1);
      const b = row?.busy.find((v) => v.day === d);
      const mine = !row && st.picked && free.includes(d);
      ctx.fillStyle = b ? color : mine ? PALM : "#e7ecf2";
      roundRect(ctx, x, y + gap, colW - gap, rowH - gap * 2, gap * 2);
      ctx.fill();
      const label = b ? b.what : mine ? t("yukyu.title") : "";
      if (label)
        drawRuby(ctx, label, x + (colW - gap) / 2, y + rowH * 0.66, {
          size: Math.min(rowH * 0.28, (colW / Math.max(4, label.length)) * 1.05),
          color: WHITE,
          align: "center",
        });
    }
  });
  if (st.shimekiri) {
    const y = h - footH - h * 0.015;
    ctx.fillStyle = RED;
    roundRect(ctx, left, y, w * 0.96, footH, gap * 3);
    ctx.fill();
    drawRuby(ctx, `${t("yukyu.deadline")} ${md(deadline(year))}`, w / 2, y + footH * 0.72, {
      size: footH * 0.42,
      color: WHITE,
      align: "center",
    });
  }
}
