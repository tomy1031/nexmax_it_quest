import { RailSetting } from "@/stages/travel-art/rail";
import { useMemo } from "react";
import placesJson from "@content/places.json";
import type { PlacesFile } from "@/content/schema";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { box, FLAT, merge, stairs } from "@/factory/kit";
import {
  HangingSign,
  PlatformSlab,
  StationNameBoard,
  TrainExterior,
} from "@/factory/station-parts";
import { LINE } from "@/factory/signs";
import { StationLights } from "@/factory/station-finish";
import { t } from "@/lib/t";
import { Prop } from "@/factory/props";
import { JpProp } from "@/factory/jp-props";
import { NeonMallAd } from "@/factory/neon-mall";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Crowd, Walkers } from "@/three/Crowd";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";

const PLACES = placesJson as PlacesFile;
/** のりかえの 階段の 上に 見える 地下通路。 */
const STAIR_TOPS: ArtItem[] = [-2.2, 2.2].map((x) => ({
  at: [x, 2.62, -19.74],
  size: [2.4, 1.8],
}));

/**
 * 本町（御堂筋線のホーム）。中央線へののりかえ口・四つ橋線へののりかえ口・出口の3つから、看板を見て選ぶ
 * （ここは矢印もヒントも少なめの「本番」。Fable 5.2 のレビュー）。
 * night（帰りの 電車）は、中央線の ホームに 着いて、御堂筋線へ のりかえる。看板は 御堂筋線・四つ橋線・出口。
 * 人を 少なく し、あかりを 夜に する。合図の 名前は stairs-M・stairs-Y・exit。
 */
export function HommachiScene({ night = false }: { night?: boolean }) {
  useSceneLayout({
    anchors: { "train-door": { pos: [2.4, 0, 4], yaw: Math.PI } },
    walk: [{ minX: -3.5, maxX: 3.5, minZ: -19, maxZ: 19 }],
    // のりかえ口の 2つの 看板の 間（ヒントの 2段目「上の 看板を 見ましょう」の こはく色の 矢印が ここを 指す）
    shots: { signs: { pos: [0, 1.7, -6], look: [0, 1.9, -13], fov: 50 } },
    triggers: [],
    camera: { mode: "follow", distance: 4.6, height: 2.6 },
    bounds: { minX: -3.7, maxX: 3.7, minZ: -21.5, maxZ: 21.5, maxY: 3.3 },
    showPlayer: true,
  });

  // 左の のりかえ口: 朝は 中央線（stairs-C）、夜は 御堂筋線（stairs-M）
  const [signC, signY, exit] = [night ? "stairs-M" : "stairs-C", "stairs-Y", "exit"].map((id) =>
    PLACES.transfer.find((s) => s.id === id)!,
  );
  const lineId = night ? "C" : "M";
  const geo = useMemo(
    () =>
      merge([
        // 行き先を教えず、左右の案内板と階段の色だけを対応させる。
        ...(
          [
            [-2.2, night ? LINE.M?.color : LINE.C?.color],
            [2.2, LINE.Y?.color],
          ] as const
        ).flatMap(([x, color]) => [
          box(1.39, 0.006, 0.09, color ?? "#7c8797", { pos: [x, 0.012, -15.3] }),
          ...[-1, 1].map((side) =>
            box(0.068, 0.006, 2.57, color ?? "#7c8797", { pos: [x + side * 0.69, 0.012, -13.97] }),
          ),
        ]),
        ...[-2.2, 2.2].flatMap((x) => [
          stairs(10, 2.4, 0.24, 0.32, "#e6dac6", { pos: [x, 0, -16.5] }),
          ...Array.from({ length: 10 }, (_, i) =>
            box(2.4, 0.012, 0.05, "#ffcf4a", {
              pos: [x, 0.24 * (i + 1) + 0.004, -16.53 - i * 0.32],
            }),
          ),
          // 手すりと、外がわの かべ・上の はり
          ...[-1, 1].map((s) =>
            box(0.06, 0.06, 4.1, "#cf9f6c", {
              pos: [x + s * 1.12, 2.1, -18.1],
              rot: [Math.atan2(2.4, 3.2), 0, 0],
            }),
          ),
          box(0.16, 3.5, 3.6, "#fff6e6", { pos: [x * 1.59, 1.75, -18.3], surf: "tile" }),
          box(2.5, 0.16, 0.2, "#cf9f6c", { pos: [x, 3.36, -16.5] }),
        ]),
        stairs(10, 2.6, 0.24, 0.32, "#e6dac6", { pos: [0, 0, 17.0], rot: [0, Math.PI, 0] }),
        box(0.2, 3.5, 4, "#fff6e6", { pos: [0, 1.75, -18.5], surf: "tile" }),
      ]),
    [night],
  );

  return (
    <>
      <RailSetting kind="transfer" night={night} />
      <StationLights night={night} />
      <color attach="background" args={[night ? "#d8c4a8" : "#f3ebdd"]} />
      <PlatformSlab
        width={8}
        length={44}
        tracks={["right"]}
        lineColor={LINE[lineId]?.color}
        night={night}
        beams={night ? [-13, 13, -2] : [-13, 13]}
        // 右の おくの 柱は、のりかえの 看板（z=-13）の うしろに する（字を かくさない）
        pillars={[
          [-2.55, -8],
          [2.55, -14.6],
          [-2.55, 0],
          [2.55, 0],
          [-2.55, 8],
          [2.55, 8],
        ]}
      />
      {/*
        夜（帰りの 通勤）: 左の かべの、ネオンモールの 光る 広告（So さん 2026-12-13）。
        駅名の 看板（z=-3）と 柱（z=-8）の あいだ。ここは もともと ポスターが 無い。のりかえ口の 看板の カメラ（z=-6 から おく）には 入らない
      */}
      {night && <NeonMallAd position={[-4.03, 1.45, -5.85]} rotationY={Math.PI / 2} />}
      <JpProp url="station/bench" position={[-1.4, 0, 4]} rotationY={Math.PI / 2} />
      <Prop url="station/extinguisher" position={[2.55, 0, 0.4]} />
      <Prop url="station/lockers" position={[-3.65, 0, 11]} rotationY={Math.PI / 2} />
      <Prop url="station/lockers" position={[-3.65, 0, 12]} rotationY={Math.PI / 2} />
      <mesh geometry={geo} material={FLAT} />
      {/* のりかえの 階段の 上に 続く 地下通路 */}
      <ArtQuads name="passage-view" items={STAIR_TOPS} />
      <WalkSurface size={[8, 44]} />
      <group position={[5.6, -1.1, 0]}>
        <TrainExterior lineId={lineId} cars={3} doorsOpen={0} night={night} />
      </group>
      <StationNameBoard
        position={[-3.8, 1.6, -3]}
        rotationY={Math.PI / 2}
        station="hommachi"
        line={lineId}
        prev={night ? "awaza" : "shinsaibashi"}
        next={night ? "sakaisujihommachi" : "yodoyabashi"}
      />

      {signC && (
        <Interactable id={signC.id} approach={[-2.2, -14.6]} marker={[-2.2, 1.8, -16]}>
          <HangingSign
            position={[-1.75, 2.9, -13]}
            width={3}
            spec={{
              lines: signC.lines,
              text: signC.text,
              en: signC.en,
              arrow: signC.arrow,
              tone: signC.tone,
            }}
          />
          <mesh position={[-2.2, 1.2, -16.5]}>
            <boxGeometry args={[2.4, 2.4, 3.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
      {signY && (
        <Interactable id="stairs-Y" approach={[2.2, -14.6]} marker={[2.2, 1.8, -16]}>
          <HangingSign
            position={[1.52, 2.9, -13]}
            width={3}
            spec={{
              lines: signY.lines,
              text: signY.text,
              en: signY.en,
              arrow: signY.arrow,
              tone: signY.tone,
            }}
          />
          <mesh position={[2.2, 1.2, -16.5]}>
            <boxGeometry args={[2.4, 2.4, 3.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
      {exit && (
        <Interactable id="exit" approach={[0, 14.6]} marker={[0, 1.8, 16]}>
          <HangingSign
            position={[0, 2.9, 13]}
            rotationY={Math.PI}
            width={3}
            spec={{
              lines: exit.lines,
              text: exit.text,
              en: exit.en,
              arrow: exit.arrow,
              tone: exit.tone,
              number: exit.number,
            }}
          />
          <mesh position={[0, 1.2, 16.5]}>
            <boxGeometry args={[2.6, 2.4, 3.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
      {/* 夜は、看板の 字（のりかえ）を 押すと ことばの カード（docs/design/08_ランチと飲み会.md §3-6） */}
      {night && (
        <>
          {/* ホームの まん中の「のりかえ」の 案内（向こうの のりかえ口へ）。押せる 看板とは 別に 置く */}
          <HangingSign
            position={[0, 2.9, -2]}
            width={2.6}
            spec={{
              lines: ["M", "Y"],
              text: t("sign.transfer"),
              en: "Transfer",
              arrow: "up",
              tone: "navy",
            }}
          />
          <WordSpot word="norikae" position={[0, 2.9, -1.95]} size={[2.6, 0.5]} />
        </>
      )}
      {night ? (
        <Crowd
          people={[
            { pos: [1.2, 0, -9], yaw: Math.PI, casual: true },
            { pos: [2.2, 0, -4], yaw: Math.PI / 2, holding: "briefcase" },
          ]}
        />
      ) : (
        <Crowd
          people={[
            { pos: [-1.5, 0, -6], yaw: Math.PI },
            { pos: [1.2, 0, -9], yaw: Math.PI, casual: true },
            { pos: [-0.6, 0, 6], yaw: 0 },
            { pos: [2.6, 0, 9.4], yaw: -Math.PI / 2, casual: true },
            { pos: [2.2, 0, -4], yaw: Math.PI / 2 },
          ]}
        />
      )}
      <Walkers
        people={[
          { from: [0.6, -14], to: [0.6, 14], speed: 1.0, at: 0.6 },
          {
            // ベンチ（x=-1.4）に めりこまないよう
            from: [-0.75, 12],
            to: [-0.75, -12],
            speed: 0.85,
            at: 0.2,
            look: {
              figure: "m",
              hairStyle: "side",
              suit: "#4b505a",
              suitNeck: "tie",
              height: 176,
              eyes: "calm",
            },
          },
        ]}
      />
      <Ready />
    </>
  );
}
