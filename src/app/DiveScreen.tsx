import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useLocation } from "wouter";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const DURATION = 3.5;

type DivePhase = "visor" | "warp" | "arrive";

/**
 * ダイブの演出（tomy さん 2026-11-24「VR空間に移動するアニメーションやVR機器を被る演出など」）。
 * 1) 明るい春空の VR ゴーグル（バイザー）が画面の上から降りて装着・起動する
 * 2) タイトル画像の光の輪と同じ、水色・ミント・桜色のポータルを駆け抜ける（桜の花びら・葉っぱも舞う）
 * 3) あたたかい光につつまれて、バーチャル大阪プラザ（ステージ選択）へ到着する
 * 飛ばせる。動きを減らす設定のときは、すぐ次へ進む。
 */
export default function DiveScreen() {
  const [, navigate] = useLocation();
  const [phase, setPhase] = useState<DivePhase>("visor");
  const [flash, setFlash] = useState(false);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  useEffect(() => {
    if (reduced) {
      navigate("/stages");
      return;
    }
    playSfx("dive");
    const tWarp = window.setTimeout(() => setPhase("warp"), 1150);
    const tArrive = window.setTimeout(() => setPhase("arrive"), 2750);
    const tFlash = window.setTimeout(() => setFlash(true), (DURATION - 0.45) * 1000);
    const tDone = window.setTimeout(() => navigate("/stages"), DURATION * 1000);
    return () => {
      window.clearTimeout(tWarp);
      window.clearTimeout(tArrive);
      window.clearTimeout(tFlash);
      window.clearTimeout(tDone);
    };
  }, [navigate, reduced]);

  const statusKey =
    phase === "visor" ? "dive.visor" : phase === "warp" ? "dive.link" : "dive.arrive";

  const pct = phase === "visor" ? 42 : phase === "warp" ? 84 : 100;

  return (
    <main
      className="relative h-full w-full overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#ffffff_0%,#d4fbff_20%,#7dd7ff_55%,#7eeec6_100%)]"
      data-testid="dive-screen"
    >
      {/* 見本通りの 放射状のパステル光のシャワー（左：空色・右：ミント・中央：白光） */}
      <div
        className="pointer-events-none absolute inset-0 opacity-75"
        style={{
          backgroundImage:
            "conic-gradient(from 0deg at 50% 44%, rgba(255,255,255,0.45) 0deg, transparent 18deg, rgba(165,245,255,0.35) 36deg, transparent 54deg, rgba(255,255,255,0.42) 72deg, transparent 92deg, rgba(168,248,214,0.38) 118deg, transparent 142deg, rgba(255,255,255,0.4) 172deg, transparent 200deg, rgba(255,212,235,0.32) 232deg, transparent 262deg, rgba(164,232,255,0.42) 295deg, transparent 330deg, rgba(255,255,255,0.45) 360deg)",
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(255,255,255,0.72)_0%,rgba(255,255,255,0)_52%)]" />

      <Canvas
        className="!absolute inset-0"
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: [0, 0, 0], fov: 68, near: 0.1, far: 180 }}
        dpr={[1, 1.5]}
      >
        <ambientLight intensity={1.25} color="#ffffff" />
        <LightTunnel />
        <PortalRings />
        <FloatingPetals />
      </Canvas>

      {/* 1) nanobanana 3 で作った クリームパールの VR ゴーグルフレーム＋公式ネクマックス */}
      <div
        className={`pointer-events-none absolute inset-0 flex items-center justify-center p-4 transition-all duration-700 ease-in ${
          phase === "arrive" ? "scale-[1.45] opacity-0" : "scale-100 opacity-100"
        }`}
      >
        <div className="relative flex w-full max-w-[900px] items-center justify-center">
          <img
            src={`${import.meta.env.BASE_URL}img/ui/vr-visor-frame.webp`}
            alt=""
            className="h-auto w-full drop-shadow-[0_18px_36px_rgba(32,126,170,0.28)]"
          />
          {/* レンズ中央の 明るいガラス風 HUD（見本と同じ白透明＋ミント〜空色バー） */}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pb-6">
            <div className="flex flex-col items-center gap-2.5 rounded-[26px] border-2 border-white/90 bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(232,251,255,0.74))] px-8 py-4 shadow-[0_10px_28px_rgba(38,142,188,0.18)] backdrop-blur-[3px]">
              <div
                className="text-ink flex items-center gap-2 text-xl font-extrabold"
                data-testid="dive-status"
              >
                <span className="inline-block h-3 w-3 rounded-full bg-[#36d498] shadow-[0_0_8px_#36d498]" />
                <RubyText text={t(statusKey)} />
              </div>
              <div className="relative h-8 w-72 overflow-hidden rounded-full border-2 border-white bg-[#d9f3fa] p-1 shadow-[inset_0_2px_6px_rgba(24,104,142,0.16)]">
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#3ad99c_0%,#42d6c8_52%,#4ec4ff_100%)] shadow-[inset_0_2px_0_rgba(255,255,255,0.55)] transition-all duration-700"
                  style={{ width: `${pct}%` }}
                />
                <span className="absolute inset-0 grid place-items-center text-sm font-extrabold tracking-wider text-white [text-shadow:0_1px_2px_rgba(14,88,116,0.55)]">
                  {pct}%
                </span>
              </div>
              <span className="text-xs font-extrabold tracking-[0.2em] text-[#1f7d9e]">
                VR LINK
              </span>
            </div>
          </div>
          {/* 右上の バブルに 浮かぶ 公式ネクマックス */}
          <div className="bob absolute -top-4 right-5 grid h-28 w-28 place-items-center rounded-full border-2 border-white/95 bg-[radial-gradient(circle_at_30%_28%,rgba(255,255,255,0.88),rgba(164,236,255,0.42)_65%,rgba(162,246,216,0.45)_100%)] shadow-[0_10px_26px_rgba(32,148,196,0.24)] backdrop-blur-[2px]">
            <img
              src={`${import.meta.env.BASE_URL}img/nexmax/guide.webp`}
              alt=""
              className="h-21 w-21 drop-shadow"
            />
          </div>
        </div>
      </div>

      {/* 到着時のあたたかいパステルホワイトのフラッシュ */}
      <div
        className={`pointer-events-none absolute inset-0 bg-[#f6fcff] transition-opacity duration-300 ${flash ? "opacity-100" : "opacity-0"}`}
      />

      <button
        type="button"
        className="btn absolute right-4 bottom-4 rounded-full border-2 border-white/90 bg-[linear-gradient(180deg,#fffef9,#f4ecde)] px-5 py-2 text-sm text-[#47352b] shadow-[0_4px_12px_rgba(36,120,162,0.22)]"
        onClick={() => navigate("/stages")}
      >
        <RubyText text={t("dive.skip")} />
      </button>
    </main>
  );
}

const STREAK_COLORS = ["#ffffff", "#b8f6ff", "#a8f7ce", "#fff3ad", "#ffd0e8", "#9ee6ff"];

/** 決まった種から作る乱数（毎回同じ光の筋になる）。 */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = seeded(20261124);
const STREAKS = Array.from({ length: 650 }, () => ({
  angle: rand() * Math.PI * 2,
  radius: 2.3 + rand() * 5.2,
  z: -rand() * 115,
  len: 0.7 + rand() * 2.4,
  spin: (rand() - 0.5) * 0.55,
}));

const PETALS = Array.from({ length: 120 }, (_, i) => ({
  angle: rand() * Math.PI * 2,
  radius: 1.4 + rand() * 4.4,
  z: -rand() * 90,
  spin: (rand() - 0.5) * 1.4,
  rx: rand() * Math.PI,
  ry: rand() * Math.PI,
  leaf: i % 3 === 0,
}));

function LightTunnel() {
  const count = STREAKS.length;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => STREAKS.map((d) => ({ ...d })), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const start = useRef<number | null>(null);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    data.forEach((_, i) => {
      c.set(STREAK_COLORS[i % STREAK_COLORS.length] ?? "#ffffff");
      m.setColorAt(i, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [data]);

  useFrame((state, rawDelta) => {
    const m = mesh.current;
    if (!m) return;
    const delta = Math.min(rawDelta, 0.05);
    start.current ??= state.clock.elapsedTime;
    const tt = state.clock.elapsedTime - start.current;
    // ゴーグル装着中（〜1s）はゆったり、その後一気にワープ加速
    const warp = Math.max(0, tt - 0.85);
    const speed = 12 + Math.pow(warp, 2.0) * 30;
    data.forEach((d, i) => {
      d.z += speed * delta;
      d.angle += d.spin * delta;
      if (d.z > 2) d.z -= 115;
      dummy.position.set(Math.cos(d.angle) * d.radius, Math.sin(d.angle) * d.radius, d.z);
      dummy.rotation.set(0, 0, d.angle);
      dummy.scale.set(0.036, 0.036, d.len * (0.9 + warp * 1.35));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    state.camera.rotation.z = Math.sin(tt * 0.7) * 0.08 + warp * 0.24;
    if (state.camera instanceof THREE.PerspectiveCamera) {
      const targetFov = 68 + Math.min(34, warp * 18);
      if (Math.abs(state.camera.fov - targetFov) > 0.1) {
        state.camera.fov = targetFov;
        state.camera.updateProjectionMatrix();
      }
    }
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial toneMapped={false} transparent opacity={0.82} />
    </instancedMesh>
  );
}

const RING_COLORS = ["#ffffff", "#ffbad8", "#a4f5ff", "#a4f7c8", "#fff0a6", "#cbb8ff", "#ffffff"];

function PortalRings() {
  const group = useRef<THREE.Group>(null);
  const start = useRef<number | null>(null);

  useFrame((state, rawDelta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDelta, 0.05);
    start.current ??= state.clock.elapsedTime;
    const tt = state.clock.elapsedTime - start.current;
    const warp = Math.max(0, tt - 0.85);
    const speed = 9 + warp * 24;
    g.children.forEach((child, i) => {
      child.position.z += speed * dt;
      child.rotation.z += (i % 2 === 0 ? 0.5 : -0.5) * dt;
      if (child.position.z > 4) child.position.z -= 84;
    });
  });

  return (
    <group ref={group}>
      {RING_COLORS.map((color, i) => (
        <mesh key={i} position={[0, 0, -10 - i * 12]}>
          <torusGeometry args={[3.4 + (i % 2) * 0.45, 0.1, 14, 72]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.88} />
        </mesh>
      ))}
    </group>
  );
}

function FloatingPetals() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => PETALS.map((d) => ({ ...d })), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const start = useRef<number | null>(null);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    data.forEach((d, i) => {
      c.set(d.leaf ? "#b7f07a" : i % 2 === 0 ? "#ffc2df" : "#ffe0ef");
      m.setColorAt(i, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [data]);

  useFrame((state, rawDelta) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(rawDelta, 0.05);
    start.current ??= state.clock.elapsedTime;
    const tt = state.clock.elapsedTime - start.current;
    const warp = Math.max(0, tt - 0.85);
    const speed = 7 + warp * 22;
    data.forEach((d, i) => {
      d.z += speed * dt;
      d.angle += d.spin * 0.4 * dt;
      d.rx += 2.2 * dt;
      d.ry += 1.6 * dt;
      if (d.z > 2) d.z -= 90;
      dummy.position.set(Math.cos(d.angle) * d.radius, Math.sin(d.angle) * d.radius, d.z);
      dummy.rotation.set(d.rx, d.ry, d.angle);
      dummy.scale.set(d.leaf ? 0.16 : 0.13, d.leaf ? 0.09 : 0.11, 0.02);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PETALS.length]}>
      <circleGeometry args={[1, 6]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}
