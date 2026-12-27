import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSettings, type AvatarConfig } from "@/lib/store";
import { OpenUmbrella } from "@/factory/rain-parts";
import { Chibi, type ChibiHolding, type ChibiMotion } from "@/three/Chibi";
import { npcLook, streetLook } from "@/three/npc-looks";

export { npcLook };

/**
 * まわりの人（ちびキャラ。見た目の 表は npc-looks.ts）。
 * 「かるい」設定では人数を半分にする。stare が true のとき、こちら（カメラ）へ顔を向ける。
 */
export interface NpcSpec {
  pos: [number, number, number];
  yaw?: number;
  /** ふだんの服にするか（スーツでない人）。 */
  casual?: boolean;
  look?: Partial<AvatarConfig>;
  motion?: ChibiMotion;
  /** 手に持つ物。null なら何も持たない。無ければ、人ごとに決まった物を持つ。 */
  holding?: ChibiHolding | null;
}

/** 人ごとに決まる、持ち物（スーツの人はカバン・ふだんの服の人はスマホかコーヒー）。 */
export function npcHolding(i: number, outfit: AvatarConfig["outfit"]): ChibiHolding | undefined {
  if (outfit === "suit") return i % 3 === 0 ? "briefcase" : i % 5 === 1 ? "phone" : undefined;
  return i % 2 === 0 ? "phone" : i % 5 === 3 ? "coffee" : undefined;
}

export function Crowd({ people, stare = false }: { people: NpcSpec[]; stare?: boolean }) {
  const low = useSettings((s) => s.quality) === "low";
  const list = low ? people.filter((_, i) => i % 2 === 0) : people;
  return (
    <>
      {list.map((p, i) => (
        <Npc key={i} spec={p} index={i} stare={stare} />
      ))}
    </>
  );
}

function Npc({ spec, index, stare }: { spec: NpcSpec; index: number; stare: boolean }) {
  const group = useRef<THREE.Group>(null);
  const cfg = useMemo<AvatarConfig>(() => {
    const base = streetLook(index, spec.casual || index % 4 === 3 ? "casual" : "suit");
    return { ...base, ...spec.look };
  }, [index, spec.casual, spec.look]);
  const holding =
    spec.holding === null ? undefined : (spec.holding ?? npcHolding(index, cfg.outfit));
  // スマホを持っている人は、立っている間スマホを見る
  const still: ChibiMotion = spec.motion ?? (holding === "phone" ? "phone" : "idle");
  const baseYaw = spec.yaw ?? 0;
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((s, dt) => {
    const g = group.current;
    if (!g) return;
    let want = baseYaw;
    if (stare) {
      tmp.copy(s.camera.position).sub(g.position);
      want = Math.atan2(tmp.x, tmp.z);
    }
    let diff = want - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 6);
  });

  return (
    <group ref={group} position={spec.pos} rotation={[0, baseYaw, 0]}>
      <Suspense fallback={null}>
        <Chibi
          detail="far"
          config={cfg}
          motion={stare ? "surprised" : still}
          phase={(index * 0.37) % 1}
          holding={stare && holding === "phone" ? undefined : holding}
          expression={stare ? "surprised" : "normal"}
        />
      </Suspense>
      {stare && <Exclaim />}
    </group>
  );
}

/** 頭の 上の「！」（こちらを 見た 人。y は 頭の 上の 高さ）。 */
export function Exclaim({ y = 1.45 }: { y?: number } = {}) {
  const ref = useRef<THREE.Sprite>(null);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(64, 64, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ff3b2f";
      ctx.font = "900 96px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", 64, 98);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useFrame((s) => {
    if (ref.current) ref.current.position.y = y + Math.sin(s.clock.elapsedTime * 8) * 0.04;
  });
  return (
    <sprite ref={ref} position={[0, y, 0]} scale={[0.32, 0.32, 0.32]} raycast={() => null}>
      <spriteMaterial map={tex} depthTest={false} toneMapped={false} />
    </sprite>
  );
}

/** 道を行き来する人。from と to の間を歩き、はしで向きを変える。 */
export interface WalkerSpec {
  from: [number, number];
  to: [number, number];
  speed?: number;
  /** 0〜1。はじめにどこにいるか。 */
  at?: number;
  casual?: boolean;
  look?: Partial<AvatarConfig>;
  holding?: ChibiHolding | null;
  /** 雨の 日に さす 傘の 色（雨の 朝）。さす ときは 持ち物を 持たない。 */
  umbrella?: string;
}

/** 歩く人の持ち物（歩きスマホはしない。カバンかコーヒーだけ）。 */
function walkerHolding(i: number, outfit: AvatarConfig["outfit"]): ChibiHolding | undefined {
  if (outfit === "suit") return i % 2 === 0 ? "briefcase" : undefined;
  return i % 3 === 1 ? "coffee" : undefined;
}

export function Walkers({ people, seed = 0 }: { people: WalkerSpec[]; seed?: number }) {
  const low = useSettings((s) => s.quality) === "low";
  const list = low ? people.filter((_, i) => i % 2 === 0) : people;
  return (
    <>
      {list.map((p, i) => (
        <Walker key={i} spec={p} index={i + seed} />
      ))}
    </>
  );
}

/** カメラに これより 近い 歩く 人は 出さない（頭が 画面を ふさがない ように。m）。 */
const TOO_CLOSE = 2.2;

/** 歩く 人が カメラに 近すぎる 間だけ 隠す。出たり 消えたり しない ように、もどる のは 少し 離れてから。 */
export function hideNearCamera(
  g: THREE.Object3D,
  camera: THREE.Camera,
  tooClose: number = TOO_CLOSE,
): void {
  const e = camera.matrixWorld.elements;
  const near = Math.hypot(e[12]! - g.position.x, e[13]! - 1.1, e[14]! - g.position.z);
  g.visible = near > (g.visible ? tooClose : tooClose + 0.3);
}

function Walker({ spec, index }: { spec: WalkerSpec; index: number }) {
  const group = useRef<THREE.Group>(null);
  const cfg = useMemo<AvatarConfig>(() => {
    const base = streetLook(index, (spec.casual ?? index % 3 === 0) ? "casual" : "suit");
    return { ...base, ...spec.look };
  }, [index, spec.casual, spec.look]);
  const st = useRef({ u: spec.at ?? 0, dir: 1 });
  const len = Math.hypot(spec.to[0] - spec.from[0], spec.to[1] - spec.from[1]) || 1;
  useFrame(({ camera }, rawDt) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const s = st.current;
    s.u += (s.dir * (spec.speed ?? 1.1) * dt) / len;
    if (s.u > 1) {
      s.u = 1;
      s.dir = -1;
    } else if (s.u < 0) {
      s.u = 0;
      s.dir = 1;
    }
    const dx = (spec.to[0] - spec.from[0]) * s.dir;
    const dz = (spec.to[1] - spec.from[1]) * s.dir;
    g.position.set(
      spec.from[0] + (spec.to[0] - spec.from[0]) * s.u,
      0,
      spec.from[1] + (spec.to[1] - spec.from[1]) * s.u,
    );
    hideNearCamera(g, camera);
    const want = Math.atan2(dx, dz);
    let diff = want - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 8);
  });
  return (
    <group ref={group} position={[spec.from[0], 0, spec.from[1]]}>
      <Suspense fallback={null}>
        <Chibi
          detail="far"
          config={cfg}
          motion="walk"
          phase={(index * 0.29) % 1}
          holding={
            spec.holding === null || spec.umbrella
              ? undefined
              : (spec.holding ?? walkerHolding(index, cfg.outfit))
          }
        />
      </Suspense>
      {spec.umbrella && <OpenUmbrella color={spec.umbrella} position={[0.08, 0, 0.12]} />}
    </group>
  );
}
