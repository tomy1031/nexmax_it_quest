import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { playSfx } from "@/lib/audio";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { drawRuby, ensureFont, makeCanvas, toTexture } from "@/factory/text-canvas";

/**
 * エレベーターの 数字（docs/design/12_スキルシートと面接.md §4 V8）。
 * 暗い 画面に、階の 数字が 1 から 30 まで 上がり、着いたら「ピンポン」。
 * HTML の 画面では なく、3D の 中で カメラの すぐ 前に 板を 置いて 出す（VR でも 同じ 物が 見える。必ず守るルール10）。
 * 着いたら 30 の まま 暗い 画面を 出しつづける（次の 場面＝30階の 会議室に かわるまで）。
 * from を 渡すと、その 階から 上がる（高層階の エレベーターは 16 から。docs/design/13_はじめての日.md §4 V6）。
 * to を from より 小さく すると 下がる（帰りは 30 から 1 へ。三角も 下向き。docs/design/13_はじめての日.md §6 場面7）。
 */

const TOP = 30;
/**
 * 暗く なる 時間（秒）。数字は その 0.2秒 あとから 動く。
 * 台本は fx の あと 3.5秒 待つ ので、その 間に 30 に 着く（0.7 + 29 × 0.085 ≒ 3.2秒）。
 */
const FADE = 0.5;
/** 1階 あがる 時間（秒）。 */
const STEP = 0.085;
const BG = "#1d2230";

export function ElevatorOverlay({
  active,
  from = 1,
  to = TOP,
}: {
  active: boolean;
  from?: number;
  to?: number;
}) {
  const down = to < from;
  const group = useRef<THREE.Group>(null);
  const shade = useRef<THREE.MeshBasicMaterial>(null);
  const numMat = useRef<THREE.MeshBasicMaterial>(null);
  const [floor, setFloor] = useState(from);
  const clock = useRef(0);
  const furigana = useSettings((s) => s.furigana);

  const [canvas, ctx] = useMemo(() => makeCanvas(512, 512), []);
  const texture = useMemo(() => toTexture(canvas), [canvas]);
  useEffect(() => () => texture.dispose(), [texture]);

  // 数字の 板を 描く（白い 字。ふりがなも 白）
  useEffect(() => {
    let alive = true;
    const text = t("neon.floor", { n: floor });
    const paint = () => {
      const w = 512;
      const h = 512;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);
      // 動く 向きの 三角（上がる ときは 上向き・下がる ときは 下向き）
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(w / 2, h * (down ? 0.2 : 0.08));
      ctx.lineTo(w / 2 + w * 0.09, h * (down ? 0.08 : 0.2));
      ctx.lineTo(w / 2 - w * 0.09, h * (down ? 0.08 : 0.2));
      ctx.closePath();
      ctx.fill();
      drawRuby(ctx, text, w / 2, h * 0.72, { size: h * 0.36, color: "#ffffff", align: "center" });
      texture.needsUpdate = true;
    };
    paint();
    void ensureFont(text).then(() => alive && paint());
    return () => {
      alive = false;
    };
  }, [floor, ctx, texture, furigana, down]);

  // 数字を from から to まで 動かす
  useEffect(() => {
    if (!active) return;
    clock.current = 0;
    let f = from;
    let timer = 0;
    const tick = () => {
      f += down ? -1 : 1;
      setFloor(f);
      // 着いたら「ピンポン」
      if (f !== to) timer = window.setTimeout(tick, STEP * 1000);
      else playSfx("button");
    };
    timer = window.setTimeout(tick, (FADE + 0.2) * 1000);
    return () => window.clearTimeout(timer);
  }, [active, from, to, down]);

  // いつも カメラの すぐ 前に 置く
  useFrame(({ camera }, dt) => {
    const g = group.current;
    if (!g) return;
    g.visible = active;
    if (!active) return;
    clock.current += Math.min(dt, 0.05);
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    const k = Math.min(1, clock.current / FADE);
    if (shade.current) shade.current.opacity = k;
    if (numMat.current)
      numMat.current.opacity = Math.min(1, Math.max(0, (clock.current - FADE) / 0.25));
  });

  return (
    <group ref={group} visible={false}>
      {/* 画面ぜんたいを おおう 暗い 板 */}
      <mesh position={[0, 0, -0.3]} renderOrder={1000} frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[3, 3]} />
        <meshBasicMaterial
          ref={shade}
          color={BG}
          transparent
          opacity={0}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* 階の 数字 */}
      <mesh position={[0, 0, -0.29]} renderOrder={1001} frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[0.17, 0.17]} />
        <meshBasicMaterial
          ref={numMat}
          map={texture}
          transparent
          opacity={0}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
