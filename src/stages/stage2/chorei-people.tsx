import { Suspense, useMemo } from "react";
import type { AvatarConfig } from "@/lib/store";
import { ContactShadow } from "@/factory/wood-texture";
import { useListenTalk } from "@/lib/listening/stage-store";
import { usePlay } from "@/stages/play-store";
import { risaLook } from "@/stages/ses/ses-people";
import { OKUDA } from "@/stages/stage2/miseru-office-parts";
import { Chibi } from "@/three/Chibi";
import type { V3 } from "@/three/layout";

/**
 * 朝礼で、ヘンディさんの となりに 立つ 人（りささん・奥田さん）。
 * 聞く 練習（docs/design/16_社長の話.md §12）で 声が する 人は、3D の 中にも いる。カメラは listen-spots.ts の CHOREI。
 */
type Who = "risa" | "okuda";
const AT: Record<Who, { pos: V3; yaw: number }> = {
  risa: { pos: [-1.7, 0, 1.75], yaw: 0.1 },
  okuda: { pos: [-3.5, 0, 1.75], yaw: 0.5 },
};
/** ステージ:場面 → 立つ 人。 */
const CHOREI: Readonly<Record<string, readonly Who[]>> = {
  "stage3:s01-haizoku": ["risa"],
  "ticket:t01-chorei": ["okuda"],
  "shitsumon:s01-kankyo": ["risa"],
  "sekkei:s01-hyo": ["risa"],
  "review:r03-read": ["okuda", "risa"],
  "test:s01-koumoku": ["okuda", "risa"],
  // 会議が 今日に なって、資料を たのみに 来る
  "mittsu:s04-kawari": ["risa"],
};
const LOOK: Record<Who, () => AvatarConfig> = { risa: risaLook, okuda: () => OKUDA };

export function ChoreiPeople() {
  const at = usePlay((s) => `${s.stageId}:${s.sectionId}`);
  return (
    <Suspense fallback={null}>
      {(CHOREI[at] ?? []).map((who) => (
        <Standing key={who} who={who} />
      ))}
    </Suspense>
  );
}

function Standing({ who }: { who: Who }) {
  const said = usePlay((s) => s.line?.who === who);
  const heard = useListenTalk(who);
  const look = useMemo(() => ({ ...LOOK[who](), bag: false }), [who]);
  const { pos, yaw } = AT[who];
  return (
    <group position={pos} rotation={[0, yaw, 0]}>
      <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.52} />
      <Chibi
        config={look}
        motion={said || heard ? "talking" : "idle"}
        expression="happy"
        phase={who === "okuda" ? 0.6 : 0}
      />
    </group>
  );
}
