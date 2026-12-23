import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { onFx } from "@/stages/events";
import {
  binGeometry,
  GOMIBAKO,
  GOMIBAKO_IN,
  HACHI,
  HACHI_IN,
  MADO_H,
  MADO_W,
  poleGeometry,
  SAO,
  SAO_IN,
  VE_BLOCKS,
  VE_D,
  VE_W,
  VE_WALK,
  verandaGeometry,
} from "@/stages/life/veranda-parts";
import { usePlay } from "@/stages/play-store";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";

/**
 * 自分の 部屋の ベランダ（台風の 前。docs/design/25_生活のステージ2.md §4）。空は 灰色の 雲。
 * 飛びやすい 物（植木鉢・ごみ箱・物干しざお）を 1つずつ 部屋に 入れる。入れた 物は 窓の 中に 見える。
 *
 * 台本との 約束:
 *   地点: mado／アップ: sora（空）／押せる 物: hachi・gomibako・sao・mado
 *   演出（fx）: hachi-in・gomibako-in・sao-in
 */
const useWait = (id: string) => usePlay((s) => s.waitingFor === `click:${id}`);

export function VerandaScene() {
  useSceneLayout({
    anchors: { mado: { pos: [0.3, 0, 0.75], yaw: 0 } },
    walk: VE_WALK,
    blocks: VE_BLOCKS,
    shots: { sora: { pos: [0, 1.5, 0.35], look: [0, 1.9, 6], fov: 62 } },
    camera: { mode: "follow", distance: 3.6, height: 2.3, yaw: 0 },
    showPlayer: true,
  });
  const [inside, setInside] = useState<readonly string[]>([]);
  useEffect(
    () =>
      onFx((id) => {
        if (id.endsWith("-in")) setInside((s) => [...s, id.slice(0, -3)]);
      }),
    [],
  );
  const geo = useMemo(
    () => ({
      room: verandaGeometry(),
      bin: binGeometry(),
      pole: poleGeometry(true),
      poleIn: poleGeometry(false),
    }),
    [],
  );
  const glass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#cfe3ee",
        transparent: true,
        opacity: 0.32,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
      glass.dispose();
    },
    [geo, glass],
  );
  const has = (id: string) => inside.includes(id);
  const hachi = useWait("hachi");
  const gomibako = useWait("gomibako");
  const sao = useWait("sao");
  const mado = useWait("mado");
  const hit = <meshBasicMaterial transparent opacity={0} depthWrite={false} />;

  return (
    <>
      <hemisphereLight args={["#eef3f8", "#b3b0a8", 1.7]} />
      <directionalLight position={[2, 7, 6]} intensity={0.75} color="#e8eef5" />
      <ambientLight intensity={0.4} />
      <pointLight position={[0, 2.1, -0.8]} intensity={2.4} distance={3.4} color="#ffe2b8" />
      <color attach="background" args={["#a9b5c1"]} />
      <mesh geometry={geo.room} material={FLAT} />
      <WalkSurface size={[VE_W, VE_D]} center={[0, VE_D / 2]} />
      {/* 窓の ガラス（右 半分。左は 開いて いる） */}
      <mesh position={[MADO_W / 4, MADO_H / 2, -0.02]} material={glass} raycast={() => null}>
        <boxGeometry args={[MADO_W / 2 - 0.05, MADO_H - 0.08, 0.02]} />
      </mesh>
      {/* 台風の 前の 空 */}
      <CanvasPanel
        width={26}
        height={18}
        ppm={32}
        position={[0, 5.4, 11]}
        rotation={[0, Math.PI, 0]}
        emissive
        draw={drawStormSky}
      />
      <Interactable
        id="hachi"
        approach={[HACHI[0] + 0.55, 0.85]}
        marker={[HACHI[0], 1.05, HACHI[2]]}
        disabled={!hachi}
      >
        {!has("hachi") && <Prop url="home/plant" position={HACHI} scale={0.52} />}
        <mesh position={[HACHI[0], 0.4, HACHI[2]]}>
          <boxGeometry args={[0.6, 0.85, 0.6]} />
          {hit}
        </mesh>
      </Interactable>
      <Interactable
        id="gomibako"
        approach={[GOMIBAKO[0] - 0.55, 0.85]}
        marker={[GOMIBAKO[0], 0.85, GOMIBAKO[2]]}
        disabled={!gomibako}
      >
        {!has("gomibako") && <mesh geometry={geo.bin} material={FLAT} position={GOMIBAKO} />}
        <mesh position={[GOMIBAKO[0], 0.3, GOMIBAKO[2]]}>
          <boxGeometry args={[0.55, 0.65, 0.55]} />
          {hit}
        </mesh>
      </Interactable>
      <Interactable
        id="sao"
        approach={[0, 0.7]}
        marker={[0.1, SAO[1] + 0.22, SAO[2]]}
        disabled={!sao}
      >
        {!has("sao") && <mesh geometry={geo.pole} material={FLAT} position={SAO} />}
        <mesh position={SAO}>
          <boxGeometry args={[3.4, 0.3, 0.3]} />
          {hit}
        </mesh>
      </Interactable>
      {!has("sao") && (
        <WordSpot
          word="monohoshizao"
          position={[SAO[0], SAO[1], SAO[2] + 0.1]}
          size={[1.6, 0.16]}
          marker={[-1.1, SAO[1] + 0.2, SAO[2]]}
        />
      )}
      <Interactable id="mado" approach={[-0.5, 0.4]} marker={[-0.5, 1.6, 0.1]} disabled={!mado}>
        <mesh position={[0, MADO_H / 2, 0.05]}>
          <boxGeometry args={[MADO_W, MADO_H, 0.1]} />
          {hit}
        </mesh>
      </Interactable>
      {/* 部屋に 入れた 物 */}
      {has("hachi") && <Prop url="home/plant" position={HACHI_IN} scale={0.45} />}
      {has("gomibako") && (
        <mesh geometry={geo.bin} material={FLAT} position={GOMIBAKO_IN} raycast={() => null} />
      )}
      {has("sao") && (
        <mesh
          geometry={geo.poleIn}
          material={FLAT}
          position={SAO_IN}
          rotation={[0, 0, 1.38]}
          raycast={() => null}
        />
      )}
      <WhySpot why="taifu-beranda" position={[-1.75, 1.35, 0.1]} size={[0.7, 0.5, 0.2]} />
      <Ready />
    </>
  );
}

/** 灰色の 雲と、町の かげ。 */
function drawStormSky(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#6f7d8d");
  g.addColorStop(0.7, "#b9c4ce");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 34; i += 1) {
    const x = ((i * 137) % 100) / 100;
    const y = ((i * 61) % 58) / 100;
    ctx.fillStyle = ["rgba(86,98,112,0.5)", "rgba(150,161,173,0.55)", "rgba(110,122,136,0.5)"][
      i % 3
    ]!;
    ctx.beginPath();
    ctx.ellipse(x * w, (0.04 + y) * h, w * 0.11, h * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 26; i += 1) {
    const bh = h * (0.09 + ((i * 5) % 7) * 0.024);
    ctx.fillStyle = ["#8b97a5", "#97a2ae", "#7f8b99"][i % 3]!;
    ctx.fillRect(i * w * 0.04, h - bh - h * 0.12, w * 0.034, bh + h * 0.12);
  }
}
