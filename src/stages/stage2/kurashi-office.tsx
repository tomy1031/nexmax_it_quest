import { useEffect, useMemo } from "react";
import { DocBoard } from "@/factory/doc-board";
import { box, FLAT, merge } from "@/factory/kit";
import { usePlay } from "@/stages/play-store";
import { KURASHI_KAMI } from "@/stages/stage2/kurashi-shots";
import { Interactable } from "@/three/Interactable";

/**
 * 生活の ステージ（台風・出張・年末調整。docs/design/25_生活のステージ2.md §4）の オフィス。
 * 自分の 机に、その 場面で 読む 資料（content/kurashi.json の docs）を 立てて 出す。画面（KurashiPanel）と 同じ データ。
 *   押せる 物: kami／アップ: kurashi-kami
 */
const DOC: Record<string, string> = {
  "taifu/s03-kaisha": "taifu-oshirase",
};

export function KurashiOfficeParts() {
  const doc = usePlay((s) => DOC[`${s.stageId}/${s.sectionId}`]);
  const waiting = usePlay((s) => s.waitingFor === "click:kami");
  const stand = useMemo(
    () =>
      merge([
        box(0.5, 0.33, 0.014, "#2f3440", { pos: [0, 0.17, -0.012], rot: [-0.3, 0, 0] }),
        box(0.3, 0.012, 0.16, "#8d97a3", { pos: [0, 0.006, -0.03] }),
      ]),
    [],
  );
  useEffect(() => () => stand.dispose(), [stand]);
  if (!doc) return null;
  const [x, y, z] = KURASHI_KAMI;
  return (
    <Interactable id="kami" approach={[x, 1.6]} marker={[x, y + 0.52, z]} disabled={!waiting}>
      <group position={KURASHI_KAMI}>
        <mesh geometry={stand} material={FLAT} />
        <DocBoard
          id={doc}
          width={0.48}
          height={0.31}
          ppm={1500}
          position={[0, 0.17, 0]}
          rotation={[-0.3, 0, 0]}
          emissive
        />
      </group>
    </Interactable>
  );
}
