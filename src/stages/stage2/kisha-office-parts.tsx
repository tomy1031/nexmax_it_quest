import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ContactShadow } from "@/factory/wood-texture";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { matsuiLook, risaLook } from "@/stages/ses/ses-people";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import type { AvatarConfig } from "@/lib/store";
import type { Shot, V3 } from "@/three/layout";

/** エレベーターの 戸の まん中（OfficeFloorScene）と、松井社長が 立つ 所。 */
const EV_X = 3.2;
const SHACHO_AT: V3 = [2.4, 0, 3.4];

/** 同期の 田中さんが 立つ 所（ヘンディさんの 席 HENDY_DESK = [1.8, 0.4] の 右 うしろ）。 */
const DOUKI_AT: [number, number] = [3.0, 2.7];

export const KISHA_SHOTS: Record<string, Shot> = {
  "shacho-ev": { pos: [1.5, 1.45, 0.5], look: [2.65, 0.35, 3.8], fov: 50 },
  // 同期の 田中さんの 顔（自分の 方から。下の 半分に 答える 欄が 出る）
  douki: {
    pos: [DOUKI_AT[0] - 1.75, 1.4, DOUKI_AT[1] - 0.9],
    look: [DOUKI_AT[0], 0.45, DOUKI_AT[1]],
    fov: 50,
    tall: {
      pos: [DOUKI_AT[0] - 1.55, 1.45, DOUKI_AT[1] - 0.5],
      look: [DOUKI_AT[0], 0.7, DOUKI_AT[1]],
      fov: 60,
    },
  },
};

/**
 * 帰社日（kisha）の オフィスだけに 足す 人（docs/design/19_案件の構成.md §14-2）。
 * - りささん（スーツ）: ヘンディさんの となりに 立って いる。
 * - 同期の 田中さん（架空の 社員）: 台本の fx「douki-come」で 通路から 歩いて 来て、自分の 方を 向いて 立つ。
 * - 松井社長: はじめに エレベーターの 前で 会う（fx「shacho-come」→「shacho-ev-open」で 戸が 開く →「shacho-go」で 乗る →
 *   「shacho-gone」で いなくなる。docs/design/24_レクチャーの時間.md §12-4）。
 * ほかの ステージの オフィスの 見た目は 変えない（OfficeFloorScene が stageId で 分ける）。
 */
export function KishaOfficeParts({ hendy }: { hendy: readonly [number, number] }) {
  const line = usePlay((s) => s.line);
  const sectionId = usePlay((s) => s.sectionId);
  const risa = useMemo(() => ({ ...risaLook(), bag: false }), []);
  const [douki, setDouki] = useState(false);
  const [shacho, setShacho] = useState<"away" | "here" | "open" | "go">("away");
  const doukiLook = useMemo(() => ({ ...npcLook(6, "casual", { rookie: true }), bag: false }), []);
  const shachoLook = useMemo(() => matsuiLook(), []);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "douki-come") setDouki(true);
        if (id === "shacho-come") setShacho("here");
        if (id === "shacho-ev-open") setShacho("open");
        if (id === "shacho-go") setShacho("go");
        if (id === "shacho-gone") setShacho("away");
      }),
    [],
  );
  // 場面1の あとの 場面は 会議室なので、オフィスに 出るのは 場面1だけ
  if (sectionId !== "s01-modoru") return null;
  const risaAt: V3 = [hendy[0] + 0.85, 0, 1.75];
  return (
    <>
      <group position={risaAt} rotation={[0, -0.7, 0]}>
        <Suspense fallback={null}>
          <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.52} />
          <Chibi
            config={risa}
            motion={line?.who === "risa" ? "talking" : "idle"}
            expression="happy"
          />
        </Suspense>
      </group>
      <ElevatorDoor open={shacho === "open" || shacho === "go"} />
      {shacho !== "away" && (
        <Comer
          key={shacho === "go" ? "go" : "come"}
          look={shachoLook}
          from={shacho === "go" ? SHACHO_AT : [0.4, 0, 3.6]}
          to={shacho === "go" ? [EV_X, 0, 4.55] : SHACHO_AT}
          yaw={shacho === "go" ? 0 : 2.59}
          talking={line?.who === "matsui"}
        />
      )}
      {douki && (
        <Comer
          look={doukiLook}
          yaw={-1.9}
          from={[1.6, 0, 3.4]}
          to={[DOUKI_AT[0], 0, DOUKI_AT[1]]}
          talking={line?.who === "tanaka"}
        />
      )}
    </>
  );
}

/** エレベーターの 戸（OfficeFloorScene の 銀色の 戸の 前に 重ねる）。開くと、中の 明るい 箱が 見える。 */
function ElevatorDoor({ open }: { open: boolean }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    for (const [m, side] of [
      [left.current, -1],
      [right.current, 1],
    ] as const) {
      if (!m) continue;
      // 閉まって いる 時は まん中、開くと 両がわへ 細く なる
      const w = THREE.MathUtils.damp(m.scale.x, open ? 0.12 : 1, 4, Math.min(dt, 0.05));
      m.scale.x = w;
      m.position.x = EV_X + side * (0.6 - 0.3 * w);
    }
  });
  return (
    <>
      <mesh position={[EV_X, 1.1, 4.81]} rotation={[0, Math.PI, 0]} raycast={() => null}>
        <planeGeometry args={[1.18, 2.16]} />
        <meshBasicMaterial color="#fff3d6" />
      </mesh>
      {[left, right].map((ref, i) => (
        <mesh
          key={i}
          ref={ref}
          position={[EV_X + (i ? 0.3 : -0.3), 1.1, 4.79]}
          raycast={() => null}
        >
          <boxGeometry args={[0.59, 2.2, 0.02]} />
          <meshStandardMaterial color="#b9bec6" metalness={0.3} roughness={0.45} />
        </mesh>
      ))}
    </>
  );
}

/** 歩いて 来て（または 歩いて 行って）、着いたら yaw の 方を 向いて 立つ 人。 */
function Comer({
  look,
  from,
  to,
  yaw,
  talking,
}: {
  look: AvatarConfig;
  from: V3;
  to: V3;
  yaw: number;
  talking: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  const [arrived, setArrived] = useState(false);
  const dir = Math.atan2(to[0] - from[0], to[2] - from[2]);
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    t0.current ??= s.clock.elapsedTime;
    const k = Math.min(1, (s.clock.elapsedTime - t0.current) / 2.0);
    g.position.set(from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k);
    g.rotation.y = k < 1 ? dir : yaw;
    if (k >= 1 && !arrived) setArrived(true);
  });
  return (
    <group ref={ref} position={from}>
      <Suspense fallback={null}>
        <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.52} />
        <Chibi
          config={look}
          motion={!arrived ? "walk" : talking ? "talking" : "idle"}
          expression="happy"
        />
      </Suspense>
    </group>
  );
}
