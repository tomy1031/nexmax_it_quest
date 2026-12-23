import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ContactShadow } from "@/factory/wood-texture";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { risaLook } from "@/stages/ses/ses-people";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import type { V3 } from "@/three/layout";

/**
 * 帰社日（kisha）の オフィスだけに 足す 人（docs/design/19_案件の構成.md §14-2）。
 * - りささん（スーツ）: ヘンディさんの となりに 立って いる。
 * - 同期の 田中さん（架空の 社員）: 台本の fx「douki-come」で 通路から 歩いて 来て、自分の 方を 向いて 立つ。
 * ほかの ステージの オフィスの 見た目は 変えない（OfficeFloorScene が stageId で 分ける）。
 */
export function KishaOfficeParts({ hendy }: { hendy: readonly [number, number] }) {
  const line = usePlay((s) => s.line);
  const sectionId = usePlay((s) => s.sectionId);
  const risa = useMemo(() => ({ ...risaLook(), bag: false }), []);
  const [douki, setDouki] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "douki-come") setDouki(true);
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
      {douki && (
        <Douki
          from={[1.6, 0, 3.4]}
          to={[hendy[0] + 1.2, 0, 2.7]}
          talking={line?.who === "tanaka"}
        />
      )}
    </>
  );
}

/** 通路から 歩いて 来て、自分の 方（ヘンディさんの 前）を 向いて 立つ 同期の 田中さん。 */
function Douki({ from, to, talking }: { from: V3; to: V3; talking: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  const [arrived, setArrived] = useState(false);
  const look = useMemo(() => ({ ...npcLook(6, "casual"), bag: false }), []);
  const dir = Math.atan2(to[0] - from[0], to[2] - from[2]);
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    t0.current ??= s.clock.elapsedTime;
    const k = Math.min(1, (s.clock.elapsedTime - t0.current) / 2.0);
    g.position.set(from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k);
    // 着いたら 自分（ヘンディさんの 前に 立つ 所）の 方を 向く
    g.rotation.y = k < 1 ? dir : -1.9;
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
