import { KYOTO_WALL, RailSetting } from "@/stages/travel-art/rail";
import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, FLAT, merge, stairs } from "@/factory/kit";
import { SunRays, type Ray } from "@/factory/atmosphere";
import { StationLights } from "@/factory/station-finish";
import { HangingSign, Hall } from "@/factory/station-parts";
import { AR_RUBY, drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { Prop } from "@/factory/props";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { walkTo } from "@/three/player";

/**
 * JR 京都駅の 改札の 中（週末の 京都。docs/design/13_週ごとの並び.md §6-1）。
 * 発車案内の 掲示板（3本の 電車。行ごとに 押せる）と、奈良線の 停車駅の 表を 読んで、
 * 稲荷に 止まる 次の 電車を 選び、その 線の のりば（階段）へ 行く。
 *
 * 事実の 出どころは docs/research/週末の観光.md（奈良線の 停車駅・快速も 稲荷に 止まる・約9分）。
 * 掲示板の 時刻（10:02 など）は 作り物。のりばの 番号は 確かめて いないので 出さない（線の 名前だけ）。
 * 進むのに 要る 字（掲示板・表・のりばの 看板）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: start（改札を 入った 所）
 *   アップ: hyo・both（掲示板と 表を いっしょに）
 *   押せる 物: hyo・train-1/2/3（掲示板の 行）・stairs-kyoto・stairs-nara
 *   演出（fx）: go-stairs（奈良線の 階段の 下へ 歩く）
 */

const WALK: Rect = { minX: -8.2, maxX: 8.2, minZ: -4.6, maxZ: 6.2 };
/** 掲示板（天井から 下がる）。中心の x・z と、いちばん 上の y。 */
const BOARD = { x: -0.9, z: -1.6, top: 3.12, w: 3.3 };
const HEAD_H = 0.3;
const ROW_H = 0.36;
/** 停車駅の 表（立てた 白い 板）。 */
const HYO: V3 = [2.75, 1.45, -1.6];
const HYO_W = 1.7;
const HYO_H = 1.5;
/** のりばの 階段（おくの かべの 前。-z へ 上る）。 */
const STAIRS = { kyoto: -4.6, nara: 4.6 };
const STAIRS_Z = -4.9;

/** 掲示板と のりばの 看板を つる はり（z）。 */
const SIGN_BEAMS = [BOARD.z, STAIRS_Z + 0.5];
/** ガラスの 屋根から さす 日の 光。 */
const SUN_RAYS: Ray[] = [
  { from: [5.6, 7.2, -5.4], to: [-1.6, 0, -2.6], width: 1.5 },
  { from: [6.4, 6.8, -3.6], to: [1.4, 0, -0.6], width: 1.3 },
  { from: [6.6, 6.6, -1.4], to: [2.6, 0, 1.6], width: 1.1 },
];

/** 掲示板の 1行（ui.json の キー）。 */
const TRAINS: readonly {
  id: string;
  time: string;
  kind: UiKey;
  line: UiKey;
  dest: UiKey;
  color: string;
}[] = [
  {
    id: "train-1",
    time: "10:02",
    kind: "kyoto.train1.kind",
    line: "kyoto.train1.line",
    dest: "kyoto.train1.dest",
    color: "#3f7fd0",
  },
  {
    id: "train-2",
    time: "10:05",
    kind: "kyoto.train2.kind",
    line: "kyoto.train2.line",
    dest: "kyoto.train2.dest",
    color: "#b36b2c",
  },
  {
    id: "train-3",
    time: "10:11",
    kind: "kyoto.train3.kind",
    line: "kyoto.train3.line",
    dest: "kyoto.train3.dest",
    color: "#b36b2c",
  },
];

/** 奈良線の 停車駅（京都 → 六地蔵）。普通は 全部 止まる。みやこ路快速は JR藤森・桃山を 通る（docs/research/週末の観光.md）。 */
const STOPS: readonly { name: UiKey; miyako: boolean }[] = [
  { name: "kyoto.st.kyoto", miyako: true },
  { name: "kyoto.st.tofukuji", miyako: true },
  { name: "kyoto.st.inari", miyako: true },
  { name: "kyoto.st.fujinomori", miyako: false },
  { name: "kyoto.st.momoyama", miyako: false },
  { name: "kyoto.st.rokujizo", miyako: true },
];

const rowY = (i: number) => BOARD.top - HEAD_H - ROW_H * (i + 0.5);

export function KyotoEkiScene() {
  useSceneLayout({
    anchors: {
      start: { pos: [0.4, 0, 2.2], yaw: Math.PI },
    },
    walk: [WALK],
    blocks: [
      { minX: HYO[0] - 0.9, maxX: HYO[0] + 0.9, minZ: HYO[2] - 0.3, maxZ: HYO[2] + 0.3 },
      {
        minX: STAIRS.kyoto - 1.4,
        maxX: STAIRS.kyoto + 1.4,
        minZ: STAIRS_Z - 2.6,
        maxZ: STAIRS_Z + 0.1,
      },
      {
        minX: STAIRS.nara - 1.4,
        maxX: STAIRS.nara + 1.4,
        minZ: STAIRS_Z - 2.6,
        maxZ: STAIRS_Z + 0.1,
      },
    ],
    shots: {
      hyo: { pos: [HYO[0] - 0.1, 1.6, HYO[2] + 2.0], look: [HYO[0], 1.4, HYO[2]], fov: 46 },
      // 掲示板と 表を いっしょに（左に 掲示板・右に 表。下の 選ぶ 窓に かからない 高さ）
      both: { pos: [0.7, 1.75, 3.6], look: [0.7, 1.67, -1.6], fov: 50 },
    },
    // 低めの カメラで、おくの かべの 方を 向く（天井の 掲示板・のりばの 看板が 画面の 上で 切れない）
    camera: { mode: "follow", distance: 4.4, height: 1.75, yaw: 0 },
    bounds: { minX: -8.6, maxX: 8.6, minZ: -6.6, maxZ: 6.6, maxY: 3.2 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const choosing = waiting === "click:train-2";
  const toStairs = waiting === "click:stairs-nara";

  useEffect(
    () =>
      onFx((id) => {
        if (id === "go-stairs") {
          playSfx("pi");
          walkTo(STAIRS.nara, STAIRS_Z + 0.55);
        }
      }),
    [],
  );

  const fixtures = useMemo(
    () =>
      merge([
        // 掲示板の つり下げ棒
        box(0.05, 0.42, 0.05, "#d9cfbf", { pos: [BOARD.x - 1.2, BOARD.top + 0.21, BOARD.z] }),
        box(0.05, 0.42, 0.05, "#d9cfbf", { pos: [BOARD.x + 1.2, BOARD.top + 0.21, BOARD.z] }),
        // 掲示板の 黒い わく
        box(BOARD.w + 0.1, HEAD_H + ROW_H * 3 + 0.1, 0.1, "#343848", {
          pos: [BOARD.x, BOARD.top - (HEAD_H + ROW_H * 3) / 2, BOARD.z - 0.06],
        }),
        // 表の 足
        block(0.08, 0.7, 0.08, "#cf9f6c", { pos: [HYO[0] - 0.6, 0, HYO[2]] }),
        block(0.08, 0.7, 0.08, "#cf9f6c", { pos: [HYO[0] + 0.6, 0, HYO[2]] }),
        box(HYO_W + 0.08, HYO_H + 0.08, 0.06, "#cf9f6c", { pos: [HYO[0], HYO[1], HYO[2] - 0.04] }),
        // のりばの 階段（両がわに 低い かべ）
        ...[STAIRS.kyoto, STAIRS.nara].flatMap((x) => [
          stairs(8, 2.4, 0.2, 0.26, "#e6dac6", { pos: [x, 0, STAIRS_Z] }),
          block(0.12, 1.9, 2.8, "#f3e3c8", { pos: [x - 1.26, 0, STAIRS_Z - 1.35] }),
          block(0.12, 1.9, 2.8, "#f3e3c8", { pos: [x + 1.26, 0, STAIRS_Z - 1.35] }),
        ]),
      ]),
    [],
  );

  return (
    <>
      <RailSetting kind="kyoto" />
      <StationLights sun />
      <SunRays rays={SUN_RAYS} strength={0.26} slats={2} />
      <color attach="background" args={["#cfe6f5"]} />
      <Hall
        width={18}
        depth={14}
        height={KYOTO_WALL}
        roof="glass"
        beams={SIGN_BEAMS}
        floor="#dcd8ce"
        band="#cf9f6c"
        wall={{ color: "#fff6e4", surf: "plaster" }}
        pillars={[
          [-6.6, 2.4],
          [6.6, 2.4],
        ]}
      />
      <mesh geometry={fixtures} material={FLAT} />
      <WalkSurface size={[18, 12]} />

      {/* 発車案内の 掲示板（見出し ＋ 3行。行を 押すと その 電車を 選ぶ） */}
      <CanvasPanel
        width={BOARD.w}
        height={HEAD_H}
        ppm={420}
        position={[BOARD.x, BOARD.top - HEAD_H / 2, BOARD.z]}
        emissive
        fontText={t("kyoto.led.title")}
        draw={(ctx, w, h) => drawHead(ctx, w, h)}
      />
      {TRAINS.map((tr, i) => (
        <Interactable
          key={tr.id}
          id={tr.id}
          marker={[BOARD.x + BOARD.w / 2 + 0.22, rowY(i), BOARD.z + 0.05]}
          disabled={!choosing}
        >
          <CanvasPanel
            width={BOARD.w}
            height={ROW_H}
            ppm={420}
            position={[BOARD.x, rowY(i), BOARD.z]}
            emissive
            fontText={`${t(tr.kind)}${t(tr.line)}${t(tr.dest)}`}
            draw={(ctx, w, h) => drawRow(ctx, w, h, tr)}
          />
        </Interactable>
      ))}

      {/* 奈良線の 停車駅の 表 */}
      <Interactable
        id="hyo"
        approach={[HYO[0] - 0.2, HYO[2] + 1.2]}
        marker={[HYO[0] + HYO_W / 2 + 0.15, HYO[1] + 0.5, HYO[2] + 0.05]}
        disabled={waiting !== "click:hyo"}
      >
        <CanvasPanel
          width={HYO_W}
          height={HYO_H}
          ppm={360}
          position={HYO}
          fontText={[
            t("kyoto.hyo.title"),
            t("kyoto.hyo.stop"),
            t("kyoto.hyo.pass"),
            t("kyoto.hyo.note"),
            t("kyoto.train2.kind"),
            t("kyoto.train3.kind"),
            ...STOPS.map((s) => t(s.name)),
          ].join("")}
          draw={(ctx, w, h) => drawHyo(ctx, w, h)}
        />
      </Interactable>
      <WordSpot
        word="teishaeki"
        position={[HYO[0] + 0.1, HYO[1] + HYO_H * 0.39, HYO[2] + 0.02]}
        size={[0.9, 0.18]}
      />

      {/* のりばの 看板と 階段 */}
      <HangingSign
        // 右の 矢印が 発車案内の 板に かくれない 所
        position={[STAIRS.kyoto - 0.35, 2.75, STAIRS_Z + 0.5]}
        width={2.6}
        height={0.46}
        spec={{ lines: [], text: t("kyoto.sign.kyotoLine"), en: "JR Kyoto Line", arrow: "up" }}
      />
      <HangingSign
        position={[STAIRS.nara, 2.75, STAIRS_Z + 0.5]}
        width={2.6}
        height={0.46}
        spec={{ lines: [], text: t("kyoto.sign.naraLine"), en: "Nara Line", arrow: "up" }}
      />
      {(["kyoto", "nara"] as const).map((k) => (
        <Interactable
          key={k}
          id={`stairs-${k}`}
          approach={[STAIRS[k], STAIRS_Z + 0.6]}
          marker={[STAIRS[k], 2.15, STAIRS_Z - 0.6]}
          disabled={!toStairs}
        >
          <mesh position={[STAIRS[k], 1.0, STAIRS_Z - 1.2]}>
            <boxGeometry args={[2.4, 2.0, 2.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      ))}
      <WordSpot word="homen" position={[STAIRS.nara, 2.62, STAIRS_Z + 0.54]} size={[0.6, 0.2]} />

      <Prop url="station/bench" position={[-6.2, 0, 4.6]} rotationY={Math.PI / 2} />
      <Prop url="station/clock" position={[6.4, 0, 0.4]} />
      <Crowd
        people={[
          { pos: [-2.6, 0, 1.4], yaw: Math.PI, casual: true, holding: "phone" },
          { pos: [4.6, 0, -2.6], yaw: Math.PI, casual: true },
          { pos: [-6.0, 0, -2.2], yaw: 1.2, casual: true, holding: "coffee" },
        ]}
      />
      <Walkers
        people={[
          { from: [-7.5, 2.6], to: [7.5, 2.6], speed: 1.0, at: 0.2, casual: true },
          { from: [7.2, 5.2], to: [-6.8, 5.2], speed: 1.1, at: 0.6, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

/** 掲示板の 見出し（紺の 地に 白い 字）。 */
function drawHead(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = "#23293a";
  ctx.fillRect(0, 0, W, H);
  drawRuby(ctx, t("kyoto.led.title"), W * 0.03, H * 0.8, {
    size: H * 0.42,
    color: "#ffffff",
    rubyColor: AR_RUBY,
  });
}

/** 掲示板の 1行（黒い 地に 白い 字。線の 色は 左の 小さい 帯だけ）。 */
function drawRow(ctx: CanvasRenderingContext2D, W: number, H: number, tr: (typeof TRAINS)[number]) {
  ctx.fillStyle = "#0b0b0d";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(0, H - 2, W, 2);
  ctx.fillStyle = tr.color;
  ctx.fillRect(W * 0.012, H * 0.18, W * 0.012, H * 0.64);
  const y = H * 0.8;
  const size = H * 0.4;
  const o = { size, color: "#ffffff", rubyColor: AR_RUBY };
  ctx.font = `800 ${size}px monospace`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(tr.time, W * 0.04, y);
  drawRuby(ctx, t(tr.kind), W * 0.2, y, o);
  drawRuby(ctx, t(tr.line), W * 0.53, y, o);
  ctx.font = `800 ${size}px ${FONT_FAMILY}`;
  drawRuby(ctx, t(tr.dest), W * 0.97, y, { ...o, size: size * 0.85, align: "right" });
}

/** 奈良線の 停車駅の 表（白い 板に 黒い 字。● 止まる・─ 通る）。 */
function drawHyo(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = "#fbfaf6";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#b36b2c";
  ctx.fillRect(0, 0, W, H * 0.13);
  drawRuby(ctx, t("kyoto.hyo.title"), W * 0.05, H * 0.105, {
    size: H * 0.065,
    color: "#ffffff",
    rubyColor: "#ffffff",
  });
  const ink = "#2b2522";
  const cols = [W * 0.08, W * 0.56, W * 0.83];
  const head = H * 0.235;
  const lineH = H * 0.085;
  const small = { size: H * 0.042, color: ink, rubyColor: "#0a6bd6" };
  drawRuby(ctx, t("kyoto.train3.kind"), cols[1]!, head, { ...small, align: "center" });
  drawRuby(ctx, t("kyoto.train2.kind"), cols[2]!, head, {
    ...small,
    size: H * 0.034,
    align: "center",
  });
  ctx.fillStyle = "#d9d3c7";
  ctx.fillRect(W * 0.04, head + H * 0.02, W * 0.92, 2);
  STOPS.forEach((s, i) => {
    const y = head + lineH * (i + 1.05);
    if (i % 2 === 0) {
      ctx.fillStyle = "#f1ede4";
      ctx.fillRect(W * 0.04, y - lineH * 0.72, W * 0.92, lineH);
    }
    drawRuby(ctx, t(s.name), cols[0]!, y, { size: H * 0.05, color: ink, rubyColor: "#0a6bd6" });
    mark(ctx, cols[1]!, y - lineH * 0.22, true, H);
    mark(ctx, cols[2]!, y - lineH * 0.22, s.miyako, H);
  });
  // 柱の 線（普通・快速の 列）
  ctx.fillStyle = "#b36b2c";
  ctx.fillRect(cols[1]! - 1, head + lineH * 0.4, 2, lineH * STOPS.length);
  ctx.fillRect(cols[2]! - 1, head + lineH * 0.4, 2, lineH * STOPS.length);
  const ly = head + lineH * (STOPS.length + 1.0);
  drawRuby(ctx, `${t("kyoto.hyo.stop")}  ${t("kyoto.hyo.pass")}`, W * 0.05, ly, {
    size: H * 0.04,
    color: ink,
    rubyColor: "#0a6bd6",
  });
  // JR京都線の ちがい（青い わく）
  ctx.strokeStyle = "#3f7fd0";
  ctx.lineWidth = 3;
  roundRect(ctx, W * 0.04, ly + H * 0.025, W * 0.92, H * 0.085, 8);
  ctx.stroke();
  drawRuby(ctx, t("kyoto.hyo.note"), W * 0.07, ly + H * 0.088, {
    size: H * 0.04,
    color: ink,
    rubyColor: "#0a6bd6",
  });
}

/** ● か ─ を 描く。 */
function mark(ctx: CanvasRenderingContext2D, x: number, y: number, stop: boolean, H: number) {
  ctx.fillStyle = stop ? "#c2452f" : "#7d746b";
  if (stop) {
    ctx.beginPath();
    ctx.arc(x, y, H * 0.022, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "#fbfaf6";
    ctx.fillRect(x - H * 0.03, y - H * 0.03, H * 0.06, H * 0.06);
    ctx.fillStyle = "#7d746b";
    ctx.fillRect(x - H * 0.028, y - 2, H * 0.056, 4);
  }
}
