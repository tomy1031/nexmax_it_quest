import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawInkan } from "@/factory/inkan";
import { PartsArt } from "@/factory/art-parts";
import { FLAT } from "@/factory/kit";
import { ShopStreet } from "@/factory/shop-street";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { fallbackInkan } from "@/lib/inkan";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  COUNTER_Y,
  COUNTER_Z,
  dekitaGeometry,
  DOOR_X,
  FRONT_Z,
  HANKOYA_BLOCKS,
  HANKOYA_WALK,
  hankoyaGeometry,
  hankoyaGlass,
  MIHON,
  ROOM_D,
  ROOM_W,
  TENSHU_LOOK,
  TENSHU_POS,
  WALL_H,
} from "@/stages/life/hankoya-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";

/**
 * はんこの 店。docs/design/27_買い物と印鑑.md。形は hankoya-parts.ts。
 *
 * 台本との 約束:
 *   地点: door（外の 歩道）・counter（カウンターの 前）
 *   アップ: mihon（左の かべの 板）・tenshu（店の 人）・counter（できた 印鑑）
 *   押せる 物: mihon・tenshu
 *   演出（fx）: dekita（できた 印鑑と、押した 紙を カウンターに 出す）
 *   受け取り（s04・s05）は 火曜日の 夜 7時なので、外が 暗い。
 */
const INK = "#3b2c23";
const NIGHT = new Set(["s04-uketori", "s05-osu"]);

export function HankoyaScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [DOOR_X, 0, 4.3], yaw: Math.PI },
      counter: { pos: [0.75, 0, 0.75], yaw: Math.PI },
    },
    walk: HANKOYA_WALK,
    blocks: HANKOYA_BLOCKS,
    shots: {
      mihon: {
        pos: [-0.55, 1.5, MIHON[2]],
        look: [MIHON[0], 1.32, MIHON[2]],
        fov: 50,
        fit: { width: 2.1, drop: 0.28 },
      },
      tenshu: { pos: [0.4, 1.4, 1.0], look: [0.16, 0.92, -1.3], fov: 50 },
      counter: { pos: [0.05, 1.62, 0.72], look: [0.02, 0.78, -0.5], fov: 48 },
    },
    camera: { mode: "follow", distance: 1.9, height: 1.9 },
    bounds: { minX: -3.05, maxX: 3.05, minZ: -2.4, maxZ: 6, maxY: WALL_H - 0.3 },
    showPlayer: true,
  });
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const night = NIGHT.has(usePlay((s) => s.sectionId));
  const order = useGame((s) => s.inkanOrder);
  const profile = useGame((s) => s.profile);
  const spec = order ?? fallbackInkan([profile.nickname, profile.name], t("inkan.sample"));
  const [dekita, setDekita] = useState(false);
  useEffect(() => onFx((id) => id === "dekita" && setDekita(true)), []);
  const geo = useMemo(
    () => ({ room: hankoyaGeometry(), glass: hankoyaGlass(), box: dekitaGeometry() }),
    [],
  );
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.09,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      geo.room.dispose();
      geo.glass.dispose();
      geo.box.dispose();
      glassMat.dispose();
    },
    [geo, glassMat],
  );

  return (
    <>
      <hemisphereLight args={["#ffffff", "#e6d2b8", night ? 1.35 : 1.7]} />
      <directionalLight position={[3, 7, 6]} intensity={night ? 0.35 : 0.9} color="#fff4e2" />
      <ambientLight intensity={0.42} color="#fff6ea" />
      <pointLight position={[0, 2.5, 0.4]} intensity={4.2} distance={9} color="#ffe9c9" />
      <color attach="background" args={[night ? "#1c2742" : "#bfe6fb"]} />
      <ShopStreet
        w={ROOM_W}
        h={WALL_H}
        front={FRONT_Z}
        back={-ROOM_D / 2}
        accent="#a02c2c"
        wall="#f3e2c6"
        night={night}
        seed={2}
      />
      <mesh geometry={geo.room} material={FLAT} />
      <PartsArt geo={geo.room} />
      <mesh geometry={geo.glass} material={glassMat} raycast={() => null} />
      <ContactShadow position={[0, COUNTER_Z]} size={[4.4, 1]} opacity={0.3} />
      <WalkSurface size={[ROOM_W + 2, ROOM_D + 5]} center={[0, 1.5]} />

      {/* 店の 名前（外の 看板・おくの かべ） */}
      {(
        [
          [4.2, 0.6, [0, 2.6, FRONT_Z + 0.27]],
          [2.6, 0.42, [0, 2.45, -2.73]],
        ] as const
      ).map(([w, h, pos]) => (
        <CanvasPanel
          key={w}
          width={w}
          height={h}
          ppm={220}
          position={[...pos]}
          fontText={t("hankoya.sign")}
          draw={(ctx, cw, ch) => {
            ctx.fillStyle = "#a02c2c";
            ctx.fillRect(0, 0, cw, ch);
            drawRuby(ctx, t("hankoya.sign"), cw / 2, ch * 0.8, {
              size: ch * 0.5,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      ))}
      <WordSpot
        word="inkan"
        position={[0, 2.45, -2.7]}
        size={[2.5, 0.4]}
        marker={[1.45, 2.45, -2.68]}
      />

      {/* 左の 板: 売って いる 名字と、作る 名前 */}
      <Interactable
        id="mihon"
        approach={[-1.9, MIHON[2]]}
        marker={[MIHON[0] + 0.2, 2.45, MIHON[2]]}
        disabled={waiting !== "click:mihon"}
      >
        <CanvasPanel
          width={2.1}
          height={1.3}
          ppm={400}
          position={MIHON}
          rotation={[0, Math.PI / 2, 0]}
          deps={[spec.text, spec.tate]}
          fontText={`${t("hankoya.b1")}${t("hankoya.b1what")}${t("hankoya.b2")}${t("hankoya.b2what")}${t("hankoya.b1name")}${t("hankoya.equal")}${t("inkan.sample")}`}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fffdf6";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#a02c2c";
            ctx.lineWidth = h * 0.02;
            ctx.strokeRect(0, 0, w, h);
            const half = (x: number, a: string, b: string, name: string) => {
              drawRuby(ctx, a, w * x, h * 0.16, { size: h * 0.075, color: INK, align: "center" });
              drawInkan(ctx, { text: name, tate: true }, w * x, h * 0.4, h * 0.18);
              drawRuby(ctx, b, w * x, h * 0.72, { size: h * 0.065, color: INK, align: "center" });
            };
            half(0.26, t("hankoya.b1"), t("hankoya.b1what"), t("hankoya.b1name"));
            half(0.74, t("hankoya.b2"), t("hankoya.b2what"), t("inkan.sample"));
            ctx.fillStyle = "#e6d8c4";
            ctx.fillRect(w * 0.5 - 2, h * 0.08, 4, h * 0.66);
            ctx.fillStyle = "#a02c2c";
            ctx.fillRect(0, h * 0.79, w, h * 0.21);
            drawRuby(ctx, t("hankoya.equal"), w / 2, h * 0.95, {
              size: h * 0.095,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      </Interactable>

      <Interactable
        id="tenshu"
        approach={[TENSHU_POS[0] + 0.2, 0.35]}
        marker={[TENSHU_POS[0], 1.95, TENSHU_POS[2]]}
        disabled={waiting !== "click:tenshu"}
      >
        <group position={TENSHU_POS}>
          <Suspense fallback={null}>
            <Chibi
              config={TENSHU_LOOK}
              motion={line?.who === "waiter" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.9, 0.4]}>
            <boxGeometry args={[1.2, 1.8, 1.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <WordSpot
        word="shuniku"
        position={[0.52, COUNTER_Y + 0.05, -0.4]}
        size={[0.22, 0.14]}
        marker={[0.52, COUNTER_Y + 0.2, -0.4]}
      />

      {/* できた 印鑑と、押した 紙 */}
      {dekita && (
        <group position={[0, COUNTER_Y + 0.004, -0.42]}>
          <mesh geometry={geo.box} material={FLAT} position={[-0.32, 0, 0]} />
          <CanvasPanel
            width={0.4}
            height={0.32}
            ppm={900}
            position={[0.1, 0.12, -0.02]}
            rotation={[-0.75, 0, 0]}
            deps={[spec.text, spec.tate]}
            fontText={t("hankoya.box") + spec.text}
            draw={(ctx, w, h) => {
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, w, h);
              drawRuby(ctx, t("hankoya.box"), w / 2, h * 0.2, {
                size: h * 0.12,
                color: INK,
                align: "center",
              });
              drawInkan(ctx, spec, w / 2, h * 0.61, h * 0.33);
            }}
          />
        </group>
      )}
      <Ready />
    </>
  );
}
