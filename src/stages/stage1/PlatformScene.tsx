import { RailSetting } from "@/stages/travel-art/rail";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import placesJson from "@content/places.json";
import type { PlacesFile } from "@/content/schema";
import { t } from "@/lib/t";
import { playSfx } from "@/lib/audio";
import { onFx, questEvents } from "@/stages/events";
import { block, box, cyl, FLAT, merge, stairs } from "@/factory/kit";
import {
  HangingSign,
  LedBoard,
  NoteBoard,
  PlatformSlab,
  StationNameBoard,
  TrainExterior,
} from "@/factory/station-parts";
import { Prop } from "@/factory/props";
import { JpMany, JpProp } from "@/factory/jp-props";
import { useSettings } from "@/lib/store";
import { LINE } from "@/factory/signs";
import { Escalator, WomenOnlyFloor, WomenOnlySign } from "@/factory/why-parts";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { Halos, type Halo } from "@/factory/atmosphere";
import { StationLights } from "@/factory/station-finish";
import { DelayTicker } from "@/factory/rain-parts";
import { NeonMallAd } from "@/factory/neon-mall";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Crowd, npcLook, Walkers, type NpcSpec } from "@/three/Crowd";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { placePlayer, player } from "@/three/player";
import { useLayout } from "@/three/layout";

const PLACES = placesJson as PlacesFile;
/** ホームの ベンチ（日本の 3D 素材。3人がけ）。 */
const BENCHES = [
  { p: [-1.5, 0, -6] as [number, number, number], r: Math.PI / 2 },
  { p: [1.5, 0, -14] as [number, number, number], r: -Math.PI / 2 },
  { p: [-1.5, 0, -14] as [number, number, number], r: Math.PI / 2 },
];
/** 分別の ごみ箱と、前の 面の 絵の 札（びんと かん・ペットボトル）。 */
const RECYCLE: [number, number, number][] = [
  [0.9, 0, 9.6],
  [-1.6, 0, -16.1],
];
const RECYCLE_LABELS: ArtItem[] = RECYCLE.map(([x, , z]) => ({
  at: [x, 0.4, z + 0.2],
  size: [0.28, 0.42],
}));
/** ガラスの 待合室（ホームの おくの はし。柱 x=±2.55 の あいだ）。 */
const WAITING_ROOM: [number, number, number] = [0, 0, -18.6];
/** 方面の 看板の 高さ（うしろの 電光掲示板に かぶらない）。 */
const SIGN_Y = 3.13;
/** 看板と 電光掲示板を つる はり（z）。 */
const SIGN_BEAMS = [6, 4, -9.3, -12, 20.4];
const WIDTH = 8;
const LENGTH = 44;
/** 電車の 前の 明かり（電車の 中の 座標。前の はしは z=30）。 */
const HEADLIGHTS: Halo[] = [-0.82, 0.82].map((x) => [x, 1.5, 30.1, 1.15]);
const TRACK_X = WIDTH / 2 + 1.6;
/** 上りの エスカレーター（階段の 左。下の はしが ここ。+z の 方へ 上る）。 */
const ESCALATOR: [number, number, number] = [-2.25, 0, 19.3];
/** エスカレーターで 右に 立って いる 人（大阪の 立ち方。上る 向きの 右＝-x がわ）。 */
const RIDERS = [
  { z: 1.2, look: npcLook(3, "suit") },
  { z: 2.4, look: npcLook(8, "casual") },
];
/** 女性専用車両の 札（御堂筋線の ホームだけ）。 */
const WOMEN_ONLY: [number, number, number] = [2.2, 2.75, -9.3];
/** 夜の ホーム（帰りの 電車）の 電光掲示板に 置く ことばの 印（docs/design/08_ランチと飲み会.md §3-6）。 */
const NIGHT_WORD: Record<string, string> = {
  "awaza-night": "ikisaki",
  "hommachi-midosuji-night": "saishu",
  "hommachi-midosuji-last": "saishu",
  "tennoji-night": "shuden",
};
/**
 * 夜の ホーム（帰りの 通勤）の 線路の 向こうの かべの、ネオンモールの 光る 広告（So さん 2026-12-13。docs/design/14_地球儀の配置.md）。
 * 左の かべ（線路が 2本なら 線路の 向こう、着いた ホームなら ホームの すぐ 横）の ポスター 1まいの 所に 置く。
 * 看板・電光掲示板・押せる 物・カメラの 決まった 向きと 重ならない 所。柱の かげに ならない 所。
 */
function neonAdZ(arrival: boolean): number {
  // 着いた ホーム（天王寺）: 柱（z=-10・-18）の あいだ。2本の ホーム: 階段から 歩き出して 左前に 見える 所
  return arrival ? -13.8 : 7.2;
}
/** 夜の ホームの 人（朝より ずっと 少ない。電車を 待つ 人が 3人だけ）。 */
const NIGHT_PEOPLE: NpcSpec[] = [
  { pos: [-2.4, 0, -3], yaw: -Math.PI / 2, holding: "phone" },
  { pos: [-2.4, 0, -9], yaw: -Math.PI / 2, casual: true },
  { pos: [2.4, 0, -12.6], yaw: Math.PI / 2, holding: "briefcase" },
];

/** 電車が おくれて いる 朝の ホーム（雨の 朝）に 足す 人（電車を 待つ 人が ふえる。ぬれた 傘を 持つ 人も）。 */
const DELAY_PEOPLE: NpcSpec[] = [
  { pos: [-2.4, 0, -1.2], yaw: -Math.PI / 2, holding: "phone" },
  { pos: [-2.4, 0, -10.4], yaw: -Math.PI / 2 },
  { pos: [2.4, 0, -8.2], yaw: Math.PI / 2, holding: "phone" },
  { pos: [2.4, 0, 0.2], yaw: Math.PI / 2 },
  { pos: [1.1, 0, -3.4], yaw: 2.6, casual: true },
];

/** 雨の 朝の 人が 持つ、たたんだ 傘（人の 横に 立てる。まとめて 1つの 形）。 */
function foldedUmbrellas(): THREE.BufferGeometry {
  const colors = ["#e8755f", "#4f9fc4", "#f2c14e", "#5fae8c", "#8f7fd0"];
  return merge(
    DELAY_PEOPLE.flatMap(({ pos: [x, , z], yaw = 0 }, i) => {
      const at = (y: number): [number, number, number] => [
        x + Math.cos(yaw) * 0.36,
        y,
        z - Math.sin(yaw) * 0.36,
      ];
      return [
        cyl(0.055, 0.44, colors[i % colors.length]!, { pos: at(0.34) }, 8),
        cyl(0.062, 0.03, "#fffaf0", { pos: at(0.46) }, 8),
        cyl(0.012, 0.7, "#fffaf0", { pos: at(0.4) }, 6),
        box(0.035, 0.12, 0.035, "#a9764b", { pos: at(0.74), round: 0.014 }),
      ];
    }),
  );
}

/**
 * 島式のホーム（左右に線路）。看板と電光掲示板の中身は content/places.json。
 * 「trains-arrive」で両方の電車が入ってきてドアが開く。電車をクリックすると、その電車に乗る（台本が正解かどうかを決める）。
 * 「board」「board-wrong」で乗って、ドアが閉まって出ていく。
 */
export function PlatformScene({ placeId }: { placeId: string }) {
  const place = PLACES.platforms.find((p) => p.id === placeId)!;
  const arrival = placeId === "awaza" || place.arrival === true;
  const night = place.night === true;
  // 雨の 朝: 電光掲示板の 下に 遅延の 字（docs/design/01_ステージ1.md の「雨の 朝」）
  const delay = place.delay;

  useSceneLayout({
    anchors: {
      stairs: { pos: [0, 0, 15], yaw: Math.PI },
      // 着いたとき（阿波座）は、案内の看板の下にカメラが入らないよう、前の方のドアから降りる
      "train-door": { pos: [2.4, 0, arrival ? -6 : 2], yaw: Math.PI },
    },
    walk: [
      {
        minX: -WIDTH / 2 + 0.5,
        maxX: WIDTH / 2 - 0.5,
        minZ: -LENGTH / 2 + 2,
        maxZ: LENGTH / 2 - 3,
      },
    ],
    shots: {
      // 手前の 方面の 看板で 電光掲示板の 上が かくれない 高さから 見る
      "led-boards": { pos: [0, 1.62, 9.5], look: [0, 2.5, 4], fov: 42 },
      "station-name": { pos: [1.2, 1.7, -3], look: [TRACK_X + 1.85, 1.5, -6], fov: 50 },
    },
    triggers: [],
    camera: { mode: "follow", distance: 4.6, height: 2.5 },
    bounds: { minX: -3.7, maxX: 3.7, minZ: -21.5, maxZ: 21.5, maxY: 3.3 },
    showPlayer: true,
  });

  const [trainsIn, setTrainsIn] = useState(arrival);
  const [boarded, setBoarded] = useState<"left" | "right" | null>(null);
  // 乗らずに 電車を 見送る（夜の 本町。走って 乗らない）。round が 進むと、次の 電車が 来て、電光掲示板も 1つ 進む
  const [leaving, setLeaving] = useState(false);
  const [round, setRound] = useState(0);
  const lastClicked = useRef<"left" | "right">("right");

  // どちらの電車をクリックしたか（台本より先に、合図そのものを見る）
  useEffect(
    () =>
      questEvents.on((name) => {
        const m = /^click:train-(\d)$/.exec(name);
        const tr = m ? place.tracks.find((x) => x.track === Number(m[1])) : undefined;
        if (tr) lastClicked.current = tr.side;
      }),
    [place],
  );

  useEffect(() => {
    const timers: number[] = [];
    let doorChime = 0;
    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms));
    };
    const off = onFx((id) => {
      if (id === "trains-arrive") {
        playSfx("train-in");
        // 電車が 止まって、ドアが 開く ころに 鳴らす
        doorChime = window.setTimeout(() => playSfx("chime"), 5600);
        timers.push(doorChime);
        setTrainsIn(true);
      }
      if (id === "trains-leave") {
        setLeaving(true);
        later(() => {
          setTrainsIn(false);
          setLeaving(false);
          setRound((r) => r + 1);
        }, 3200);
      }
      if (id === "board" || id === "board-wrong") {
        window.clearTimeout(doorChime);
        const side = lastClicked.current;
        const x = side === "left" ? -TRACK_X : TRACK_X;
        placePlayer(x, player.pos.z, side === "left" ? -Math.PI / 2 : Math.PI / 2);
        useLayout.setState({ showPlayer: false });
        later(() => setBoarded(side), 600);
      }
    });
    return () => {
      off();
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  const [led1, led2] = [
    place.tracks.find((tr) => tr.side === "left"),
    place.tracks.find((tr) => tr.side === "right"),
  ];
  // 見送った 電車の 分だけ、電光掲示板を 先へ 進める（朝は round が 0 の まま）
  const ledRows = (tr: NonNullable<typeof led1>) =>
    tr.led.slice(round, round + 2).map((r) => ({ ...r, track: String(tr.track) }));
  const nightWord = NIGHT_WORD[placeId];
  const low = useSettings((st) => st.quality) === "low";

  return (
    <>
      <RailSetting
        kind="platform"
        wet={Boolean(delay)}
        night={night}
        arrival={arrival}
        station={place.station}
      />
      <StationLights night={night} />
      <color attach="background" args={[night ? "#d8c4a8" : "#f3ebdd"]} />
      <PlatformSlab
        width={WIDTH}
        length={LENGTH}
        tracks={arrival ? ["right"] : ["left", "right"]}
        lineColor={LINE[place.line]?.color}
        night={night}
        beams={SIGN_BEAMS}
        posterGap={
          night ? { sx: -1, from: neonAdZ(arrival) - 1.6, to: neonAdZ(arrival) + 1.6 } : undefined
        }
      />
      {night && (
        <NeonMallAd
          position={[arrival ? -WIDTH / 2 - 0.03 : -(TRACK_X + 2.0) + 0.02, 1.45, neonAdZ(arrival)]}
          rotationY={Math.PI / 2}
        />
      )}
      <PlatformEnd lineId={place.line} arrival={arrival} />
      <WalkSurface size={[WIDTH, LENGTH]} />
      {place.tracks.map((tr) => {
        const sx = tr.side === "left" ? -1 : 1;
        return (
          <group key={tr.side}>
            <HangingSign
              position={[sx * 1.98, SIGN_Y, 6]}
              width={3.8}
              height={0.5}
              spec={{
                lines: [place.line],
                text: `${tr.track}${t("sign.track")} ${tr.direction}`,
                en: `Track ${tr.track} ${tr.en}`,
                arrow: tr.side === "left" ? "left" : "right",
                tone: "navy",
              }}
            />
            <StationNameBoard
              position={[sx * (TRACK_X + 1.85), 1.6, -6]}
              rotationY={(-sx * Math.PI) / 2}
              station={place.station}
              line={place.line}
              prev={sx < 0 ? place.next : place.prev}
              next={sx < 0 ? place.prev : place.next}
            />
            <Train
              key={`${tr.side}-${round}`}
              side={tr.side}
              lineId={place.line}
              trainsIn={trainsIn}
              departing={leaving || boarded === tr.side || (boarded !== null && !arrival)}
              id={`train-${tr.track}`}
              night={night}
            />
          </group>
        );
      })}
      {led1 && (
        <LedBoard
          position={[-1.25, 2.55, 4]}
          title={`${led1.track}${t("sign.track")}`}
          rows={ledRows(led1)}
          now={place.now}
        />
      )}
      {led2 && (
        <LedBoard
          position={[led1 ? 1.25 : 0, 2.55, 4]}
          title={`${led2.track}${t("sign.track")}`}
          rows={ledRows(led2)}
          now={place.now}
        />
      )}
      {/* 夜の 時刻は 作り物（終電の 時刻は 確かめて いない。docs/research/大阪メトロ.md）。3D の 中にも 書く */}
      {night && (
        <NoteBoard position={[0, 2.06, 4.02]} width={2.4} height={0.17} text={t("sign.appTime")} />
      )}
      {delay && (
        <>
          <DelayTicker position={[0, 1.97, 4.04]} width={3.4} text={delay} />
          <WordSpot word="chien" position={[0, 1.97, 4.1]} size={[3.4, 0.3]} />
          <Crowd people={DELAY_PEOPLE} />
          <Umbrellas />
        </>
      )}
      {/* 看板・電光掲示板の 字を 押すと、ことばの カードが 出る（docs/design/04_ことばと読む補助.md §3） */}
      {place.tracks[0] && (
        <WordSpot
          word="bansen"
          position={[(place.tracks[0].side === "left" ? -1 : 1) * 1.98, SIGN_Y, 6.05]}
          size={[3.8, 0.5]}
        />
      )}
      {nightWord ? (
        <>
          {/* 夜は、乗る 電車の 電光掲示板（左。着いた ホームは 1つだけ）に 夜の ことば、もう 1つに 電光掲示板 */}
          <WordSpot word={nightWord} position={[led1 ? -1.25 : 0, 2.55, 4.1]} size={[2.2, 0.7]} />
          {led1 && led2 && (
            <WordSpot word="denkokeijiban" position={[1.25, 2.55, 4.1]} size={[2.2, 0.7]} />
          )}
        </>
      ) : (
        <WordSpot word="denkokeijiban" position={[led1 ? -1.25 : 0, 2.55, 4.1]} size={[2.2, 0.7]} />
      )}

      {/* 日本の なぜ？（エスカレーターの 立つ 側・点字ブロック・女性専用車両） */}
      <Escalator position={ESCALATOR} rotationY={Math.PI} />
      {RIDERS.map((r, i) => (
        <group
          key={i}
          position={[ESCALATOR[0] - 0.24, (r.z / 5.1) * 3.6 + 0.06, ESCALATOR[2] + r.z]}
        >
          <Suspense fallback={null}>
            <Chibi config={{ ...r.look, bag: true }} motion="idle" phase={i * 1.3} />
          </Suspense>
        </group>
      ))}
      <WhySpot
        why="escalator"
        position={[ESCALATOR[0], 1.0, ESCALATOR[2] + 0.6]}
        size={[1.1, 1.4, 1.6]}
        markerUp={0.15}
      />
      <WhySpot
        why="tenji-block"
        position={[-3.15, 0.06, 12.5]}
        size={[0.5, 0.12, 1.2]}
        markerUp={0.3}
      />
      {place.line === "M" && !night && (
        <>
          <WomenOnlySign position={WOMEN_ONLY} />
          <WomenOnlyFloor position={[WOMEN_ONLY[0], 0, WOMEN_ONLY[2] + 0.6]} />
          <WhySpot why="josei-senyo" position={WOMEN_ONLY} size={[1.5, 0.4, 0.1]} markerUp={0.1} />
        </>
      )}

      {/* 日本の 3D 素材（docs/design/12_日本の3D素材.md §6 の 3）: ベンチ・ごみ箱・待合室 */}
      <JpMany url="station/bench" at={BENCHES} />
      {!low && (
        <JpProp url="station/waiting-room" position={WAITING_ROOM} rotationY={Math.PI / 2} />
      )}
      <Prop url="station/clock" position={[0, 0, -10]} />
      <Prop url="station/extinguisher" position={[-2.55, 0, -1.55]} rotationY={0} />
      <Prop url="station/extinguisher" position={[2.55, 0, 10.45]} rotationY={0} />
      {/* 着いた ホームでは、はじめの カメラの すぐ 前に 来るので 置かない */}
      {!arrival && <Prop url="station/wall-clock" position={[2.55, 0.6, -1.68]} />}
      <Prop url="station/wall-clock" position={[-2.55, 0.6, 9.68]} rotationY={Math.PI} />
      <JpMany url="station/recycle-box" at={RECYCLE.map((p) => ({ p }))} />
      <ArtQuads name="recycle-label" items={RECYCLE_LABELS} cutout lit />
      {night && <Crowd people={NIGHT_PEOPLE} />}
      {!arrival && !night && (
        <Crowd
          people={[
            { pos: [-2.4, 0, -4.2], yaw: -Math.PI / 2 },
            { pos: [-2.4, 0, -7.6], yaw: -Math.PI / 2 },
            { pos: [-2.1, 0, 4.4], yaw: -Math.PI / 2, casual: true },
            { pos: [2.4, 0, -5], yaw: Math.PI / 2 },
            { pos: [2.4, 0, -12.6], yaw: Math.PI / 2, casual: true },
            { pos: [2.4, 0, 2.5], yaw: Math.PI / 2, casual: true },
          ]}
        />
      )}
      {/* 「8番出口」の、向こうから歩いてくる人のオマージュ（スーツの人が、ホームを行き来する） */}
      <Walkers
        people={[
          {
            // 待合室（z<-16.6）の 手前から、ごみ箱・ベンチ・時計の柱の あいだを歩く
            from: [-0.95, -16.0],
            to: [-0.95, 13],
            speed: 0.85,
            at: 0.35,
            casual: false,
            look: { hairStyle: "side", glasses: false, suit: "#4b505a", height: 176, eyes: "calm" },
          },
        ]}
      />
      <Ready />
    </>
  );
}

/**
 * ホームのはし（改札へ上がる階段）。上に黄色の「出口 8」の看板（「8番出口」のオマージュ）。
 * 階段は歩ける所の外（z>19）にあり、見た目だけ。
 */
function PlatformEnd({ lineId, arrival }: { lineId: string; arrival: boolean }) {
  const geo = useMemo(
    () =>
      merge([
        // TrainExterior（commuter-train-car-58ad69 中間車）の扉中心と一致。黄色線より内側だけに乗車列を描き、降車する人の通路を空ける。
        ...(arrival ? [1] : [-1, 1]).flatMap((side) =>
          [-7.2, -2.4, 2.4, 7.2].flatMap((z) =>
            [-1, 1].flatMap((d) => [
              box(0.86, 0.005, 0.07, LINE[lineId]?.color ?? "#69798c", {
                pos: [side * 2.5, 0.011, z + d * 0.88],
              }),
              box(0.075, 0.005, 0.33, LINE[lineId]?.color ?? "#69798c", {
                pos: [side * 2.9, 0.011, z + d * 1.08],
              }),
            ]),
          ),
        ),
        stairs(12, 2.6, 0.3, 0.34, "#e6dac6", { pos: [0, 0, 18.8], rot: [0, Math.PI, 0] }),
        ...Array.from({ length: 12 }, (_, i) =>
          box(2.6, 0.012, 0.05, "#ffcf4a", { pos: [0, 0.3 * (i + 1) + 0.004, 18.83 + i * 0.34] }),
        ),
        block(0.22, 3.6, 4.2, "#fff6e6", { pos: [-1.42, 0, 20.9], surf: "tile" }),
        block(0.22, 3.6, 4.2, "#fff6e6", { pos: [1.42, 0, 20.9], surf: "tile" }),
        box(0.06, 0.06, 4.2, "#cf9f6c", { pos: [-1.25, 0.95, 20.9] }),
        box(0.06, 0.06, 4.2, "#cf9f6c", { pos: [1.25, 0.95, 20.9] }),
        ...waitingRoomFrame(),
      ]),
    [lineId, arrival],
  );
  return (
    <>
      <mesh geometry={geo} material={FLAT} />
      <HangingSign
        position={[0, 3.12, 20.4]}
        width={2.4}
        height={0.42}
        spec={{
          lines: [lineId],
          text: t("sign.exit"),
          en: "Exit",
          arrow: "up",
          tone: "yellow",
          number: 8,
        }}
      />
      <HangingSign
        position={[1.25, 2.9, -12]}
        width={1.9}
        height={0.44}
        spec={{ lines: [], text: t("sign.exit"), en: "Exit", tone: "yellow", number: 8 }}
      />
      <Prop url="station/exit-light" position={[0, 0.9, 22.0]} rotationY={Math.PI} />
    </>
  );
}

/** 雨の 朝だけの、たたんだ 傘。 */
function Umbrellas() {
  const geo = useMemo(() => foldedUmbrellas(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 待合室の わく（木の 柱と 屋根・足もとの 板・中の 明かり）。ガラスだけだと 浮いて 見える ので 足す。 */
function waitingRoomFrame(): THREE.BufferGeometry[] {
  const [cx, , cz] = WAITING_ROOM;
  const [w, d] = [2.9, 4.04];
  const wood = "#cf9f6c";
  const p: THREE.BufferGeometry[] = [
    box(w + 0.24, 0.1, d + 0.24, "#fff6e6", { pos: [cx, 2.86, cz], round: 0.04 }),
    box(w + 0.02, 0.09, d + 0.02, wood, { pos: [cx, 2.78, cz] }),
    box(0.5, 0.03, d - 0.8, "#fffdf4", { pos: [cx, 2.72, cz] }),
  ];
  for (const sx of [-1, 1]) {
    p.push(
      box(0.09, 0.22, d, "#e6dac6", { pos: [cx + (sx * w) / 2, 0.11, cz] }),
      box(0.06, 0.05, d, wood, { pos: [cx + (sx * w) / 2, 0.98, cz] }),
    );
    for (const z of [-1, 0, 1])
      p.push(box(0.09, 2.76, 0.09, wood, { pos: [cx + (sx * w) / 2, 1.38, cz + (z * d) / 2] }));
  }
  for (const sz of [-1, 1])
    for (const sx of [-1, 1])
      p.push(
        box(0.9, 0.22, 0.09, "#e6dac6", { pos: [cx + sx * 1.0, 0.11, cz + (sz * d) / 2] }),
        box(0.06, 2.76, 0.06, wood, { pos: [cx + sx * 0.55, 1.38, cz + (sz * d) / 2] }),
      );
  return p;
}

function Train({
  side,
  lineId,
  trainsIn,
  departing,
  id,
  night,
}: {
  side: "left" | "right";
  lineId: string;
  trainsIn: boolean;
  departing: boolean;
  id: string;
  night: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const sx = side === "left" ? -1 : 1;
  const z = useRef(trainsIn ? 0 : -90);
  const doors = useRef(trainsIn ? 1 : 0);
  const [doorsOpen, setDoorsOpen] = useState(trainsIn ? 1 : 0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = group.current;
    if (!g) return;
    if (departing) {
      doors.current = Math.max(0, doors.current - dt * 1.5);
      if (doors.current === 0) z.current += dt * Math.min(18, (z.current + 1) * 2.5);
    } else if (trainsIn) {
      z.current += (0 - z.current) * Math.min(1, dt * 0.9);
      if (Math.abs(z.current) < 0.3) doors.current = Math.min(1, doors.current + dt * 1.5);
    }
    g.position.set(sx * TRACK_X, -1.1, z.current);
    if (Math.abs(doors.current - doorsOpen) > 0.04) setDoorsOpen(doors.current);
  });

  const ready = trainsIn && !departing;
  // クリックできる所と光る印は、動く電車の外に、世界の位置で置く。
  // （前は電車の中に置いたまま印の位置を世界の位置として使っていたので、印が反対側のホームの上に出ていた。
  //   tomy さん 2026-11-22「光っているところクリックすると正反対の方向に行ってしまう」）
  return (
    <>
      <group ref={group}>
        <TrainExterior lineId={lineId} cars={3} doorsOpen={doorsOpen} night={night} />
        {/* 入って くる 電車の 前の 明かり（止まったら 消える） */}
        {trainsIn && !departing && doorsOpen === 0 && (
          <Halos at={HEADLIGHTS} color="#fff0c4" strength={0.9} />
        )}
      </group>
      {ready && (
        <Interactable id={id} approach={[sx * 2.9, 2]} marker={[sx * (TRACK_X - 1.2), 2.4, 2]}>
          <mesh position={[sx * (TRACK_X - 1.3), 1.0, 2]}>
            <boxGeometry args={[0.4, 2.2, 18]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}
