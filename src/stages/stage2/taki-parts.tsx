import { Suspense, useEffect, useMemo, useState } from "react";
import charactersJson from "@content/characters.json";
import { drawQuestAttract, useDrawnTexture } from "@/app/library/world/textures";
import { cabinetGeometry } from "@/app/library/world/parts";
import { BACK_Z, CABINET, SCREEN, SCREEN_Z } from "@/app/library/world/layout";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT } from "@/factory/kit";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { BASE_URL } from "@/lib/env";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { markOf, TAKI } from "@/lib/taki";
import { useTaki } from "@/lib/taki-store";
import { BOARD_H, BOARD_W } from "@/stages/stage2/Whiteboard";
import { onFx, questEvents } from "@/stages/events";
import { playActions, usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import type { Shot, V3 } from "@/three/layout";

/**
 * ウォーターフォールの 時間の 3D の 物（docs/design/24_レクチャーの時間.md §3）。
 * - 会議室の 古い ゲーム機（stage3 の s01-taki だけ。図書館の ゲーム機と 同じ 形）
 * - 会社の かべの 滝の 地図（配属の あとの 会社に ずっと 残る。印の 段は content/taki.json の stages）
 * - 地図を はる ヘンディさん（stage3 の s01-chizu だけ）
 */
export const TAKI_SECTION = "s01-taki";
export const CHIZU_SECTION = "s01-chizu";
const HALF = Math.PI / 2;

const waitingOn = (id: string) => (s: { waitingFor: string | null }) =>
  s.waitingFor === `click:${id}`;

// ── 会議室の 古い ゲーム機 ──

const GAME_AT: V3 = [2.4, 0, -3.44];
export const TAKI_MEETING_SHOTS: Record<string, Shot> = {
  "taki-game": { pos: [2.1, 1.55, -0.9], look: [2.4, 1.2, -3.1], fov: 50 },
};

export function OldGameMachine() {
  const waiting = usePlay(waitingOn("taki-game"));
  const [on, setOn] = useState(false);
  useEffect(() => onFx((id) => id === "taki-on" && setOn(true)), []);
  const body = useMemo(
    () => cabinetGeometry("#3b4668", "#b99a55", ["#a85656", "#6f9a72", "#6d8ea8"]),
    [],
  );
  useEffect(() => () => body.dispose(), [body]);
  const title = t("library.quest.title");
  const screen = useDrawnTexture(
    512,
    400,
    (ctx, w, h, imgs) => {
      if (on)
        drawQuestAttract(ctx, w, h, title, "~ WATERFALL QUEST ~", imgs[0] ?? null, null, true);
      else {
        // 電気が 入って いない 画面（うすい 光の すじだけ）
        ctx.fillStyle = "#10131c";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#232a3a";
        ctx.beginPath();
        ctx.moveTo(w * 0.1, 0);
        ctx.lineTo(w * 0.4, 0);
        ctx.lineTo(w * 0.15, h);
        ctx.lineTo(0, h);
        ctx.fill();
      }
    },
    {
      fontText: title,
      dotText: `${title}PRESS START~WATERFALLQUEST`,
      images: [`${BASE_URL}library/quest/waterfall.png`],
      deps: [title, on],
    },
  );
  return (
    <Interactable
      id="taki-game"
      approach={[GAME_AT[0], GAME_AT[2] + CABINET.d + 0.6]}
      marker={[GAME_AT[0], CABINET.h + 0.18, GAME_AT[2] + 0.5]}
      disabled={!waiting}
    >
      <group position={GAME_AT}>
        <mesh geometry={body} material={FLAT} />
        <mesh position={[0, SCREEN.y, SCREEN_Z - BACK_Z]} rotation={[SCREEN.tilt, 0, 0]}>
          <planeGeometry args={[SCREEN.w, SCREEN.h]} />
          <meshBasicMaterial map={screen} toneMapped={false} />
        </mesh>
      </group>
      <ContactShadow
        position={[GAME_AT[0], GAME_AT[2] + CABINET.d / 2]}
        size={[1.2, 1.2]}
        opacity={0.5}
      />
    </Interactable>
  );
}

/** まだ 何も 書いて いない ホワイトボード（ミーティングの 前なので、質問の カードを 出さない）。 */
export function BlankBoard() {
  return (
    <group position={[-0.8, 1.6, -3.47]}>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[BOARD_W + 0.12, BOARD_H + 0.12, 0.04]} />
        <meshStandardMaterial color="#c9ced6" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh>
        <planeGeometry args={[BOARD_W, BOARD_H]} />
        <meshStandardMaterial color="#fbfdff" roughness={0.6} />
      </mesh>
    </group>
  );
}

// ── 会社の かべの 滝の 地図 ──

/** 右の かべの、プリンターと エレベーターの 間（何も かかって いない 所）。 */
const MAP_AT: V3 = [6.86, 1.62, 3.25];
const MAP_W = 1.9;
const MAP_H = 1.36;
const HENDY_AT: V3 = [6.1, 0, 1.85];
export const TAKI_OFFICE_SHOTS: Record<string, Shot> = {
  "taki-map": {
    pos: [3.5, 1.55, 3.05],
    look: [6.86, 1.12, 2.95],
    fov: 50,
    fit: { width: 2.5, drop: 0.2 },
  },
};
/** 地図の 前（会社に もどった とき 立つ 所）。 */
export const TAKI_ANCHORS = {
  "taki-map-front": { pos: [5.3, 0, 4.25] as V3, yaw: HALF },
};

function drawMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mark: { at: number; from: number | null },
  team: readonly string[],
) {
  ctx.fillStyle = "#f7edd6";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#8a6a43";
  ctx.lineWidth = h * 0.018;
  ctx.strokeRect(h * 0.012, h * 0.012, w - h * 0.024, h - h * 0.024);
  drawRuby(ctx, t("taki.mapTitle"), w * 0.04, h * 0.135, { size: h * 0.075, color: "#3b2c23" });
  const n = TAKI.steps.length;
  const top = h * 0.19;
  const rowH = (h * (team.length > 0 ? 0.68 : 0.76)) / n;
  const stairW = w * 0.5;
  TAKI.steps.forEach((s, i) => {
    const x = w * 0.04 + i * w * 0.045;
    const y = top + i * rowH;
    const here = i === mark.at;
    // 段から 落ちる 水
    ctx.fillStyle = "#4fa6d8";
    if (i < n - 1) ctx.fillRect(x + w * 0.006, y + rowH * 0.7, w * 0.028, rowH * 0.45);
    ctx.fillStyle = "#bfe3f5";
    if (i < n - 1) ctx.fillRect(x + w * 0.014, y + rowH * 0.7, w * 0.006, rowH * 0.45);
    ctx.fillStyle = here ? "#1f6e94" : "#ffffff";
    ctx.strokeStyle = "#1f6e94";
    ctx.lineWidth = h * 0.008;
    ctx.beginPath();
    ctx.roundRect(x, y, stairW, rowH * 0.8, h * 0.02);
    ctx.fill();
    ctx.stroke();
    drawRuby(ctx, `${i + 1}  ${s.name}`, x + w * 0.02, y + rowH * 0.64, {
      size: h * 0.066,
      color: here ? "#ffffff" : "#3b2c23",
    });
    const flagX = x + stairW + w * 0.015;
    if (here) {
      ctx.fillStyle = "#2f7d5b";
      ctx.beginPath();
      ctx.moveTo(flagX, y + rowH * 0.4);
      ctx.lineTo(flagX + w * 0.03, y + rowH * 0.06);
      ctx.lineTo(flagX + w * 0.17, y + rowH * 0.06);
      ctx.lineTo(flagX + w * 0.17, y + rowH * 0.74);
      ctx.lineTo(flagX + w * 0.03, y + rowH * 0.74);
      ctx.fill();
      drawRuby(ctx, "Aoba", flagX + w * 0.1, y + rowH * 0.56, {
        size: h * 0.062,
        color: "#ffffff",
        align: "center",
      });
    }
    if (i === mark.from) {
      // もどる 前の 印（点線）と 上へ もどる 矢印
      ctx.setLineDash([h * 0.02, h * 0.014]);
      ctx.strokeStyle = "#2f7d5b";
      ctx.strokeRect(flagX + w * 0.03, y + rowH * 0.1, w * 0.14, rowH * 0.6);
      ctx.setLineDash([]);
      const ax = w * 0.95;
      const toY = top + mark.at * rowH + rowH * 0.4;
      ctx.lineWidth = h * 0.016;
      ctx.beginPath();
      ctx.moveTo(flagX + w * 0.17, y + rowH * 0.4);
      ctx.lineTo(ax, y + rowH * 0.4);
      ctx.lineTo(ax, toY + rowH * 0.2);
      ctx.stroke();
      ctx.fillStyle = "#2f7d5b";
      ctx.beginPath();
      ctx.moveTo(ax - w * 0.018, toY + rowH * 0.25);
      ctx.lineTo(ax + w * 0.018, toY + rowH * 0.25);
      ctx.lineTo(ax, toY - rowH * 0.1);
      ctx.fill();
    }
  });
  if (team.length > 0) {
    const names = team.join(" / ");
    const size = Math.min(h * 0.055, (w * 0.9) / Math.max(1, [...names].length));
    ctx.textAlign = "left";
    drawRuby(ctx, names, w * 0.04, h * 0.955, { size, color: "#5a4636", ruby: false });
  }
}

export function TakiWallMap() {
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  const team = useTaki((s) => s.team);
  const waiting = usePlay(waitingOn("taki-map"));
  const busy = usePlay((s) =>
    Boolean(
      s.line || s.panel || s.choice || s.verdict || s.tip || s.wordCard || s.why || s.takiMap,
    ),
  );
  // 台本が 待って いない ときに 押したら、台本を 動かさずに 地図を 開く
  useEffect(
    () =>
      questEvents.on((name) => {
        if (name === "click:taki-map" && !waiting) playActions.openTakiMap();
      }),
    [waiting],
  );
  const mark = markOf(stageId, sectionId);
  if (!mark) return null;
  return (
    <Interactable
      id="taki-map"
      approach={[5.6, 3.25]}
      marker={[MAP_AT[0] - 0.12, MAP_AT[1] + MAP_H / 2 + 0.14, MAP_AT[2]]}
      tone={waiting ? "act" : "word"}
      disabled={busy}
    >
      <CanvasPanel
        width={MAP_W}
        height={MAP_H}
        ppm={520}
        position={MAP_AT}
        rotation={[0, -HALF, 0]}
        fontText={t("taki.mapTitle") + TAKI.steps.map((s) => s.name).join("") + team.join("")}
        deps={[mark.at, mark.from, team]}
        draw={(ctx, w, h) => drawMap(ctx, w, h, mark, team)}
      />
    </Interactable>
  );
}

// ── 地図を はる ヘンディさん ──

const HENDY = {
  ...DEFAULT_AVATAR,
  ...(charactersJson.characters as unknown as { id: string; look: AvatarConfig }[]).find(
    (c) => c.id === "hendy",
  )!.look,
  bag: false,
};

/** ヘンディさんが 地図の 前に いるか（次の 場面では 自分の 席に いる）。 */
export const useHendyAtMap = (): boolean =>
  usePlay((s) => s.stageId === "stage3" && s.sectionId === CHIZU_SECTION);

export function HendyAtMap({
  at = HENDY_AT,
  yaw = -HALF + 0.5,
}: {
  at?: V3;
  yaw?: number;
} = {}) {
  const talking = usePlay((s) => s.line?.who === "hendy");
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.5} />
      <Suspense fallback={null}>
        <Chibi config={HENDY} motion={talking ? "talking" : "idle"} expression="happy" />
      </Suspense>
    </group>
  );
}
