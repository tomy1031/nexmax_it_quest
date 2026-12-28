import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT } from "@/factory/kit";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { plankFloor, WallPicture } from "@/factory/room-finish";
import { Surface } from "@/stages/travel-art/surfaces";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  BOOTH_X,
  COUNTER_Y,
  CREW,
  CREW_AT,
  DOOR_X,
  KENSHIN_BLOCKS,
  KENSHIN_SHOTS,
  KENSHIN_WALK,
  NAME_POS,
  POSTER_ZS,
  RECEPTION_POS,
  roomGeometry,
  ROOM_D,
  ROOM_W,
  SIGN_Y,
  SIGN_Z,
  ST_AT,
  ST_COLOR,
  TEAL,
  UKETSUKE_STAND,
  WAIT_XS,
  WAIT_Z,
  VIEW_D,
  VIEW_H,
  VIEW_Z,
  WALL_H,
} from "@/stages/life/kenshin-parts";
import { CivicLights, ShopLight } from "@/stages/life/ShopLight";
import { KENSHIN_LIGHT } from "@/stages/life/shop-light-plans";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { V3 } from "@/three/layout";
import { placePlayer } from "@/three/player";

/**
 * 健康診断の 会場（作り物の「わたぐも健診センター」）。docs/design/25_生活のステージ2.md。形は kenshin-parts.ts。
 * 1番から 4番まで、番号の 札の 順に 回る（今 行く 所だけ 押せる）。
 *
 * 台本との 約束:
 *   地点: door・uketsuke-stand・seat-2 と seat-4（すわる）
 *   アップ: reception・st-1〜st-4
 *   押せる 物: uketsuke・st-1〜st-4
 *   演出（fx）: st-1〜st-4（その ブースの 中に 立つ）
 */
const STATIONS = [1, 2, 3, 4] as const;
/** 左の かべの 健康の 絵（体を うごかす・野菜・よく ねる）。 */
const POSTERS: ArtItem[] = POSTER_ZS.map((z, cell) => ({
  at: [-5.466, 1.78, z],
  size: [0.62, 0.81],
  yaw: Math.PI / 2,
  cell,
}));
/** 明るい 市松の 床と、入口の マット。 */
const FLOOR: [number, number, number, number] = [
  -ROOM_W / 2,
  VIEW_Z - VIEW_D / 2,
  ROOM_W / 2,
  VIEW_Z + VIEW_D / 2,
];
const LAMPS: [number, number][] = [-3.6, 0, 3.6].flatMap((x) =>
  [-2.8, 0.6, 4.6].map((z) => [x, z] as [number, number]),
);
const floor = plankFloor(FLOOR, {
  tones: ["#ecd3ab", "#e6c99c", "#f0dab6", "#e2c394", "#ead0a6"],
  wide: 0.22,
  lamps: LAMPS,
  marks: (ctx) => {
    // ブースの 中は 清潔な うすい みどりの 床
    ctx.fillStyle = "#cfe6db";
    ctx.fillRect(-ROOM_W / 2, -4, ROOM_W, 2.45);
    ctx.fillStyle = "#dcefe5";
    for (let i = 0; i < 22; i += 1)
      for (let k = 0; k < 5; k += 1)
        if ((i + k) % 2) ctx.fillRect(-ROOM_W / 2 + i * 0.5, -4 + k * 0.49, 0.5, 0.49);
    // 待つ 所の じゅうたん（かどが 丸い）
    ctx.fillStyle = "#8fc9bb";
    ctx.beginPath();
    ctx.roundRect(-2.5, -0.35, 2.9, 1.75, 0.3);
    ctx.fill();
    ctx.strokeStyle = "#c9e8dd";
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.roundRect(-2.4, -0.25, 2.7, 1.55, 0.24);
    ctx.stroke();
    // 入口の マット
    ctx.fillStyle = "#4f8f86";
    ctx.fillRect(DOOR_X - 0.75, 3.2, 1.5, 0.7);
    ctx.fillStyle = "#6fab9f";
    for (let k = 0; k < 8; k += 1) ctx.fillRect(DOOR_X - 0.66 + k * 0.17, 3.27, 0.09, 0.56);
  },
});

/** 植木（右の かべぎわ）。 */
const GREENS: GreenAt[] = [
  { p: [5.0, 0, 3.4], kind: "leafy" },
  { p: [5.1, 0, -0.9], kind: "palm" },
];

export function KenshinScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [DOOR_X, 0, 3.3], yaw: Math.PI },
      "uketsuke-stand": { pos: UKETSUKE_STAND, yaw: -Math.PI / 2 },
      "seat-2": ST_AT[1]!,
      "seat-2-stand": { pos: [BOOTH_X[1], 0, -1.35], yaw: 0 },
      "seat-4": ST_AT[3]!,
      "seat-4-stand": { pos: [BOOTH_X[3], 0, -1.35], yaw: 0 },
    },
    walk: KENSHIN_WALK,
    blocks: KENSHIN_BLOCKS,
    shots: KENSHIN_SHOTS,
    camera: { mode: "follow", distance: 3.8, height: 2.5 },
    bounds: { minX: -5.3, maxX: 5.3, minZ: -3.8, maxZ: 7.6, maxY: WALL_H + 0.4 },
    showPlayer: true,
  });
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const [at, setAt] = useState(0);
  useEffect(
    () =>
      onFx((id) => {
        const n = Number(/^st-([1-4])$/.exec(id)?.[1] ?? 0);
        if (!n) return;
        setAt(n);
        const p = ST_AT[n - 1]!;
        placePlayer(p.pos[0], p.pos[2], p.yaw);
      }),
    [],
  );
  // 1つ 終わったら、次の 札が 正面に 見える 所に 立つ（ブースの 中から 外を 向くと、札が 見えない）
  useEffect(() => {
    if (at === 0) return;
    if (waiting === `click:st-${at + 1}`) placePlayer(BOOTH_X[at]!, 1.35, Math.PI);
    if (at === 4 && waiting === "click:uketsuke") placePlayer(-1.6, 1.6, -Math.PI / 2);
  }, [at, waiting]);
  const room = useMemo(() => roomGeometry(), []);
  useEffect(() => () => room.dispose(), [room]);

  return (
    <>
      <CivicLights
        lamps={[
          { at: [-3.2, 2.5, 1.4], power: 6, far: 8, color: "#ffe2b4" },
          { at: [2.4, 2.9, -0.4], power: 5, color: "#f6fbff" },
        ]}
      />
      <color attach="background" args={["#cfeaf5"]} />
      <mesh geometry={room} material={FLAT} />
      <ShopLight plan={KENSHIN_LIGHT} />
      <Surface extent={FLOOR} y={0.003} draw={floor} />
      {LAMPS.map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, VIEW_H - 0.02, z]} raycast={() => null}>
          <boxGeometry args={[1.5, 0.04, 0.6]} />
          <meshBasicMaterial color="#fffef8" toneMapped={false} />
        </mesh>
      ))}
      <WallPicture
        src="ui/bg-area-team.webp"
        w={1.9}
        h={1.05}
        position={[5.46, 1.85, 0.9]}
        yaw={-Math.PI / 2}
      />
      <WallPicture
        src="posters/ginkgo.webp"
        w={0.8}
        h={0.86}
        crop={[0, 0, 1]}
        position={[5.46, 1.85, 2.9]}
        yaw={-Math.PI / 2}
      />
      <ArtQuads name="health-posters" items={POSTERS} grid={[3, 1]} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      {/* 会場の 名前（受付の うしろの かべ）と 受付の 札 */}
      <CanvasPanel
        width={2.5}
        height={0.5}
        position={NAME_POS}
        rotation={[0, Math.PI / 2, 0]}
        fontText={t("kenshin.sign")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = TEAL;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("kenshin.sign"), w / 2, h * 0.8, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <CanvasPanel
        width={0.62}
        height={0.24}
        ppm={700}
        position={[-3.95, COUNTER_Y - 0.36, 1.55]}
        rotation={[0, Math.PI / 2, 0]}
        fontText={t("kenshin.uketsuke")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = TEAL;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("kenshin.uketsuke"), w / 2, h * 0.84, {
            size: h * 0.48,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      {/* 左の かべから 出した 受付の 札（入口から 読める） */}
      <CanvasPanel
        width={1.1}
        height={0.38}
        position={[-4.2, 1.9, 2.2]}
        fontText={t("kenshin.uketsuke")}
        doubleSide
        draw={(ctx, w, h) => {
          ctx.fillStyle = TEAL;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("kenshin.uketsuke"), w / 2, h * 0.84, {
            size: h * 0.48,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="uketsuke"
        position={[-4.2, 1.9, 2.22]}
        size={[1.0, 0.32]}
        marker={[-3.5, 1.95, 2.25]}
      />

      {/* 受付の 人 */}
      <Interactable
        id="uketsuke"
        approach={[UKETSUKE_STAND[0], UKETSUKE_STAND[2]]}
        marker={[RECEPTION_POS[0], 1.95, RECEPTION_POS[2]]}
        disabled={waiting !== "click:uketsuke"}
      >
        <group position={RECEPTION_POS} rotation={[0, Math.PI / 2, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={CREW[0]!}
              motion={line?.who === "reception" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.8, 0.4]}>
            <boxGeometry args={[1.2, 1.6, 1.0]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* 1番〜4番の ブース（札・検査の 人・押す 所） */}
      {STATIONS.map((n) => (
        <Station
          key={n}
          n={n}
          talking={at === n && line?.who === (n === 4 ? "doctor" : "kensa")}
          active={waiting === `click:st-${n}`}
        />
      ))}
      <WordSpot
        word="shincho"
        position={[BOOTH_X[0], SIGN_Y - 0.02, SIGN_Z + 0.04]}
        size={[1.6, 0.5]}
        marker={[BOOTH_X[0] - 0.62, SIGN_Y - 0.42, SIGN_Z + 0.05]}
      />
      <WordSpot
        word="kensa"
        position={[BOOTH_X[1], SIGN_Y - 0.02, SIGN_Z + 0.04]}
        size={[1.6, 0.5]}
        marker={[BOOTH_X[1] - 0.62, SIGN_Y - 0.42, SIGN_Z + 0.05]}
      />
      <WhySpot
        why="kenshin-asa"
        position={[BOOTH_X[1] + 0.1, 0.6, ST_AT[1]!.pos[2] - 0.26]}
        size={[0.3, 0.16, 0.3]}
      />

      {/* 2番を 待って いる 人（名前の 無い 人） */}
      {WAIT_XS.map((x, i) => (
        <group key={x} position={[x, 0, WAIT_Z]} rotation={[0, Math.PI, 0]}>
          <Suspense fallback={null}>
            <Chibi
              detail="far"
              config={npcLook([4, 12, 6][i]!, i === 1 ? "suit" : "casual")}
              motion={i === 2 ? "phone" : "sitting"}
              phase={i * 1.1}
            />
          </Suspense>
        </group>
      ))}
      <OfficeGreens at={GREENS} />
      <Ready />
    </>
  );
}

/** 1つの ブース: 大きい 番号と 何の 検査かの 札（こい 色に 白い 字）、検査の 人、押す 所。 */
function Station({
  n,
  talking,
  active,
}: {
  n: (typeof STATIONS)[number];
  talking: boolean;
  active: boolean;
}) {
  const x = BOOTH_X[n - 1]!;
  const label = t(`kenshin.no${n}` as UiKey);
  const crew = CREW_AT[n - 1]!;
  const sign: V3 = [x, SIGN_Y, SIGN_Z + 0.02];
  return (
    <>
      <CanvasPanel
        width={2.0}
        height={0.62}
        position={sign}
        fontText={`${label}1234`}
        draw={(ctx, w, h) => {
          ctx.fillStyle = ST_COLOR[n - 1]!;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(w * 0.15, h * 0.5, h * 0.4, 0, Math.PI * 2);
          ctx.fill();
          drawRuby(ctx, String(n), w * 0.15, h * 0.72, {
            size: h * 0.62,
            color: ST_COLOR[n - 1]!,
            align: "center",
          });
          const base = h * 0.34;
          const wide = measureRuby(ctx, label, { size: base, color: "#ffffff" });
          const fit = Math.min(base, (base * w * 0.62) / wide);
          drawRuby(ctx, label, w * 0.64, h * 0.76, {
            size: fit,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <group position={crew.pos} rotation={[0, crew.yaw, 0]}>
        <Suspense fallback={null}>
          {!crew.sit && <ContactShadow position={[0, 0]} size={[0.8, 0.52]} opacity={0.4} />}
          <Chibi
            config={CREW[n]!}
            motion={crew.sit ? "sitting" : talking ? "talking" : "idle"}
            expression="happy"
            phase={n * 0.7}
          />
        </Suspense>
      </group>
      <Interactable
        id={`st-${n}`}
        approach={[x, -1.35]}
        marker={[x, 1.85, SIGN_Z + 0.1]}
        disabled={!active}
      >
        <mesh position={[x, 1.35, SIGN_Z - 0.12]}>
          <boxGeometry args={[2.1, 2.7, 0.16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
    </>
  );
}
