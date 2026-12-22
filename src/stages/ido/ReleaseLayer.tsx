import { Suspense, useEffect, useState } from "react";
import { useIdoPlan } from "@/lib/ido-plan";
import { onFx } from "@/stages/events";
import { HENDY, PlacedSign } from "@/stages/ido/ChosaLayer";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";

/**
 * リリースの あとの 大阪城（ido-release の 場面2。docs/design/19_案件の構成.md §27-2）。
 * 自分が 現地調査で 置いた 立て札が 立って いる。入口の 立て札の QR に、知らない シールが はって ある（QrSign の seal）。
 * ヘンディさんを 押すと 伝えられる。台本の fx「seal-off」で シールが 取れる。
 */

/** 入口の 立て札に シールが ある あいだ true。 */
export function useSeal(on: boolean): boolean {
  const [seal, setSeal] = useState(true);
  useEffect(() => {
    if (!on) return;
    return onFx((id) => {
      if (id === "seal-off") setSeal(false);
    });
  }, [on]);
  return on && seal;
}

export function ReleaseLayer({ hendyAt, talking }: { hendyAt: V3; talking: boolean }) {
  const spots = useIdoPlan((s) => s.plan.spots);
  const waiting = usePlay((s) => s.waitingFor === "click:hendy");
  return (
    <>
      <Interactable
        id="hendy"
        approach={[hendyAt[0] + 0.9, hendyAt[2] + 0.6]}
        marker={[hendyAt[0], 1.75, hendyAt[2]]}
        disabled={!waiting}
      >
        <group position={hendyAt} rotation={[0, 0.75, 0]}>
          <Suspense fallback={null}>
            <Chibi config={HENDY} motion={talking ? "talking" : "idle"} expression="happy" />
          </Suspense>
          <mesh position={[0, 0.7, 0]}>
            <boxGeometry args={[0.6, 1.4, 0.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      {spots.map((s) =>
        s.qr ? <PlacedSign key={s.id} x={s.qr.x} z={s.qr.z} name={s.name} active={false} /> : null,
      )}
    </>
  );
}
