import type { ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby } from "@/factory/text-canvas";
import { idoPassers, nearestOnRoad, roadMiddle } from "@/lib/ido";
import { useIdoPlan } from "@/lib/ido-plan";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { CHOSA_SPOTS, GROUND, GROUND_EVENT, SPOT_PREFIX, useChosa } from "@/stages/ido/chosa-store";
import { ROADS, SPOTS, spotLayout, STAIRS, WATER, type XZ } from "@/stages/ido/castle-layout";
import { QR_SIGN_Y, QrSign } from "@/stages/ido/QrSign";
import { Board } from "@/stages/life/InariScene";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Crowd } from "@/three/Crowd";
import { Interactable, isDrag } from "@/three/Interactable";
import { useLayout, type V3 } from "@/three/layout";

/**
 * 現地調査（ido-chosa）の 3D の 部品（docs/design/19_案件の構成.md §24）。
 * スポットの 印と 名前の 札・選んだ 番号・立て札を 置く 丸（置けない 所は 赤）・置いた 立て札と 通る 人の 数・ヘンディさん・QR を 読む 観光客。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };

export function ChosaLayer({ hendyAt, talking }: { hendyAt: V3; talking: boolean }) {
  const phase = useChosa((s) => s.phase);
  const picked = useChosa((s) => s.picked);
  const cur = useChosa((s) => s.cur);
  const reader = useChosa((s) => s.reader);
  const plan = useIdoPlan((s) => s.plan);
  const clickable = phase === "walk" || phase === "pick";
  // 選ぶ 場面の あとは 企画シートの 5つ（選ぶ 間は 押した 物）
  const chosen = phase === "pick" ? picked : plan.spots.map((s) => s.id);
  const current = phase === "place" ? plan.spots[cur] : undefined;
  const placed = plan.spots.filter((s) => s.qr);

  // 置く スポットが 変わったら、カメラを その 丸の 全体が 見える 所へ（石垣や 木に かくれない。castle-layout.ts の cam）
  const currentId = current?.id;
  useEffect(() => {
    if (currentId) usePlay.setState({ focus: `zone-${currentId}` });
  }, [currentId]);

  return (
    <>
      <group position={hendyAt} rotation={[0, 0.75, 0]}>
        <Suspense fallback={null}>
          <Chibi config={HENDY} motion={talking ? "talking" : "idle"} expression="happy" />
        </Suspense>
      </group>

      {SPOTS.map((sp) => {
        const data = CHOSA_SPOTS.find((d) => d.id === sp.id);
        if (!data) return null;
        const no = chosen.indexOf(sp.id);
        return (
          <group key={sp.id}>
            <Interactable
              id={`${SPOT_PREFIX}${sp.id}`}
              approach={sp.approach as [number, number]}
              marker={sp.marker as V3}
              disabled={!clickable}
            >
              <Board
                position={sp.board as V3}
                rotationY={sp.boardYaw}
                size={[1.7, 0.46]}
                text={data.name}
                bg={no >= 0 ? "#a8432c" : "#2a2523"}
                fg="#ffffff"
                post
              />
              {/* 押しやすい 当たりの 箱（見えない） */}
              <mesh position={[sp.board[0], 0.9, sp.board[2]]} material={HIT_MAT}>
                <boxGeometry args={[1.9, 1.8, 0.6]} />
              </mesh>
            </Interactable>
            {no >= 0 && (
              <NumberFlag
                at={[sp.board[0], sp.board[1] + 0.62, sp.board[2]]}
                yaw={sp.boardYaw}
                no={no + 1}
              />
            )}
          </group>
        );
      })}

      {current && <Zone spotId={current.id} />}

      {placed.map((s) => (
        <PlacedSign
          key={s.id}
          x={s.qr!.x}
          z={s.qr!.z}
          name={s.name}
          active={current?.id === s.id}
        />
      ))}

      {reader && <QrReader />}
    </>
  );
}

const HIT_MAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

/** 選んだ 番号の 旗（札の 上）。 */
function NumberFlag({ at, yaw, no }: { at: V3; yaw: number; no: number }) {
  return (
    <CanvasPanel
      position={at}
      rotation={[0, yaw, 0]}
      width={0.5}
      height={0.5}
      ppm={200}
      deps={[no]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#a8432c";
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 ${h * 0.62}px "M PLUS Rounded 1c", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(String(no), w / 2, h * 0.72);
      }}
      transparent
    />
  );
}

/** 立て札の 向き: いちばん 近い 道の 方を 向く。 */
function faceRoad(x: number, z: number): number {
  let best = { d: Infinity, at: [x, z + 1] as [number, number] };
  for (const r of ROADS) {
    const n = nearestOnRoad(r, x, z);
    if (n.d < best.d) best = n;
  }
  return Math.atan2(best.at[0] - x, best.at[1] - z);
}

/** 置いた 立て札（小さい QR の 札）と、上の「1時間に 約 ○人」。 */
function PlacedSign({
  x,
  z,
  name,
  active,
}: {
  x: number;
  z: number;
  name: string;
  active: boolean;
}) {
  const n = idoPassers(GROUND, x, z);
  const yaw = faceRoad(x, z);
  const label = t("idoChosa.passers", { n });
  const s = 0.62;
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <group position={[0, QR_SIGN_Y * s, 0]}>
        <QrSign scale={s} />
      </group>
      <CanvasPanel
        position={[0, QR_SIGN_Y * s + 0.75, 0]}
        width={1.5}
        height={0.5}
        ppm={260}
        fontText={`${name}${label}`}
        deps={[n, active, name]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = active ? "#a8432c" : "#1f4f7a";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, name, w / 2, h * 0.42, {
            color: "#ffffff",
            rubyColor: "#ffffff",
            size: h * 0.24,
            align: "center",
          });
          drawRuby(ctx, label, w / 2, h * 0.88, {
            color: "#ffffff",
            rubyColor: "#ffffff",
            size: h * 0.24,
            align: "center",
          });
        }}
      />
    </group>
  );
}

const ZONE_MAT = new THREE.MeshBasicMaterial({
  color: "#7ff6ff",
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
  toneMapped: false,
});
const ZONE_EDGE_MAT = new THREE.MeshBasicMaterial({ color: "#2fb6d6", toneMapped: false });
const DANGER_MAT = new THREE.MeshBasicMaterial({
  color: "#e5484d",
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
  toneMapped: false,
});

/** 線分の うち、丸の 中に 入る 部分（無ければ null）。 */
function clipToCircle(a: XZ, b: XZ, c: XZ, r: number): [XZ, XZ] | null {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const fx = a[0] - c[0];
  const fz = a[1] - c[1];
  const A = dx * dx + dz * dz;
  const B = 2 * (fx * dx + fz * dz);
  const C = fx * fx + fz * fz - r * r;
  const disc = B * B - 4 * A * C;
  if (disc <= 0 || A === 0) return null;
  const sq = Math.sqrt(disc);
  const u0 = Math.max(0, (-B - sq) / (2 * A));
  const u1 = Math.min(1, (-B + sq) / (2 * A));
  if (u1 <= u0) return null;
  return [
    [a[0] + dx * u0, a[1] + dz * u0],
    [a[0] + dx * u1, a[1] + dz * u1],
  ];
}

/** 四角と 丸の 外の 四角が 重なる 所。 */
function clipRect(
  r: { minX: number; maxX: number; minZ: number; maxZ: number },
  c: XZ,
  rad: number,
) {
  const minX = Math.max(r.minX, c[0] - rad);
  const maxX = Math.min(r.maxX, c[0] + rad);
  const minZ = Math.max(r.minZ, c[1] - rad);
  const maxZ = Math.min(r.maxZ, c[1] + rad);
  return maxX > minX && maxZ > minZ ? { minX, maxX, minZ, maxZ } : null;
}

/** 立て札を 置く 丸（押すと 置く）。道の 真ん中・階段・堀は 赤く ぬる。 */
function Zone({ spotId }: { spotId: string }) {
  const lay = spotLayout(spotId)!;
  const { at, r } = lay.zone;
  const danger = useMemo(() => {
    const parts: { pos: V3; size: [number, number]; rot: number }[] = [];
    for (const road of ROADS) {
      const seg = clipToCircle(road.from, road.to, at, r);
      if (!seg) continue;
      const [p, q] = seg;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.05) continue;
      parts.push({
        pos: [(p[0] + q[0]) / 2, 0.035, (p[1] + q[1]) / 2],
        size: [roadMiddle(road) * 2, len],
        rot: Math.atan2(q[0] - p[0], q[1] - p[1]),
      });
    }
    for (const rect of [...STAIRS, ...WATER]) {
      const c = clipRect(rect, at, r);
      if (!c) continue;
      const stairsY = STAIRS.includes(rect) ? 0.6 : 0.03;
      parts.push({
        pos: [(c.minX + c.maxX) / 2, stairsY, (c.minZ + c.maxZ) / 2],
        size: [c.maxX - c.minX, c.maxZ - c.minZ],
        rot: 0,
      });
    }
    return parts;
  }, [at, r]);

  // 目当ての 矢印と ヒントの 光（丸の まん中）
  useEffect(() => {
    useLayout.setState((s) => ({ targets: { ...s.targets, "chosa-zone": [at[0], 0.6, at[1]] } }));
  }, [at]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (isDrag(e)) return;
    e.stopPropagation();
    const play = usePlay.getState();
    if (play.line || play.panel) return;
    questEvents.emit(GROUND_EVENT, { x: e.point.x, z: e.point.z });
  };

  return (
    <group>
      <mesh
        position={[at[0], 0.025, at[1]]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={ZONE_MAT}
        onClick={onClick}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <circleGeometry args={[r, 40]} />
      </mesh>
      <mesh
        position={[at[0], 0.03, at[1]]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={ZONE_EDGE_MAT}
        raycast={() => null}
      >
        <ringGeometry args={[r - 0.08, r, 48]} />
      </mesh>
      {danger.map((d, i) => (
        <mesh
          key={i}
          position={d.pos}
          rotation={[-Math.PI / 2, 0, d.rot]}
          material={DANGER_MAT}
          raycast={() => null}
        >
          <planeGeometry args={d.size} />
        </mesh>
      ))}
    </group>
  );
}

/** 足あと（人が よく 通る 道ほど 多い）。1つの インスタンスに まとめる。 */
export function Footprints() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const marks = useMemo(() => footMarks(), []);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3(1, 1, 1);
    marks.forEach((k, i) => {
      e.set(-Math.PI / 2, 0, k.rot);
      q.setFromEuler(e);
      v.set(k.x, 0.012, k.z);
      m.compose(v, q, sc);
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
  }, [marks]);
  return <instancedMesh ref={ref} args={[FOOT_GEO, FOOT_MAT, marks.length]} raycast={() => null} />;
}

const FOOT_GEO = (() => {
  const g = new THREE.CircleGeometry(0.1, 10);
  g.scale(1, 1.6, 1);
  return g;
})();
const FOOT_MAT = new THREE.MeshBasicMaterial({
  color: "#7a6048",
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
});

/** 足あとの 位置（決まった 並び。flow が 多い 道ほど 間が せまい）。 */
export function footMarks(): { x: number; z: number; rot: number }[] {
  const out: { x: number; z: number; rot: number }[] = [];
  let seed = 11;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (const r of ROADS) {
    const dx = r.to[0] - r.from[0];
    const dz = r.to[1] - r.from[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const step = 36 / r.flow;
    const rot = Math.atan2(-dx, -dz);
    let k = 0;
    for (let s = step / 2; s < len; s += step) {
      const side = (k % 2 ? 1 : -1) * 0.11;
      const lane = (rnd() - 0.5) * r.half * 1.1;
      const off = side + lane;
      out.push({ x: r.from[0] + ux * s - uz * off, z: r.from[1] + uz * s + ux * off, rot });
      k += 1;
    }
  }
  return out;
}

/** 5つ 置いた あと: いちばん 人が 通る 立て札の 前で、観光客が 1人 QR を 読む。 */
function QrReader() {
  const plan = useIdoPlan((s) => s.plan);
  const best = useMemo(() => {
    let b: { x: number; z: number; n: number } | null = null;
    for (const s of plan.spots) {
      if (!s.qr) continue;
      const n = idoPassers(GROUND, s.qr.x, s.qr.z);
      if (!b || n > b.n) b = { x: s.qr.x, z: s.qr.z, n };
    }
    return b;
  }, [plan]);
  const yaw = best ? faceRoad(best.x, best.z) : 0;
  const pos: V3 | null = best
    ? [best.x + Math.sin(yaw) * 1.0, 0, best.z + Math.cos(yaw) * 1.0]
    : null;
  useEffect(() => {
    if (!pos || !best) return;
    useLayout.setState((s) => ({
      shots: {
        ...s.shots,
        "qr-reader": {
          pos: [pos[0] + Math.sin(yaw + 0.9) * 3.2, 2.0, pos[2] + Math.cos(yaw + 0.9) * 3.2],
          look: [(pos[0] + best.x) / 2, 1.0, (pos[2] + best.z) / 2],
          fov: 48,
        },
      },
      targets: { ...s.targets, "qr-reader": [pos[0], 2.2, pos[2]] },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [best?.x, best?.z]);
  if (!pos) return null;
  const text = t("idoChosa.readerSign");
  return (
    <>
      <Crowd people={[{ pos, yaw: yaw + Math.PI, casual: true, holding: "phone" }]} />
      <CanvasPanel
        position={[pos[0], 2.35, pos[2]]}
        rotation={[0, yaw, 0]}
        width={1.3}
        height={0.42}
        ppm={260}
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1f9b6c";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, text, w / 2, h * 0.8, {
            color: "#ffffff",
            rubyColor: "#ffffff",
            size: h * 0.36,
            align: "center",
          });
        }}
      />
    </>
  );
}
