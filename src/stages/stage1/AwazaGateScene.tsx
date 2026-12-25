import { RailSetting } from "@/stages/travel-art/rail";
import { useEffect, useMemo, useState } from "react";
import { t } from "@/lib/t";
import { playSfx } from "@/lib/audio";
import { onFx } from "@/stages/events";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { block, box, FLAT, merge } from "@/factory/kit";
import { GateRow, Hall, HangingSign } from "@/factory/station-parts";
import { LINE, STATION } from "@/factory/signs";
import { Prop } from "@/factory/props";
import { JpProp } from "@/factory/jp-props";
import { useSettings } from "@/lib/store";
import { PosterRow } from "@/factory/subway-parts";
import { ChienPhone, ChienPoster, WetGround } from "@/factory/rain-parts";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Crowd, Walkers } from "@/three/Crowd";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Rect } from "@/three/layout";
import { cameraAim, walkTo } from "@/three/player";
import ameJson from "@content/stages/ame.json";

/**
 * 阿波座駅の 改札（雨の 朝。docs/design/01_ステージ1.md の「雨の 朝」）。
 * ホームから 上がって きた 改札の 中（z>0）に 立ち、改札の 右の かべの ポスター（遅延証明書）を 押すと、
 * スマホの 画面に 遅延証明書が 出る（fx cert-show。カメラは cert）。改札を 押すと 外へ 出る（fx gate-pass）。
 *
 * 座標: 改札の 線は z=0（改札機は x=-1.9〜1.9）。改札の 中が z>0、外（出口の 方）が z<0。
 * 大阪メトロは 駅で 紙の 遅延証明書を 出して いない（2021年12月から。ホームページに 出す）ので、
 * ここでは「ホームページで 見られます」の ポスターと スマホの 画面に した（docs/research/日本の生活.md）。
 */

const PAID: Rect = { minX: -7.3, maxX: 7.3, minZ: 0.9, maxZ: 7.2 };
/** 改札の まん中の 通り道（改札を 通る ときだけ 歩ける）。 */
const GATE_LANE: Rect = { minX: 0.15, maxX: 0.8, minZ: -1.2, maxZ: 1.2 };
const UNPAID: Rect = { minX: -7.3, maxX: 7.3, minZ: -7.2, maxZ: -0.9 };
/** 出口の 階段の 上に 見える 地上。 */
const EXIT_LIGHT: ArtItem[] = [{ at: [-4.5, 2.12, -7.9], size: [3.24, 2.16] }];
const POSTER: [number, number, number] = [3.5, 1.5, 0.15];
const PHONE: [number, number, number] = [2.45, 1.5, 0.45];
/** スマホの 画面に 出す 日（雨の 朝の 日。月/日）。 */
const DATE = (() => {
  const [m, d] = ((ameJson as { day?: string }).day ?? "04-10").split("-").map(Number);
  return `${m}/${d}`;
})();

export function AwazaGateScene() {
  useSceneLayout({
    anchors: {
      stairs: { pos: [-0.8, 0, 3.4], yaw: Math.PI },
    },
    walk: [PAID],
    shots: {
      // スマホの 画面が セリフの 枠に かからない よう、少し 下を 見る（画面は 上の 方に 出る）
      cert: { pos: [PHONE[0], 1.5, 2.15], look: [PHONE[0], 1.3, PHONE[2]], fov: 46 },
    },
    triggers: [],
    camera: { mode: "follow", distance: 4.2, height: 2.5 },
    bounds: { minX: -7.6, maxX: 7.6, minZ: -7.6, maxZ: 7.6, maxY: 3.1 },
    showPlayer: true,
  });

  const [shown, setShown] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const low = useSettings((st) => st.quality) === "low";

  useEffect(
    () =>
      onFx((id) => {
        if (id === "cert-show") {
          setShown(true);
          playSfx("ok");
        }
        if (id === "gate-pass") {
          setGateOpen(true);
          playSfx("pi");
          useLayout.setState({ walk: [GATE_LANE, UNPAID, PAID] });
          walkTo(0.48, -2.4, () => useLayout.setState({ walk: [UNPAID] }));
          // 外へ 出たら、出口の 方（-z）を 向く
          cameraAim.yaw = Math.PI;
        }
      }),
    [],
  );

  const walls = useMemo(
    () =>
      merge([
        // 出口の階段の段鼻と、改札に並ぶための短いレーン。
        ...Array.from({ length: 6 }, (_, i) =>
          box(3.12, 0.008, 0.052, "#ffd779", {
            pos: [-4.5, 0.18 * (i + 1) + 0.005, -5.47 - i * 0.34],
          }),
        ),
        ...[-1.44, -0.48, 0.48, 1.44].flatMap((x) =>
          [-1, 1].map((side) =>
            box(0.055, 0.008, 1.4, LINE.C?.color ?? "#317d65", {
              pos: [x + side * 0.345, 0.018, 1.8],
            }),
          ),
        ),
        // 改札の 線の かべ（左は ひくい。右は 駅の 事務室の 高い かべ。ポスターを はる）
        block(5.9, 1.1, 0.25, "#efe6d6", { pos: [-4.95, 0, 0] }),
        block(5.9, 3.4, 0.25, "#fffbf4", { pos: [4.95, 0, 0], surf: "plaster" }),
        // 出口への 階段（おくの かべの 前。見た目だけ）
        ...Array.from({ length: 6 }, (_, i) =>
          block(3.2, 0.18 * (i + 1), 0.34, i % 2 ? "#ddd0ba" : "#e6dac6", {
            pos: [-4.5, 0, -5.6 - i * 0.34],
          }),
        ),
        // 地上の 光が 見える 出口の わくと 手すり
        ...[-1, 1].flatMap((s) => [
          box(0.14, 3.3, 0.2, "#cf9f6c", { pos: [-4.5 + s * 1.67, 1.65, -7.82] }),
          box(0.06, 0.06, 2.3, "#cf9f6c", {
            pos: [-4.5 + s * 1.55, 1.42, -6.55],
            rot: [Math.atan2(1.08, 2.04), 0, 0],
          }),
          box(0.06, 0.95, 0.06, "#e9e2d6", { pos: [-4.5 + s * 1.55, 0.5, -5.5] }),
        ]),
        box(3.48, 0.16, 0.2, "#cf9f6c", { pos: [-4.5, 3.22, -7.82] }),
      ]),
    [],
  );

  const station = `${STATION.awaza?.name ?? ""}${t("sign.station")}`;

  return (
    <>
      <RailSetting kind="awaza" />
      <Lights preset="underground" />
      <color attach="background" args={["#f3ebdd"]} />
      <Hall
        width={16}
        depth={16}
        band={LINE.C?.color ?? "#019a66"}
        pillars={[
          [-4, 3.2],
          [4, 4.6],
          [-4, -3.2],
        ]}
      />
      <mesh geometry={walls} material={FLAT} />
      <ArtQuads name="exit-daylight" items={EXIT_LIGHT} />
      <WalkSurface size={[16, 10]} />
      {/* 外から 入って くる 人の ぬれた 傘で、出口の 方の 床が ぬれて いる */}
      <WetGround size={[15, 6.6]} center={[0, -4.4]} puddles={[[-1.6, -4.6, 0.35]]} />

      <PosterRow
        kinds={["manner", 0, "rush"]}
        x={-7.97}
        zs={[1.6, 3.4, 5.2]}
        rotationY={Math.PI / 2}
      />
      <PosterRow kinds={[2, "cafe", 5]} x={7.97} zs={[1.8, 3.6, 5.4]} rotationY={-Math.PI / 2} />
      <Prop url="station/extinguisher" position={[-7.5, 0, 6.6]} />
      {/* 改札の 外（出口の 方）の かべに、町の 案内の 地図板（日本の 3D 素材。画質「軽い」では 置かない） */}
      {!low && <JpProp url="station/map-board" position={[4.6, 0, -7.75]} />}

      {/* 改札の 上の 駅の 名前と、外の 出口の 看板（出口の 番号は 書かない） */}
      <HangingSign
        position={[0, 2.85, 0.4]}
        width={3.2}
        height={0.46}
        spec={{ lines: ["C"], text: station, en: "Awaza Station", tone: "navy" }}
      />
      <HangingSign
        position={[-2.88, 2.85, -3.4]}
        width={1.5}
        height={0.42}
        spec={{ lines: [], text: t("sign.exit"), en: "Exit", arrow: "left", tone: "yellow" }}
      />

      <Interactable id="gate" approach={[0.48, 1.3]} marker={[0.48, 1.55, 0]}>
        <GateRow position={[0, 0, 0]} open={gateOpen} />
      </Interactable>

      <Interactable
        id="chien-poster"
        approach={[POSTER[0], 1.5]}
        marker={[POSTER[0], 2.45, POSTER[2] + 0.05]}
        disabled={shown}
      >
        <ChienPoster position={POSTER} />
      </Interactable>
      {/* ポスターを 見た あとは、題の 字を 押すと ことばの カードが 出る */}
      {shown && (
        <WordSpot
          word="chien-shomeisho"
          position={[POSTER[0], POSTER[1] + 0.53, POSTER[2] + 0.04]}
          size={[0.8, 0.2]}
        />
      )}
      {shown && (
        <>
          <ChienPhone position={PHONE} date={DATE} />
          <WhySpot
            why="chien-web"
            position={[PHONE[0], PHONE[1], PHONE[2] + 0.03]}
            size={[0.46, 0.86, 0.06]}
            markerUp={0.08}
          />
        </>
      )}

      <Crowd
        people={[
          { pos: [-5.6, 0, 2.2], yaw: 2.4, holding: "phone" },
          { pos: [5.8, 0, 5.4], yaw: -2.2 },
        ]}
      />
      <Walkers
        people={[
          { from: [-6.5, -1.6], to: [6.5, -1.6], speed: 1.1, at: 0.3 },
          { from: [6.2, -4.2], to: [-2.2, -4.2], speed: 1.0, at: 0.7, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}
