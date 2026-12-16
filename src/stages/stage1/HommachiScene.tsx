import { RailSetting } from "@/stages/travel-art/rail";
import { useMemo } from "react";
import placesJson from "@content/places.json";
import type { PlacesFile } from "@/content/schema";
import { box, FLAT, merge, stairs } from "@/factory/kit";
import {
  HangingSign,
  PlatformSlab,
  StationNameBoard,
  TrainExterior,
} from "@/factory/station-parts";
import { LINE } from "@/factory/signs";
import { t } from "@/lib/t";
import { Prop } from "@/factory/props";
import { JpProp } from "@/factory/jp-props";
import { NeonMallAd } from "@/factory/neon-mall";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Crowd, Walkers } from "@/three/Crowd";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";

const PLACES = placesJson as PlacesFile;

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
        stairs(10, 2.4, 0.24, 0.32, "#c9cdd3", { pos: [-2.2, 0, -16.5] }),
        stairs(10, 2.4, 0.24, 0.32, "#c9cdd3", { pos: [2.2, 0, -16.5] }),
        stairs(10, 2.6, 0.24, 0.32, "#c9cdd3", { pos: [0, 0, 17.0], rot: [0, Math.PI, 0] }),
        box(0.2, 3.4, 4, "#e3e6ea", { pos: [0, 1.7, -18.5] }),
      ]),
    [night],
  );

  return (
    <>
      <RailSetting kind="transfer" night={night} />
      <Lights preset={night ? "night" : "underground"} />
      <color attach="background" args={[night ? "#8f98aa" : "#cfd6df"]} />
      <PlatformSlab
        width={8}
        length={44}
        tracks={["right"]}
        lineColor={LINE[lineId]?.color}
        pillars={[-8, 0, 8].flatMap((z) => [
          [-2.55, z] as [number, number],
          [2.55, z] as [number, number],
        ])}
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
      <WalkSurface size={[8, 44]} />
      <group position={[5.6, -1.1, 0]}>
        <TrainExterior lineId={lineId} cars={3} doorsOpen={0} />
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
            position={[-2.2, 2.9, -13]}
            width={3.6}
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
            position={[2.2, 2.9, -13]}
            width={3.6}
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
            look: { hairStyle: "side", suit: "#4b505a", height: 176, eyes: "calm" },
          },
        ]}
      />
      <Ready />
    </>
  );
}
