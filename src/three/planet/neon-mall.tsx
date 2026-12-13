import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { At, Merged, SignQuads } from "@/three/planet/merge";
import { quadAt } from "@/three/planet/quads";
import { frameMatrix, LANDMARK } from "@/three/planet/planet-layout";
import { Bl, Bx, Cy } from "@/three/planet/prims";
import type { PlanetLook } from "@/three/planet/osaka";

/**
 * 京都の ネオンモール（docs/design/14_地球儀の配置.md §4。-22,152、正面は 北向き、箱で 作る）。
 * プノンペンの 大きな モールを 思わせる 横長の 建物。実在の ロゴ・店名・書体は 使わない。
 * 地球儀では 夜（night＝全部の ステージを クリア）でも ネオンは 灯さない（So さん 2026-12-13。灯る ネオンは 帰りの 通勤の 夜の 駅の 広告 src/factory/neon-mall.tsx）。
 * 夜は 壁が 暗く なるだけ。低画質は 点滅・色の 行き来・ふちの 線・点光源・ヤシ・車を 省き、ガラスは 不透明。
 */

const W = 0.62;
const H = 0.15;
const D = 0.26;
const SINK = 0.03;
const TOP = H - SINK; // 0.12
const FRONT = D / 2; // 0.13

/** 前と 横の 帯（上の ふちに 沿う コの字）を 1つの 形に する。 */
function bandGeometry(y: number, h: number, t = 0.004, rim = 0): THREE.BufferGeometry {
  const front = new THREE.BoxGeometry(W + t * 2, h, t);
  front.translate(0, y, FRONT + t / 2);
  const left = new THREE.BoxGeometry(t, h, D);
  left.translate(-W / 2 - t / 2, y, 0);
  const right = new THREE.BoxGeometry(t, h, D);
  right.translate(W / 2 + t / 2, y, 0);
  const parts = [front, left, right];
  if (rim > 0) {
    // 屋上の ふちにも 細く 回す（地球儀の カメラは 上から 見る ことが 多いので、上からも 帯が 見えるように）
    const top = new THREE.BoxGeometry(W, 0.003, rim);
    top.translate(0, TOP + 0.0015, FRONT - rim / 2);
    const tl = new THREE.BoxGeometry(rim, 0.003, D - rim);
    tl.translate(-W / 2 + rim / 2, TOP + 0.0015, -rim / 2);
    const tr = new THREE.BoxGeometry(rim, 0.003, D - rim);
    tr.translate(W / 2 - rim / 2, TOP + 0.0015, -rim / 2);
    parts.push(top, tl, tr);
  }
  const g = mergeGeometries(parts, false)!;
  parts.forEach((x) => x.dispose());
  return g;
}

/** ガラス（中央の 入口と 左はしの 丸い 塔）を 1つの 形に する（頂点の 色で 2色）。 */
function glassGeometry(): THREE.BufferGeometry {
  const entrance = new THREE.BoxGeometry(0.16, 0.17, 0.05).toNonIndexed();
  entrance.translate(0, 0.17 / 2 - SINK, FRONT + 0.025);
  const tower = new THREE.CylinderGeometry(0.05, 0.05, 0.2, 16).toNonIndexed();
  tower.translate(-W / 2 + 0.02, 0.1 - SINK, FRONT - 0.06);
  const paint = (g: THREE.BufferGeometry, col: string) => {
    const c = new THREE.Color(col);
    const n = g.getAttribute("position").count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) arr.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute("uv");
  };
  paint(entrance, "#9fd8f0");
  paint(tower, "#bfe6f5");
  const g = mergeGeometries([entrance, tower], false)!;
  entrance.dispose();
  tower.dispose();
  return g;
}

const CYAN = new THREE.Color("#37e0ff");
const VIOLET = new THREE.Color("#a05cff");

export function NeonMall({ night, low, still }: PlanetLook) {
  const M = LANDMARK.K7_neonMall;
  const magenta = useMemo(() => bandGeometry(TOP - 0.015, 0.03, 0.004, 0.018), []);
  const purple = useMemo(() => bandGeometry(TOP - 0.03 - 0.006, 0.012), []);
  const edge = useMemo(() => bandGeometry(TOP + 0.003, 0.006, 0.007), []);
  const glass = useMemo(() => glassGeometry(), []);
  useLayoutEffect(
    () => () => [magenta, purple, edge, glass].forEach((g) => g.dispose()),
    [magenta, purple, edge, glass],
  );
  // 地球儀の モールは ネオンを 灯さない（So さん 2026-12-13）。灯す ときは ここを night に もどす。
  const lit = false;
  const magentaMat = useRef<THREE.MeshStandardMaterial>(null);
  const edgeMat = useRef<THREE.MeshBasicMaterial>(null);
  // 点滅と 色の 行き来（低画質・動きを へらす 設定では 止める）
  const animate = lit && !low && !still;
  useFrame((state) => {
    if (!animate) return;
    const t = state.clock.elapsedTime;
    if (magentaMat.current) {
      magentaMat.current.emissiveIntensity = 1.5 + Math.sin((t / 4) * Math.PI * 2) * 0.3;
    }
    if (edgeMat.current) {
      const k = 0.5 + Math.sin((t / 8) * Math.PI * 2) * 0.5;
      edgeMat.current.color.copy(CYAN).lerp(VIOLET, k).multiplyScalar(1.4);
    }
  });
  const sign = useMemo(
    () => [
      {
        m: quadAt(frameMatrix(M.lat, M.lon), 0, TOP + 0.05, -0.01, 0.34, 0.085, {
          tilt: Math.PI / 6,
        }),
      },
    ],
    [M],
  );

  return (
    <group>
      <At {...M}>
        <Merged deps={[night, low]}>
          {/* 本体（クリーム。夜は 暗い 紫の 灰色） */}
          <Bx p={[0, H / 2 - SINK, 0]} s={[W, H, D]} c={night ? "#8a84a0" : "#f7f1e6"} />
          {/* 入口の 白い ひさし */}
          <Bx p={[0, 0.06, FRONT + 0.06]} s={[0.22, 0.01, 0.07]} c="#ffffff" />
          {/* 屋上の 看板の 足 */}
          <Bx p={[-0.12, TOP + 0.015, -0.02]} s={[0.008, 0.03, 0.008]} c="#d8d2e0" />
          <Bx p={[0.12, TOP + 0.015, -0.02]} s={[0.008, 0.03, 0.008]} c="#d8d2e0" />
          {/* 看板の 裏の 板（白い 字が 読めるように 濃い 色） */}
          <group position={[0, TOP + 0.05, -0.01]} rotation={[-Math.PI / 6, 0, 0]}>
            <Bx p={[0, 0, -0.005]} s={[0.36, 0.095, 0.006]} c={night ? "#3a2050" : "#c4007a"} />
          </group>
          {!low && (
            <>
              {/* 車 3つ（駐車場は 地表の 絵） */}
              {[
                [0.16, "#ff8c78"],
                [0.22, "#6db6f5"],
                [-0.18, "#fff4df"],
              ].map(([x, col]) => (
                <group key={String(x)} position={[x as number, 0, FRONT + 0.12]}>
                  <Bx p={[0, 0.01, 0]} s={[0.035, 0.016, 0.022]} c={col as string} />
                  <Bx p={[0, 0.022, 0]} s={[0.02, 0.01, 0.018]} c="#dff1fa" />
                </group>
              ))}
              {/* 入口の 左右の ヤシの 木（高さ 0.12） */}
              {[-0.13, 0.13].map((x) => (
                <group key={x} position={[x, 0, FRONT + 0.05]}>
                  <Cy p={[0, 0.05, 0]} rt={0.005} rb={0.008} h={0.1} c="#a07a52" seg={5} />
                  {[0, 1, 2, 3, 4].map((i) => {
                    const a = (i / 5) * Math.PI * 2;
                    return (
                      <Bl
                        key={i}
                        p={[Math.cos(a) * 0.022, 0.105, Math.sin(a) * 0.022]}
                        d={0.04}
                        s={[1, 0.3, 0.55]}
                        c="#58b868"
                      />
                    );
                  })}
                </group>
              ))}
            </>
          )}
        </Merged>

        {/* 屋上の ふちの 帯（マゼンタ。地球儀では 光らせない） */}
        <mesh geometry={magenta} raycast={() => {}}>
          <meshStandardMaterial
            ref={magentaMat}
            key={night ? "n" : "d"}
            color="#c4007a"
            emissive={lit ? "#ff2fa0" : "#000000"}
            emissiveIntensity={lit ? 1.5 : 0}
            roughness={0.6}
          />
        </mesh>
        {/* 細い 紫の 帯 */}
        <mesh geometry={purple} raycast={() => {}}>
          <meshStandardMaterial
            key={night ? "n" : "d"}
            color="#7a3fc0"
            emissive={lit ? "#a05cff" : "#000000"}
            emissiveIntensity={lit ? 1.2 : 0}
            roughness={0.6}
          />
        </mesh>
        {/* 屋上の ふちの 線（夜・高画質だけ。8秒で 水色と 紫を 行き来） */}
        {lit && !low && (
          <mesh geometry={edge} raycast={() => {}}>
            <meshBasicMaterial
              ref={edgeMat}
              color={CYAN.clone().multiplyScalar(1.4)}
              toneMapped={false}
            />
          </mesh>
        )}
        {/* ガラスの 入口と 塔（夜は あたたかい 色で 光る。低画質は 不透明） */}
        <mesh geometry={glass} raycast={() => {}}>
          <meshStandardMaterial
            key={`${night}-${low}`}
            vertexColors
            roughness={0.25}
            transparent={!low}
            opacity={low ? 1 : 0.78}
            depthWrite={low}
            emissive={lit ? "#ffd9a0" : "#000000"}
            emissiveIntensity={lit ? 0.9 : 0}
          />
        </mesh>
        {/* 入口の 前の 点光源（夜・高画質だけ） */}
        {lit && !low && (
          <pointLight
            position={[0, 0.08, FRONT + 0.12]}
            color="#ff5fb8"
            intensity={0.6}
            distance={0.9}
          />
        )}
      </At>
      {/* 屋上の 看板⑦「ネオンモール」（30° 寝かせる。地球儀では 光らせない） */}
      <SignQuads file="neonmall-logo.webp" quads={sign} glow={lit} transparent />
    </group>
  );
}
