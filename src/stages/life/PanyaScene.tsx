import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT } from "@/factory/kit";
import { ShopStreet } from "@/factory/shop-street";
import { drawRuby } from "@/factory/text-canvas";
import { useListenTalk } from "@/lib/listening/stage-store";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import {
  DOOR_X,
  FRONT_Z,
  PANYA_BLOCKS,
  PANYA_WALK,
  panyaGeometry,
  panyaGlass,
  ROOM_D,
  ROOM_W,
  TENSHU_LOOK,
  TENSHU_POS,
  WALL_H,
  YOYAKU_AT,
} from "@/stages/life/panya-parts";
import {
  ShopFloor,
  ShopLight,
  Steam,
  StreetShopLights,
  type SteamAt,
} from "@/stages/life/ShopLight";
import { PANYA_LIGHT } from "@/stages/life/shop-light-plans";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";

/**
 * よく 行く パン屋（朝。受託の 要件定義の はじめ）。docs/design/16_社長の話.md §12。形は panya-parts.ts。
 *
 * 台本との 約束:
 *   地点: door（外の 歩道）
 *   アップ: tenshu（カウンターの むこうの 店長）
 *   押せる 物: tenshu
 */
const INK = "#3b2c23";
/** 焼きたての 湯気（カウンターの かごと、左の 低い たな。店長の 顔の 前には 置かない）。 */
const STEAM: SteamAt[] = [
  [-1.72, 1.0, -0.69, 0.5],
  [1.83, 0.98, -0.69, 0.42],
  [-2.8, 0.98, 0.5, 0.45],
  [-2.8, 0.98, 1.5, 0.45],
];

export function PanyaScene() {
  useSceneLayout({
    anchors: { door: { pos: [DOOR_X + 0.3, 0, 4.3], yaw: Math.PI } },
    walk: PANYA_WALK,
    blocks: PANYA_BLOCKS,
    shots: { tenshu: { pos: [0.85, 1.45, 1.0], look: [0.51, 0.98, -1.4], fov: 50 } },
    camera: { mode: "follow", distance: 1.9, height: 1.9 },
    bounds: { minX: -3.05, maxX: 3.05, minZ: -2.3, maxZ: 6, maxY: WALL_H - 0.3 },
    showPlayer: true,
  });
  const said = usePlay((s) => s.line?.who === "panya");
  const heard = useListenTalk("panya");
  const waiting = usePlay((s) => s.waitingFor);
  const low = useSettings((s) => s.quality) === "low";
  const geo = useMemo(() => ({ room: panyaGeometry(low), glass: panyaGlass() }), [low]);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.16,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      geo.room.dispose();
      geo.glass.dispose();
      glassMat.dispose();
    },
    [geo, glassMat],
  );

  return (
    <>
      <StreetShopLights lamp={[0.4, 2.1, 0.1]} power={6.5} color="#ffcf90" />
      <color attach="background" args={["#bfe6fb"]} />
      <ShopStreet
        w={ROOM_W}
        h={WALL_H}
        front={FRONT_Z}
        back={-ROOM_D / 2}
        accent="#d9793a"
        wall="#f7e6cb"
        seed={4}
      />
      <mesh geometry={geo.room} material={FLAT} />
      <mesh geometry={geo.glass} material={glassMat} raycast={() => null} />
      <ShopFloor kind="bakery" size={[ROOM_W, ROOM_D]} />
      <ShopLight plan={PANYA_LIGHT} />
      <Steam at={STEAM} />
      <WalkSurface size={[ROOM_W + 2, ROOM_D + 5]} center={[0, 1.5]} />

      {/* 店の 名前（外の 看板・おくの かべ） */}
      {(
        [
          [4.2, 0.6, [0, 2.6, FRONT_Z + 0.27]],
          [2.2, 0.42, [0, 2.45, -2.73]],
        ] as const
      ).map(([w, h, pos]) => (
        <CanvasPanel
          key={w}
          width={w}
          height={h}
          ppm={220}
          position={[...pos]}
          fontText={t("panya.sign")}
          draw={(ctx, cw, ch) => {
            ctx.fillStyle = "#a84f16";
            ctx.fillRect(0, 0, cw, ch);
            drawRuby(ctx, t("panya.sign"), cw / 2, ch * 0.8, {
              size: ch * 0.5,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      ))}
      {/* 予約の 紙（電話で 聞いて、手で 書いて いる） */}
      <CanvasPanel
        width={0.23}
        height={0.3}
        ppm={900}
        position={YOYAKU_AT}
        rotation={[-Math.PI / 2, 0, 0]}
        fontText={t("panya.yoyaku")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("panya.yoyaku"), w / 2, h * 0.18, {
            size: h * 0.11,
            color: INK,
            align: "center",
          });
          ctx.strokeStyle = "#8a7868";
          ctx.lineWidth = h * 0.012;
          for (let i = 0; i < 6; i += 1) {
            const y = h * (0.32 + i * 0.11);
            ctx.beginPath();
            ctx.moveTo(w * 0.1, y);
            for (let k = 1; k <= 8; k += 1)
              ctx.lineTo(w * (0.1 + k * (0.05 + (i % 3) * 0.022)), y + ((k + i) % 2) * h * 0.02);
            ctx.stroke();
          }
        }}
      />

      <Interactable
        id="tenshu"
        approach={[TENSHU_POS[0] + 0.2, 0.2]}
        marker={[TENSHU_POS[0], 1.98, TENSHU_POS[2]]}
        disabled={waiting !== "click:tenshu"}
      >
        <group position={TENSHU_POS}>
          <Suspense fallback={null}>
            <Chibi
              config={TENSHU_LOOK}
              motion={said || heard ? "talking" : "idle"}
              expression={heard ? "normal" : "happy"}
            />
          </Suspense>
          <mesh position={[0, 0.9, 0.4]}>
            <boxGeometry args={[1.2, 1.8, 1.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <Ready />
    </>
  );
}
