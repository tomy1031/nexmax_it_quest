import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import type { MiseruFace } from "@/content/schema";
import { useListeningStage } from "@/lib/listening/stage-store";
import { useMiseru, useMiseruStage, type ShachoPlace } from "@/lib/miseru-store";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import {
  FACE,
  MISERU_BOARD_H,
  MISERU_BOARD_POS,
  MISERU_BOARD_W,
  PHOTO_AT,
  PHOTO_SIZE,
  SHACHO_HEAD,
  SHACHO_SEAT,
  useHintSpots,
  useMiseruCamera,
} from "@/stages/stage2/miseru-state";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { V3 } from "@/three/layout";
import { MiseruScreen3D } from "@/ui/miseru/MiseruPage";

/**
 * 会議室A の「ページを 見せる」の 3D（docs/design/26_ページを見せる.md §4）。
 * - MiseruScreen: 学生の ページが 出る スクリーン（1つの 所と 5つの 小さい 絵。小さい 絵は 3D でも 押せる）。
 *   山本社長が 帰った あとは、止まった 時の 顔の 写真を ページの 横に 出す。
 * - MiseruShacho: 山本社長。顔・目の 向き・うなずき・おじぎ・部屋の 出入り。
 */

const LOOK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  ...(charactersJson.characters as unknown as { id: string; look: AvatarConfig }[]).find(
    (c) => c.id === "yamamoto",
  )!.look,
  bag: false,
  bagStyle: "none" as const,
};

/** 止まった 時の 顔（山本社長が まだ 席に いる うちに、正面から 1まい 撮る）。 */
function useStopPhoto(): THREE.Texture | null {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const stop = useMiseruStage((s) => s.stop);
  const target = useMemo(
    () => new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 }),
    [],
  );
  useEffect(() => () => target.dispose(), [target]);
  const shot = useRef<typeof stop>(null);
  /** 顔が 変わって から 撮る ために、少し 待つ コマ数。 */
  const frames = useRef(0);
  const [ready, setReady] = useState(false);
  const cam = useMemo(() => new THREE.PerspectiveCamera(30, 1, 0.05, 20), []);
  useFrame(() => {
    if (!stop || shot.current === stop) {
      frames.current = 0;
      return;
    }
    frames.current += 1;
    if (frames.current < 3) return;
    shot.current = stop;
    const a = SHACHO_SEAT.yaw - 0.1;
    cam.position.set(
      SHACHO_HEAD[0] + Math.sin(a) * 1.75,
      1.06,
      SHACHO_HEAD[2] + Math.cos(a) * 1.75,
    );
    cam.lookAt(SHACHO_HEAD[0], SHACHO_HEAD[1] - 0.02, SHACHO_HEAD[2]);
    cam.updateMatrixWorld();
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, cam);
    gl.setRenderTarget(before);
    setReady(true);
  });
  return stop && ready ? target.texture : null;
}

export function MiseruScreen() {
  const page = useMiseru((s) => s.page);
  const view = useMiseruStage((s) => s.view);
  const stop = useMiseruStage((s) => s.stop);
  const place = useMiseruStage((s) => s.place);
  const listening = useListeningStage((s) => s.id !== null);
  const photo = useStopPhoto();
  const away = place === "soto";
  return (
    <>
      <group position={MISERU_BOARD_POS}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[MISERU_BOARD_W + 0.1, MISERU_BOARD_H + 0.1, 0.04]} />
          <meshStandardMaterial color="#e8ebef" />
        </mesh>
        {listening ? (
          <ListeningBoard3D
            width={MISERU_BOARD_W}
            height={MISERU_BOARD_H}
            position={[0, 0, 0.01]}
          />
        ) : (
          <MiseruScreen3D
            page={page}
            view={view}
            mark={away ? (stop?.section ?? null) : null}
            width={MISERU_BOARD_W}
            onPick={(section) => useMiseruStage.setState({ pick: { section } })}
          />
        )}
      </group>
      {away && photo && (
        <group position={PHOTO_AT}>
          <mesh position={[0, 0, -0.01]}>
            <planeGeometry args={[PHOTO_SIZE, PHOTO_SIZE]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh>
            <planeGeometry args={[PHOTO_SIZE * 0.92, PHOTO_SIZE * 0.92]} />
            <meshBasicMaterial map={photo} />
          </mesh>
        </group>
      )}
    </>
  );
}

/** 席 → 戸（帰る）。もどる ときは 逆に 歩く。 */
const PATH: V3[] = [SHACHO_SEAT.pos, [-1.7, 0, -1.3], [-1.9, 0, 2.2], [-3.0, 0, 3.3]];
const LENGTHS = PATH.slice(1).map((p, i) => Math.hypot(p[0] - PATH[i]![0], p[2] - PATH[i]![2]));
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
function onPath(k: number): { x: number; z: number; yaw: number } {
  let d = k * TOTAL;
  for (let i = 0; i < LENGTHS.length; i += 1) {
    const a = PATH[i]!;
    const b = PATH[i + 1]!;
    if (d <= LENGTHS[i]! || i === LENGTHS.length - 1) {
      const t = Math.min(1, d / LENGTHS[i]!);
      return {
        x: a[0] + (b[0] - a[0]) * t,
        z: a[2] + (b[2] - a[2]) * t,
        yaw: Math.atan2(b[0] - a[0], b[2] - a[2]),
      };
    }
    d -= LENGTHS[i]!;
  }
  return { x: 0, z: 0, yaw: 0 };
}
const WALK_SEC = 3.0;

/** 目の 向き。スクリーンの どの 所を 見て いるかが 分かる ように、上と 下で 首の 向きを 変える。 */
function gazeOf(face: MiseruFace, at: string | null) {
  const f = FACE[face];
  if (!at) return { yaw: 0, pitch: f.pitch, roll: f.roll };
  return { yaw: 0.28, pitch: (at === "top" ? -0.3 : -0.12) + f.pitch * 0.5, roll: f.roll };
}

function MiseruShacho() {
  const face = useMiseruStage((s) => s.face);
  const gaze = useMiseruStage((s) => s.gaze);
  const talking = useMiseruStage((s) => s.talking === "yamamoto");
  const photo = useMiseruStage((s) => s.stop !== null);
  const nod = useMiseruStage((s) => s.nod);
  const bow = useMiseruStage((s) => s.bow);
  const place = useMiseruStage((s) => s.place);
  const listenTalk = useListeningStage((s) => (s.speaking ? s.speaker : null)) === "yamamoto";
  const group = useRef<THREE.Group>(null);
  const start = useRef<{ place: ShachoPlace; t: number }>({ place, t: 0 });
  const [act, setAct] = useState<"agree" | "bow" | null>(null);
  const seen = useRef({ nod, bow });
  const actUntil = useRef(0);
  const [walking, setWalking] = useState(false);
  const gazeAt = useMemo(() => gazeOf(face, gaze), [face, gaze]);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    if (seen.current.nod !== nod || seen.current.bow !== bow) {
      const next = seen.current.bow !== bow ? "bow" : "agree";
      seen.current = { nod, bow };
      actUntil.current = now + (next === "bow" ? 1.6 : 1.3);
      setAct(next);
    } else if (act && now > actUntil.current) setAct(null);
    if (start.current.place !== place) start.current = { place, t: now };
    const g = group.current;
    if (!g) return;
    const move = place === "kaeru" || place === "modoru";
    const k = Math.min(1, (now - start.current.t) / WALK_SEC);
    const going = move && k < 1;
    if (going !== walking) setWalking(going);
    if (!move || (place === "modoru" && k >= 1)) {
      g.position.set(...SHACHO_SEAT.pos);
      g.rotation.y = SHACHO_SEAT.yaw;
      return;
    }
    const at = onPath(place === "kaeru" ? k : 1 - k);
    g.position.set(at.x, 0, at.z);
    g.rotation.y = at.yaw + (place === "modoru" ? Math.PI : 0);
  });

  const gone = place === "soto";
  const out = place === "kaeru" && !walking && start.current.place === "kaeru";
  const motion: ChibiMotion = walking
    ? "walk"
    : act
      ? act
      : talking || listenTalk
        ? "talking"
        : "idle";
  return (
    <group ref={group} visible={!gone && !out}>
      <Suspense fallback={null}>
        <Chibi
          config={LOOK}
          motion={motion}
          seated={!walking && place !== "kaeru" && act !== "bow"}
          expression={FACE[face].expr}
          noBlink={photo}
          gaze={walking || act === "bow" ? undefined : gazeAt}
        />
      </Suspense>
    </group>
  );
}

const SPOTS: Record<string, [number, number, number]> = {
  "miseru-kao": [SHACHO_HEAD[0], 1.5, SHACHO_HEAD[2]],
};

/** 会議室の ページを 見せる 所 いっしき（スクリーンは 白板の 所に 別に 置く）。 */
export function MiseruPeople() {
  useMiseruCamera();
  useHintSpots(SPOTS);
  return <MiseruShacho />;
}
