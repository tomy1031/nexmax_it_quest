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
 * 1) クリーム色の VR ゴーグル（バイザー）が画面の上から降りて装着・起動する（レンズの中は ティール）
 * 2) 春の色（クリーム → ミント → 春空）の中の、光の道を進む（白・桜色・若葉色・あたたかい黄色の輪と花びら）
 * 3) あたたかい光につつまれて、バーチャル大阪プラザ（ステージ選択）へ到着する
 * 飛ばせる。動きを減らす設定のときは、すぐ次へ進む。
 *
 * 色は 2026-12-09 の UI 改善で 春の色にそろえた（強い青・シアンの光・機械っぽい枠を やめた。docs/design/10_見た目の決まり.md）。
 * 3段階の流れ・時間・testid・終わったら /stages に進む動きは 変えていない。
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

  return (
    <main
      className="relative h-full w-full overflow-hidden"
      style={{ background: SPRING_SKY }}
      data-testid="dive-screen"
    >
      {/* ゴーグルの レンズの中の色（ティール）。ゴーグルが外れると、春の色に とけていく */}
      <div
        className={`bg-teal-deep pointer-events-none absolute inset-0 transition-opacity duration-700 ${phase === "visor" ? "opacity-100" : "opacity-0"}`}
        style={{ backgroundImage: LENS_SHADE }}
      />
      {/* 光の道の 先の、あたたかい光（着くときに 大きく ひろがる） */}
      <div
        className={`pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[46vmin] -translate-x-1/2 -translate-y-1/2 rounded-full transition-[opacity,scale] duration-700 ease-out ${
          phase === "visor"
            ? "scale-75 opacity-0"
            : phase === "warp"
              ? "scale-100 opacity-90"
              : "scale-[4.5] opacity-100"
        }`}
        style={{ background: GOAL_LIGHT }}
      />
      {/* 3D の光の道（地は すきとおしにして、うしろの 春の色を 見せる） */}
      <Canvas
        style={{ position: "absolute", inset: 0 }}
        camera={{ position: [0, 0, 0], fov: 68, near: 0.1, far: 180 }}
        dpr={[1, 1.5]}
        gl={{ alpha: true }}
      >
        <fog attach="fog" args={["#e6f6ec", 30, 110]} />
        <ambientLight intensity={1.1} color="#ffffff" />
        <LightTunnel />
        <PortalRings />
        <FloatingPetals />
      </Canvas>

      {/* 1) VR ゴーグル装着フレーム（上からすっと降りて装着し、ワープ開始で画面外へ広がる） */}
      <div className="dive-visor pointer-events-none absolute inset-0 flex items-center justify-center">
        <svg
          viewBox="0 0 1280 720"
          preserveAspectRatio="none"
          className="h-full w-full"
          aria-hidden
        >
          <defs>
            <linearGradient id="visorShell" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffdf6" />
              <stop offset="55%" stopColor="#fff3df" />
              <stop offset="100%" stopColor="#f3e2c2" />
            </linearGradient>
            {/* ゴーグルのレンズ窓（中央のまあるい双眼鏡シルエットを切り抜く） */}
            <mask id="visorLensMask">
              <rect width="1280" height="720" fill="white" />
              <path d={LENS_PATH} fill="black" />
            </mask>
            {/* ふちの 下に落ちる、あたたかい かげ（シアンの発光の代わり） */}
            <filter id="visorShadow" x="-10%" y="-10%" width="120%" height="130%">
              <feDropShadow
                dx="0"
                dy="10"
                stdDeviation="12"
                floodColor="#4b3027"
                floodOpacity="0.2"
              />
            </filter>
          </defs>
          {/* 外枠のやさしいクリーム色の VR ゴーグル本体 */}
          <rect width="1280" height="720" fill="url(#visorShell)" mask="url(#visorLensMask)" />
          {/* レンズのふち（ミント）。外に ミルクティーの細い線、内に 白い細い線で、ぷっくり見せる */}
          <path
            d={LENS_PATH}
            fill="none"
            stroke="#e6d2ac"
            strokeWidth="22"
            filter="url(#visorShadow)"
          />
          <path d={LENS_PATH} fill="none" stroke="#87ddbb" strokeWidth="15" />
          <path d={LENS_PATH} fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.75" />
          {/* 起動ランプ（若葉色の やわらかい まる） */}
          <circle cx="1142" cy="60" r="17" fill="#ffffff" opacity="0.9" />
          <circle cx="1142" cy="60" r="10" fill="#6fc48f" />
          {/* 本体の かざり（桜色・若葉色・あたたかい黄色の まる） */}
          <circle cx="112" cy="58" r="12" fill="#ffc4dc" />
          <circle cx="146" cy="66" r="8" fill="#bfe79a" />
          <circle cx="172" cy="54" r="6" fill="#ffe08a" />
        </svg>

        {/* レンズ中央の「準備中」（まわりの輪が ゆっくり回る） */}
        <div className="absolute flex flex-col items-center justify-center">
          <svg viewBox="0 0 220 220" className="spin-slow h-48 w-48" aria-hidden>
            <circle
              cx="110"
              cy="110"
              r="96"
              fill="none"
              stroke="#ffffff"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="2 20"
              opacity="0.9"
            />
            <circle
              cx="110"
              cy="110"
              r="78"
              fill="none"
              stroke="#ffd465"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="46 30"
            />
          </svg>
          <span className="pill pill-teal border-paper absolute border-2 px-5 pt-2 pb-1 text-xl leading-[1.9] shadow-[0_6px_14px_rgb(var(--shadow-rgb)/0.25)]">
            <RubyText text={t("dive.ready")} />
          </span>
        </div>
      </div>

      {/* 上の文（1文。濃いティールの地に白い文字＋白いふりがな） */}
      <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center px-4">
        <div
          className="border-paper bg-teal-btn flex min-h-13 items-center gap-3 rounded-full border-[3px] px-7 pt-1 text-xl leading-[1.9] font-extrabold text-white shadow-[0_4px_0_var(--color-teal-deep),0_12px_24px_rgb(var(--shadow-rgb)/0.2)]"
          data-testid="dive-status"
        >
          <span className="bg-sun inline-block h-3.5 w-3.5 shrink-0 animate-pulse rounded-full ring-2 ring-white/80" />
          <RubyText text={t(statusKey)} />
        </div>
      </div>

      {/* 到着時の あたたかい白の光 */}
      <div
        className={`bg-paper pointer-events-none absolute inset-0 transition-opacity duration-300 ${flash ? "opacity-100" : "opacity-0"}`}
      />

      <button
        type="button"
        className="btn btn-ghost absolute right-5 bottom-5 min-h-12 px-6 text-lg"
        onClick={() => navigate("/stages")}
      >
        <RubyText text={t("dive.skip")} />
      </button>
    </main>
  );
}

/** 春の色の地（クリーム → ミント → 春空）。 */
const SPRING_SKY = "linear-gradient(180deg, #fff8ea 0%, #ddf3e6 52%, #bfeaff 100%)";
/** レンズの中の かげ（まん中が 少し明るい ティール）。 */
const LENS_SHADE = "radial-gradient(ellipse at 50% 50%, #1f8088 0%, #176c72 55%, #125a61 100%)";
/** 光の道の 先の光（白 → あたたかい黄色 → すきとおる）。 */
const GOAL_LIGHT =
  "radial-gradient(circle, #ffffff 0%, rgb(255 254 246 / 0.96) 32%, rgb(255 246 214 / 0.55) 54%, rgb(255 246 214 / 0) 72%)";
/** レンズの窓の形（双眼鏡のシルエット）。 */
const LENS_PATH =
  "M175 110 H1105 C1168 110 1212 156 1212 220 V495 C1212 560 1164 606 1098 606 H760 C724 606 702 582 686 556 C672 534 656 524 640 524 C624 524 608 534 594 556 C578 582 556 606 520 606 H182 C116 606 68 560 68 495 V220 C68 156 112 110 175 110 Z";

/** 光のすじの色（白・桜色・若葉色・あたたかい黄色）。シアンの光は使わない。 */
const STREAK_COLORS = ["#ffffff", "#ffb7d5", "#fff6d8", "#b9e58f", "#ffd465", "#ffd3e4"];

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
const STREAKS = Array.from({ length: 420 }, () => ({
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
      dummy.scale.set(0.05, 0.05, d.len * (0.8 + warp * 1.1));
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
      <meshBasicMaterial toneMapped={false} transparent opacity={0.9} />
    </instancedMesh>
  );
}

/** 光の輪の色（白・桜色・若葉色・あたたかい黄色）。 */
const RING_COLORS = ["#ffb7d5", "#ffffff", "#b9e58f", "#ffd465", "#ffffff", "#ffc4dc", "#cdeeb0"];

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
          <torusGeometry args={[3.4 + (i % 2) * 0.45, 0.17, 14, 80]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.92} />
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
      c.set(d.leaf ? "#a9dd7c" : i % 2 === 0 ? "#ffa9cd" : "#ffcfe2");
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
      dummy.scale.set(d.leaf ? 0.2 : 0.17, d.leaf ? 0.11 : 0.14, 0.02);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, PETALS.length]}>
      <circleGeometry args={[1, 24]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}
