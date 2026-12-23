import { Suspense, useEffect, useMemo } from "react";
import { DocBoard } from "@/factory/doc-board";
import { block, box, FLAT, merge } from "@/factory/kit";
import { usePlay } from "@/stages/play-store";
import { lookOf } from "@/stages/stage2/compe-parts";
import { KURASHI_KAMI, KURASHI_RISA } from "@/stages/stage2/kurashi-shots";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";
import { WhySpot } from "@/three/WhySpot";

/**
 * 生活の ステージ（台風・出張・年末調整。docs/design/25_生活のステージ2.md §4）の オフィス。
 * 自分の 机に、その 場面で 読む 資料（content/kurashi.json の docs）を 立てて 出す。画面（KurashiPanel）と 同じ データ。
 *   押せる 物: kami／アップ: kurashi-kami
 */
const MIYAGE = [KURASHI_KAMI[0], KURASHI_KAMI[1], KURASHI_KAMI[2] + 0.13] as const;
const RISA = lookOf("risa");
const DOC: Record<string, string> = {
  "taifu/s03-kaisha": "taifu-oshirase",
  "shucho/s01-yoyaku": "shucho-yotei",
  "nenmatsu/s01-oshirase": "nenmatsu-tegami",
  "nenmatsu/s03-meisai": "nenmatsu-meisai",
  "nenmatsu/s04-gensen": "nenmatsu-gensen",
};
/** りささんが 自分の 机の 横に 立つ 場面。 */
const RISA_AT = new Set(["shucho/s05-miyage", "nenmatsu/s01-oshirase", "nenmatsu/s04-gensen"]);
/** 机に おみやげの 箱を 置く 場面。 */
const MIYAGE_AT = "shucho/s05-miyage";

export function KurashiOfficeParts() {
  const at = usePlay((s) => `${s.stageId}/${s.sectionId}`);
  return (
    <>
      {DOC[at] && (
        <KurashiKami doc={DOC[at]} pos={KURASHI_KAMI} approach={[KURASHI_KAMI[0], 1.6]} />
      )}
      {at === "nenmatsu/s01-oshirase" && (
        <WhySpot why="nenmatsu-naze" position={[2.72, 1.55, -4.85]} size={[0.4, 0.55, 0.1]} />
      )}
      {RISA_AT.has(at) && <Risa />}
      {at === MIYAGE_AT && <Miyage />}
    </>
  );
}

function Risa() {
  const talking = usePlay((s) => s.line?.who === "risa");
  return (
    <group position={KURASHI_RISA} rotation={[0, 0.25, 0]}>
      <Suspense fallback={null}>
        <Chibi config={RISA} motion={talking ? "talking" : "idle"} expression="happy" />
      </Suspense>
    </group>
  );
}

/** お菓子の 箱（1つずつ ふくろに 入って いる）。 */
function Miyage() {
  const geo = useMemo(
    () =>
      merge([
        block(0.34, 0.05, 0.24, "#f3e7cf"),
        block(0.34, 0.02, 0.24, "#b5473c", { pos: [0, 0.03, -0.27], rot: [-1.15, 0, 0] }),
        ...[-0.11, 0, 0.11].flatMap((x, i) =>
          [-0.06, 0.05].map((z, k) =>
            block(0.085, 0.03, 0.085, (i + k) % 2 ? "#f2c14e" : "#e98b7a", { pos: [x, 0.05, z] }),
          ),
        ),
      ]),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} position={MIYAGE} raycast={() => null} />;
}

/** 立てて ある 資料（会社の 机・家の テーブル）。押せる 物は kami。 */
export function KurashiKami({
  doc,
  pos,
  approach,
  yaw = 0,
}: {
  doc: string;
  pos: V3;
  approach: [number, number];
  yaw?: number;
}) {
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
  const [x, y, z] = pos;
  return (
    <Interactable id="kami" approach={approach} marker={[x, y + 0.52, z]} disabled={!waiting}>
      <group position={pos} rotation={[0, yaw, 0]}>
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
