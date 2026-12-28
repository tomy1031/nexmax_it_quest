import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { SoftDiscs } from "@/factory/art-parts";
import { Halos, type Halo } from "@/factory/atmosphere";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { cyl, FLAT, merge } from "@/factory/kit";
import { JpProp } from "@/factory/jp-props";
import { Prop, seasonTree, SkyDome } from "@/factory/props";
import { TownBackdrop } from "@/factory/town-backdrop";
import { drawRuby, FONT_FAMILY, measureRuby } from "@/factory/text-canvas";
import { useSceneSeason } from "@/lib/season";
import { useGame, useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  BINS,
  BIN_Z,
  binGeometry,
  ENTRANCE_X,
  entranceGeometry,
  FRONT_Z,
  gateGeometry,
  GATE_X,
  groundGeometry,
  OKIBA,
  okibaGeometry,
  PLAZA,
  PLAZA_EXTENT,
  plazaPaint,
  ROAD_Z,
  ROOF_Y,
} from "@/stages/life/gomi-parts";
import { ApartmentFront, NightWindows } from "@/stages/life/apartment-front";
import {
  BOX_H,
  BOX_X,
  boxGeometry,
  DOOR_H,
  DOOR_W,
  doorGeometry,
  doorPos,
  flyersGeometry,
  GATE_STAND,
  LAMP_POS,
  MY_ROOM,
  PHONE_POS,
  POST_STAND,
  postGeometry,
  ROOMS,
  type RoomNo,
  SLIP_H,
  SLIP_POS,
  SLIP_W,
  YUBIN_BLOCKS,
} from "@/stages/life/yubin-parts";
import { OKIHAI_ANCHORS, OKIHAI_SHOTS, OkihaiParts } from "@/stages/life/OkihaiParts";
import {
  applyOkihaiFx,
  applyYubinFx,
  initialOkihai,
  initialYubin,
  YUBIN_DONE_AT,
  type YubinState,
} from "@/stages/life/yubin-state";
import { REDELIVER_DATES, redeliverDate } from "@/lib/yubin";
import { usePlay } from "@/stages/play-store";
import { type PaintFloor, pool } from "@/stages/travel-art/drawing";
import { Surface } from "@/stages/travel-art/surfaces";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Shot, V3 } from "@/three/layout";

/**
 * マンションの 郵便受け（不在票と 再配達。docs/design/08_ランチと飲み会.md §5-7）。
 * ごみの ステージと 同じ「コーポさくら」の 1階の 前。夜 7時20分（仕事の 帰り）。形は yubin-parts.ts。
 * 進むのに 要る 字（郵便受けの 部屋の 番号・不在票の 中身）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: gate（門の 中）・posuto（郵便受けの 前）
 *   アップ: posuto・slip・slip-read（不在票を 右に）・slip-left（不在票を 左に。右に スマホの 画面）・phone
 *   押せる 物: posuto-<部屋>・slip・entrance
 *   演出（fx）: open-posuto・take-slip・phone-done
 * 置き配の 場面（s06-okihai）で 足す 物は OkihaiParts.tsx。
 */

const WHITE = "#ffffff";
const INK = "#2d3a33";
const GREEN = "#2f7d5b";

/** 札の アップ（札を 画面の 右か 左の 3分の1 に 出す）。angle が 正 = 右、負 = 左。ごみ・銀行と 同じ 考え方。 */
function sideShot(tag: V3, d: number, angle: number, fov = 46): Shot {
  const side = d * Math.tan(angle);
  return { pos: [tag[0], tag[1], tag[2] + d], look: [tag[0] - side, tag[1], tag[2]], fov };
}

/** 明かりが 地面と かべに 落ちた 丸い 光。 */
const POOLS = [
  { p: [ENTRANCE_X, 0.012, FRONT_Z + 1.5], r: 2.6 },
  { p: [-0.6, 0.012, ROAD_Z - 0.9], r: 2.8 },
  { p: [-4.1, 0.012, FRONT_Z + 1.2], r: 2.1 },
  { p: [-5.7, 0.012, 5.7], r: 1.3 },
  { p: [-7.2, 0.012, -0.9], r: 0.95 },
  { p: [-7.2, 0.012, 1.1], r: 0.95 },
  { p: [-7.2, 0.012, 3.1], r: 0.95 },
] as const;

/** 庭の 小さい 灯（左の へいの 前と、かべの 前。歩く 所の 外）。[x, z] */
const GARDEN: readonly (readonly [number, number])[] = [
  [-7.62, -0.9],
  [-7.62, 1.1],
  [-7.62, 3.1],
  [-7.62, 5.0],
  [-2.55, FRONT_Z + 0.24],
  [-0.92, FRONT_Z + 0.24],
];
/** 明かりの にじみ（門柱の 灯・入口の 左右の 灯・ひさしの 下・部屋の 窓）。番号や はり紙の 前には 重ねない。 */
const GLOW: Halo[] = [
  [GATE_X - 0.87, 1.45, ROAD_Z - 0.35, 0.85, "#ffc877"],
  [GATE_X + 0.87, 1.45, ROAD_Z - 0.35, 0.85, "#ffc877"],
  [ENTRANCE_X - 1.154, 1.577, FRONT_Z + 0.24, 0.62, "#ffc26a"],
  [ENTRANCE_X + 1.154, 1.577, FRONT_Z + 0.24, 0.62, "#ffc26a"],
  [LAMP_POS[0], LAMP_POS[1] - 0.05, LAMP_POS[2] + 0.1, 0.8, "#ffd796"],
  ...GARDEN.map(([x, z]): Halo => [x, 0.4, z + 0.05, 0.5, "#ffc36c"]),
];

/** 左の へいの 前の 花の 植えこみと、へいの 外の 木。 */
const NIGHT_GREEN: TreeAt[] = [
  ...[-1.9, 0.1, 2.1, 4.05].map((z, i): TreeAt => ({
    kind: "shrub",
    p: [-7.7, 0, z],
    r: 0,
    size: [0.5, 0.5 + (i % 2) * 0.1, 1.25],
    bloom: ["#ffb8cc", "#fff3c4"][i % 2],
  })),
  { kind: "sakura", p: [-11.4, 0, 1.4], s: 0.9, r: 0.6 },
];

/** 夜の 広場（れんがを 青く しずめて、入口・街灯・郵便受けの 明かりの 所だけ 明るく する）。 */
const nightPlaza: PaintFloor = (ctx) => {
  plazaPaint(ctx);
  const [x0, z0, x1, z1] = PLAZA_EXTENT;
  ctx.fillStyle = "#3a427c80";
  ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  for (const { p, r } of POOLS) pool(ctx, p[0], p[2], r * 1.25, r * 1.1, "#ffd592b0");
};

export function YubinScene() {
  const door = doorPos(MY_ROOM);
  useSceneLayout({
    anchors: {
      gate: { pos: GATE_STAND, yaw: Math.PI },
      posuto: { pos: POST_STAND, yaw: Math.PI },
      ...OKIHAI_ANCHORS,
    },
    walk: [PLAZA],
    blocks: YUBIN_BLOCKS,
    shots: {
      ...OKIHAI_SHOTS,
      posuto: {
        pos: [door[0] + 0.15, door[1] + 0.3, door[2] + 1.2],
        look: [door[0], door[1] - 0.05, door[2]],
        fov: 44,
      },
      slip: { pos: [SLIP_POS[0], SLIP_POS[1], SLIP_POS[2] + 1.3], look: SLIP_POS, fov: 46 },
      "slip-read": sideShot(SLIP_POS, 1.35, 0.42),
      "slip-left": sideShot(SLIP_POS, 1.35, -0.42),
      phone: {
        pos: [PHONE_POS[0] - 0.05, PHONE_POS[1] + 0.02, PHONE_POS[2] + 0.85],
        look: PHONE_POS,
        fov: 42,
      },
    },
    camera: { mode: "follow", distance: 4.0, height: 2.7 },
    bounds: { minX: -9, maxX: 9, minZ: FRONT_Z + 0.4, maxZ: 14, maxY: 8 },
    showPlayer: true,
  });

  const [st, setSt] = useState<YubinState>(() =>
    (YUBIN_DONE_AT[usePlay.getState().sectionId] ?? []).reduce(applyYubinFx, initialYubin()),
  );
  const [oki, setOki] = useState(initialOkihai);
  useEffect(
    () =>
      onFx((id) => {
        setSt((s) => applyYubinFx(s, id));
        setOki((s) => applyOkihaiFx(s, id));
      }),
    [],
  );
  const okihai = usePlay((s) => s.sectionId) === "s06-okihai";
  const waiting = usePlay((s) => s.waitingFor);
  const postsOn = waiting === `click:posuto-${MY_ROOM}`;

  const ground = useMemo(() => groundGeometry(), []);
  const okiba = useMemo(() => okibaGeometry(), []);
  const entrance = useMemo(() => entranceGeometry(), []);
  const gate = useMemo(() => gateGeometry(), []);
  const bins = useMemo(
    () =>
      BINS.filter((b) => b.id !== "futsu").map((b) => ({ ...b, geo: binGeometry(b.id, b.color) })),
    [],
  );
  const post = useMemo(() => postGeometry(), []);
  const takuhai = useMemo(() => boxGeometry(), []);
  const flyers = useMemo(() => flyersGeometry(), []);
  const gardenLights = useMemo(
    () =>
      merge(
        GARDEN.flatMap(([x, z]) => [
          cyl(0.022, 0.3, "#4a4350", { pos: [x, 0.15, z] }, 8),
          cyl(0.055, 0.13, "#ffe9b0", { pos: [x, 0.365, z], surf: null }, 12),
          cyl(0.075, 0.025, "#4a4350", { pos: [x, 0.44, z] }, 12),
        ]),
      ),
    [],
  );
  useEffect(() => () => gardenLights.dispose(), [gardenLights]);
  useEffect(
    () => () => {
      for (const g of [
        ground,
        okiba,
        entrance,
        gate,
        post,
        takuhai,
        flyers,
        ...bins.map((b) => b.geo),
      ])
        g.dispose();
    },
    [ground, okiba, entrance, gate, post, takuhai, flyers, bins],
  );

  const tree = seasonTree(useSceneSeason());
  const low = useSettings((v) => v.quality) === "low";
  const signName = t("gomi.sign");
  const boxName = t("yubin.box");

  return (
    <>
      {/* 夜の 外: 青い 月の 光と、入口・街灯の あたたかい 光。共通の「night」（駅と 電車）は 地面と 建物が 昼の ように 明るいので 使わない */}
      <hemisphereLight args={["#a3b4fa", "#7a74b4", 1.2]} />
      <directionalLight position={[-5, 9, 6]} intensity={1.0} color="#b9c8ff" />
      <ambientLight intensity={0.32} color="#cbcdfa" />
      <SkyDome
        top="#18225c"
        mid="#4452a0"
        bottom="#a08fd0"
        clouds={0.45}
        cloudColor="#9aa4ec"
        sun="#e6e8ff"
      />
      <Halos at={GLOW} strength={0.6} />
      <TownBackdrop
        center={[0, 0]}
        near={27}
        far={72}
        ground="#d5d2cf"
        haze="#6b78bd"
        landmark="tower"
        landmarkAt={236}
        seed={6}
        night
      />
      {/* 郵便受けと 入口の 間の あかり（番号が 読める 明るさ）・門柱の 灯 */}
      <pointLight
        position={[-3, 2.45, FRONT_Z + 1.6]}
        intensity={27}
        distance={10}
        color="#ffd595"
      />
      <pointLight
        position={[GATE_X, 1.75, ROAD_Z + 0.5]}
        intensity={8.5}
        distance={7.5}
        color="#ffc676"
      />
      <mesh position={LAMP_POS} raycast={() => null}>
        <cylinderGeometry args={[0.13, 0.13, 0.05, 16]} />
        <meshBasicMaterial color="#fff3c4" />
      </mesh>
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      {/* 広場の 小さい 舗装れんが（ごみの ステージと 同じ 絵）と、入口・街灯・郵便受けの 明かりが 落ちた 所 */}
      <Surface extent={PLAZA_EXTENT} y={0.004} draw={nightPlaza} />
      <SoftDiscs at={POOLS} color="#ffc472" opacity={0.6} />
      {/* 庭の 灯と 植えこみ（画質「軽い」では 灯だけ） */}
      {low ? (
        <mesh geometry={gardenLights} material={FLAT} raycast={() => null} />
      ) : (
        <Foliage trees={NIGHT_GREEN} extra={gardenLights} tone="#ece2ee" />
      )}
      <WalkSurface
        size={[PLAZA.maxX - PLAZA.minX + 2, PLAZA.maxZ - PLAZA.minZ + 2]}
        center={[0, (PLAZA.minZ + PLAZA.maxZ) / 2]}
      />

      {/* 建物（コーポさくら）と 入口 */}
      <ApartmentFront night />
      <NightWindows />
      <mesh geometry={entrance} material={FLAT} raycast={() => null} />
      <Interactable
        id="entrance"
        approach={[ENTRANCE_X, FRONT_Z + 1.1]}
        marker={[ENTRANCE_X, 2.1, FRONT_Z + 0.3]}
        disabled={waiting !== "click:entrance"}
      >
        <mesh position={[ENTRANCE_X, 1.12, FRONT_Z + 0.05]}>
          <boxGeometry args={[1.8, 2.2, 0.06]} />
          <meshStandardMaterial
            color="#ffe9b8"
            emissive="#ffd98a"
            emissiveIntensity={0.45}
            transparent
            opacity={0.55}
          />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={1.7}
        height={0.34}
        position={[ENTRANCE_X, 2.86, FRONT_Z + 1.12]}
        fontText={signName}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#7a5a44";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, signName, w / 2, h * 0.82, {
            size: h * 0.44,
            color: WHITE,
            align: "center",
          });
        }}
      />

      {/* 郵便受け（9部屋）。押せるのは 自分の 部屋を さがす 間だけ（ちがう 部屋も 押せる） */}
      <mesh geometry={post} material={FLAT} raycast={() => null} />
      {ROOMS.map((r) => (
        <PostDoor
          key={r}
          room={r}
          open={r === MY_ROOM && (st.posuto === "open" || oki.opened)}
          clickable={postsOn && (!okihai || r === MY_ROOM)}
        />
      ))}
      {okihai && <OkihaiParts st={oki} />}
      {st.posuto === "open" && <mesh geometry={flyers} material={FLAT} raycast={() => null} />}

      {/* 宅配ボックス */}
      <mesh geometry={takuhai} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={0.8}
        height={0.18}
        position={[BOX_X, BOX_H - 0.14, FRONT_Z + 0.59]}
        fontText={boxName}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#3c4a5a";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, boxName, w / 2, h * 0.84, {
            size: h * 0.46,
            color: WHITE,
            align: "center",
          });
        }}
      />

      {/* 不在票（郵便受けの 中 → 手に 取ると 目の 前に うかぶ） */}
      {!okihai && <Slip st={st} clickable={waiting === "click:slip"} />}
      {st.slip === "float" && <SlipSpots />}
      {st.phone && <Phone />}
      {st.phone && (
        <WhySpot
          why="jikantai"
          position={[PHONE_POS[0], PHONE_POS[1], PHONE_POS[2] + 0.02]}
          size={[0.26, 0.5, 0.06]}
        />
      )}

      {/* ごみ置き場（今日は 夜。かごだけ） */}
      <mesh geometry={okiba} material={FLAT} raycast={() => null} />
      {bins.map((b) => (
        <mesh
          key={b.id}
          geometry={b.geo}
          material={FLAT}
          position={[b.x, 0, BIN_Z]}
          raycast={() => null}
        />
      ))}
      <mesh
        position={[(OKIBA.x0 + OKIBA.x1) / 2, ROOF_Y - 0.14, OKIBA.z1 + 0.3]}
        raycast={() => null}
      >
        <boxGeometry args={[1.6, 0.24, 0.02]} />
        <meshStandardMaterial color="#3f7656" />
      </mesh>

      {/* 門 */}
      <mesh geometry={gate} material={FLAT} raycast={() => null} />

      {/* まわり: 自転車置き場・植え込み・街灯・自動販売機・向かいの 郵便ポスト・配達の バイク（画質「軽い」では 小物を 置かない） */}
      <Suspense fallback={null}>
        <JpProp url="town/vending-red" position={[-6.9, 0, 5.7]} rotationY={Math.PI / 2} />
        {/* 街灯は 門の 右の へいの 外（門の 左に 置くと、はじめの カメラの 前に 柱が 立つ） */}
        <Prop url="street/lamp" position={[-0.6, 0, ROAD_Z + 0.4]} />
        <mesh position={[-0.6, 4.37, ROAD_Z + 0.97]} raycast={() => null}>
          <cylinderGeometry args={[0.36, 0.25, 0.27, 8]} />
          <meshBasicMaterial color="#ffe9b0" toneMapped={false} />
        </mesh>
        <pointLight
          position={[-0.6, 3.9, ROAD_Z + 0.97]}
          intensity={12}
          distance={9}
          color="#ffdf9f"
        />
        <JpProp
          url="town/pole"
          position={[7.6, 0, ROAD_Z + 0.4]}
          rotationY={Math.PI / 2}
          scale={0.82}
        />
        <Prop {...tree} position={[-3, 0, ROAD_Z + 6.4]} />
        <Prop {...tree} position={[4, 0, ROAD_Z + 6.4]} />
        <JpProp url="town/post-round" position={[2.6, 0, ROAD_Z + 5.6]} rotationY={Math.PI} />
        <Prop url="street/moped" position={[5.6, 0, ROAD_Z + 1.6]} rotationY={-Math.PI / 2} />
        {!low && (
          <>
            <Prop url="street/bike-rack" position={[-6.5, 0, FRONT_Z + 0.6]} />
            <JpProp
              url="town/bicycle"
              position={[-6.9, 0, FRONT_Z + 0.95]}
              rotationY={0.1}
              scale={0.8}
            />
            <Prop url="street/planter" position={[-0.9, 0, ROAD_Z - 0.85]} />
            <Prop url="street/planter" position={[1.4, 0, ROAD_Z - 0.85]} />
            <Prop url="street/shrub" position={[4.0, 0, ROAD_Z - 0.85]} />
          </>
        )}
      </Suspense>
      <Ready />
    </>
  );
}

/** 郵便受けの ふた 1つ（部屋の 番号の 札つき）。開く と 前に たおれる。 */
function PostDoor({ room, open, clickable }: { room: RoomNo; open: boolean; clickable: boolean }) {
  const geo = useMemo(() => doorGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, open ? 1.45 : 0, 0.15);
  });
  const [x, y, z] = doorPos(room);
  return (
    <Interactable
      id={`posuto-${room}`}
      approach={room === MY_ROOM ? [POST_STAND[0], POST_STAND[2]] : undefined}
      marker={[x, y + DOOR_H / 2 + 0.08, z + 0.05]}
      disabled={!clickable}
    >
      <group position={[x, y - DOOR_H / 2, z]}>
        <group ref={ref}>
          <mesh geometry={geo} material={FLAT} />
          <CanvasPanel
            width={0.12}
            height={0.05}
            ppm={1400}
            position={[0, DOOR_H * 0.6, 0.02]}
            draw={(ctx, w, h) => {
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, w, h);
              ctx.fillStyle = "#2d3a44";
              ctx.font = `800 ${h * 0.78}px ${FONT_FAMILY}`;
              ctx.textAlign = "center";
              ctx.fillText(room, w / 2, h * 0.8);
            }}
          />
        </group>
        <mesh position={[0, DOOR_H / 2, 0.02]}>
          <boxGeometry args={[DOOR_W, DOOR_H, 0.06]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </Interactable>
  );
}

/** 不在票の 中身の 行（見出しと 中身）。 */
const SLIP_ROWS: { label: UiKey; value: UiKey; hot?: boolean }[] = [
  { label: "yubin.slip.from", value: "yubin.slip.fromValue" },
  { label: "yubin.slip.kind", value: "yubin.slip.kindValue" },
  { label: "yubin.slip.came", value: "yubin.slip.cameValue" },
  { label: "yubin.slip.kigen", value: "yubin.slip.kigenValue", hot: true },
];
/** 行の 位置（紙の 高さの 割合。字の 下の はし）。 */
const ROW_Y0 = 0.3;
const ROW_DY = 0.075;

/** 不在票（作り物の 見た目。本物と 同じ 項目を 並べる。実在の 会社の しるしは 描かない）。 */
function Slip({ st, clickable }: { st: YubinState; clickable: boolean }) {
  const name = useGame((s) => s.profile.name) || t("yubin.slip.youName");
  const ref = useRef<THREE.Group>(null);
  const door = doorPos(MY_ROOM);
  // 郵便受けの 中（ふたの 入れ口から 少し 見える）。小さく たおして 入れて おく
  const inside: V3 = [door[0], door[1] - 0.02, door[2] - 0.08];
  const float = st.slip === "float";
  const first = useRef(true);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const to = float ? SLIP_POS : inside;
    if (first.current) {
      g.position.set(...to);
      g.scale.setScalar(float ? 1 : 0.3);
      first.current = false;
    }
    g.position.lerp(new THREE.Vector3(...to), 0.1);
    if (float) g.position.y += Math.sin(clock.elapsedTime * 1.6) * 0.002;
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, float ? 1 : 0.3, 0.1));
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, float ? 0 : -0.5, 0.1);
  });
  const rows = SLIP_ROWS.map((r) => [t(r.label), t(r.value)] as const);
  const texts = {
    title: t("yubin.slip.title"),
    to: t("yubin.slip.to"),
    sama: t("yubin.slip.sama"),
    addr: t("yubin.slip.addr"),
    no: t("yubin.slip.no"),
    number: t("yubin.slip.number"),
    how: t("yubin.slip.how"),
    tel: t("yubin.slip.tel"),
    telNo: t("yubin.slip.telNo"),
    net: t("yubin.slip.net"),
    back: t("yubin.slip.back"),
  };
  const all = Object.values(texts).join("") + rows.flat().join("") + name;
  return (
    <>
      <group ref={ref} position={inside} scale={0.3} visible={st.posuto === "open" || float}>
        <mesh position={[0, 0, -0.006]} raycast={() => null}>
          <boxGeometry args={[SLIP_W + 0.01, SLIP_H + 0.01, 0.008]} />
          <meshStandardMaterial color="#e3f1e8" />
        </mesh>
        <CanvasPanel
          width={SLIP_W}
          height={SLIP_H}
          ppm={1150}
          emissive={float}
          deps={[name]}
          fontText={all}
          draw={(ctx, w, h) => drawSlip(ctx, w, h, texts, rows, name)}
        />
      </group>
      {!float && st.posuto === "open" && (
        <Interactable
          id="slip"
          marker={[door[0], door[1] + 0.12, door[2] + 0.1]}
          disabled={!clickable}
        >
          <mesh position={[door[0], door[1] - 0.05, door[2] - 0.02]}>
            <boxGeometry args={[0.3, 0.3, 0.2]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}

function drawSlip(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  x: Record<string, string>,
  rows: readonly (readonly [string, string])[],
  name: string,
) {
  // 紙（うすい 緑）と ふち
  ctx.fillStyle = "#f2fbf5";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = w * 0.012;
  ctx.strokeRect(w * 0.015, h * 0.01, w * 0.97, h * 0.98);
  // 見出しの 帯（こい 緑に 白い 字）
  ctx.fillStyle = GREEN;
  ctx.fillRect(w * 0.015, h * 0.01, w * 0.97, h * 0.1);
  drawRuby(ctx, x.title!, w / 2, h * 0.09, {
    size: h * 0.05,
    color: WHITE,
    rubyColor: WHITE,
    align: "center",
  });
  // お届け先（自分の 名前と 部屋）
  const L = w * 0.06;
  const R = w * 0.94;
  drawRuby(ctx, x.to!, L, h * 0.165, { size: h * 0.026, color: "#4d7a62" });
  const nm = `${name} ${x.sama}`;
  const base = h * 0.042;
  const wide = measureRuby(ctx, nm, { size: base, color: INK });
  drawRuby(ctx, nm, L, h * 0.215, {
    size: wide > w * 0.86 ? (base * w * 0.86) / wide : base,
    color: INK,
  });
  drawRuby(ctx, x.addr!, R, h * 0.165, { size: h * 0.026, color: "#4d7a62", align: "right" });
  ctx.fillStyle = "#b9dcc7";
  ctx.fillRect(L, h * 0.232, R - L, h * 0.003);
  // 行（差出人・種類・来た 日・保管期限）
  rows.forEach(([label, value], i) => {
    const y = h * (ROW_Y0 + i * ROW_DY);
    if (i === 3) {
      ctx.fillStyle = "#fde3df";
      ctx.fillRect(L - w * 0.02, y - h * 0.052, R - L + w * 0.04, h * 0.068);
    }
    const lo = { size: h * 0.028, color: "#4d7a62" };
    drawRuby(ctx, label, L, y, lo);
    // 見出しと 重ならない ように、入らない ときは 字を 小さく する
    const room = R - L - measureRuby(ctx, label, lo) - w * 0.04;
    const vs = h * 0.038;
    const vw = measureRuby(ctx, value, { size: vs, color: INK });
    drawRuby(ctx, value, R, y, {
      size: vw > room ? (vs * room) / vw : vs,
      color: i === 3 ? "#b03a2e" : INK,
      align: "right",
    });
  });
  // お問い合わせ番号（白い 箱に 大きく）
  const by = h * 0.585;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(L - w * 0.02, by, R - L + w * 0.04, h * 0.13);
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = w * 0.006;
  ctx.strokeRect(L - w * 0.02, by, R - L + w * 0.04, h * 0.13);
  drawRuby(ctx, x.no!, L, by + h * 0.042, { size: h * 0.026, color: "#4d7a62" });
  ctx.fillStyle = INK;
  ctx.font = `800 ${h * 0.055}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.fillText(x.number!, w / 2, by + h * 0.112);
  // 再配達の たのみ方（帯は こい 緑に 白）
  const hy = h * 0.73;
  ctx.fillStyle = GREEN;
  ctx.fillRect(w * 0.015, hy, w * 0.97, h * 0.055);
  drawRuby(ctx, x.how!, w / 2, hy + h * 0.045, {
    size: h * 0.032,
    color: WHITE,
    rubyColor: WHITE,
    align: "center",
  });
  drawRuby(ctx, x.tel!, L, h * 0.84, { size: h * 0.026, color: "#4d7a62" });
  ctx.fillStyle = INK;
  ctx.font = `800 ${h * 0.036}px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.fillText(x.telNo!, L, h * 0.885);
  drawRuby(ctx, x.net!, L, h * 0.935, { size: h * 0.026, color: "#4d7a62" });
  drawQr(ctx, R - h * 0.15, h * 0.795, h * 0.15);
  // 期限の 注意（小さく）
  drawRuby(ctx, x.back!, w / 2, h * 0.978, { size: h * 0.02, color: "#b03a2e", align: "center" });
}

/** QR コードの 形（作り物。読んでも 何も 出ない）。 */
function drawQr(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const n = 21;
  const c = s / n;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - c, y - c, s + 2 * c, s + 2 * c);
  ctx.fillStyle = "#1f2a24";
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < n; j += 1)
      if (((i * 7 + j * 13 + i * j) * 37) % 11 < 5) ctx.fillRect(x + i * c, y + j * c, c, c);
  for (const [fx, fy] of [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ] as const) {
    ctx.fillStyle = "#1f2a24";
    ctx.fillRect(x + fx * c, y + fy * c, 7 * c, 7 * c);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + (fx + 1) * c, y + (fy + 1) * c, 5 * c, 5 * c);
    ctx.fillStyle = "#1f2a24";
    ctx.fillRect(x + (fx + 2) * c, y + (fy + 2) * c, 3 * c, 3 * c);
  }
}

/** 不在票の ことばの 印（うかんで いる 間だけ）。 */
function SlipSpots() {
  const top = SLIP_POS[1] + SLIP_H / 2;
  const z = SLIP_POS[2] + 0.02;
  const at = (frac: number): number => top - frac * SLIP_H;
  const right = SLIP_POS[0] + SLIP_W / 2;
  return (
    <>
      <WordSpot
        word="fuzaihyo"
        position={[SLIP_POS[0], at(0.065), z]}
        size={[0.4, 0.07]}
        marker={[right + 0.06, at(0.06), z]}
      />
      <WordSpot
        word="kakitome"
        position={[SLIP_POS[0] + 0.15, at(ROW_Y0 + ROW_DY - 0.015), z]}
        size={[0.3, 0.05]}
        marker={[right + 0.06, at(ROW_Y0 + ROW_DY - 0.02), z]}
      />
      <WordSpot
        word="kigen"
        position={[SLIP_POS[0] - 0.18, at(ROW_Y0 + 3 * ROW_DY - 0.015), z]}
        size={[0.22, 0.05]}
        marker={[SLIP_POS[0] - SLIP_W / 2 - 0.06, at(ROW_Y0 + 3 * ROW_DY - 0.02), z]}
      />
      <WordSpot
        word="saihaitatsu"
        position={[SLIP_POS[0], at(0.757), z]}
        size={[0.34, 0.045]}
        marker={[SLIP_POS[0] - SLIP_W / 2 - 0.06, at(0.757), z]}
      />
    </>
  );
}

/** スマホの 画面（再配達の 受付 完了。こい 地に 白い 字）。 */
function Phone() {
  const head = t("yubin.phone.done");
  const when = t("yubin.phone.when");
  const date = t(REDELIVER_DATES[usePlay((s) => redeliverDate(s.vars))]!);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current)
      ref.current.position.y = PHONE_POS[1] + Math.sin(clock.elapsedTime * 2) * 0.008;
  });
  return (
    <group ref={ref} position={PHONE_POS}>
      <mesh position={[0, 0, -0.012]} raycast={() => null}>
        <boxGeometry args={[0.27, 0.52, 0.02]} />
        <meshStandardMaterial color="#e9eef5" />
      </mesh>
      <CanvasPanel
        width={0.24}
        height={0.48}
        ppm={1400}
        emissive
        deps={[date]}
        fontText={head + when + date}
        draw={(ctx, w, h) => {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, "#2f7d5b");
          g.addColorStop(1, "#36507a");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "rgba(255,255,255,0.95)";
          ctx.beginPath();
          ctx.arc(w / 2, h * 0.22, w * 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = GREEN;
          ctx.lineWidth = w * 0.04;
          ctx.beginPath();
          ctx.moveTo(w * 0.42, h * 0.22);
          ctx.lineTo(w * 0.48, h * 0.26);
          ctx.lineTo(w * 0.59, h * 0.17);
          ctx.stroke();
          drawRuby(ctx, head, w / 2, h * 0.42, {
            size: h * 0.06,
            color: WHITE,
            rubyColor: WHITE,
            align: "center",
          });
          drawRuby(ctx, date, w / 2, h * 0.6, {
            size: h * 0.055,
            color: WHITE,
            rubyColor: WHITE,
            align: "center",
          });
          drawRuby(ctx, when, w / 2, h * 0.72, {
            size: h * 0.06,
            color: WHITE,
            rubyColor: WHITE,
            align: "center",
          });
        }}
      />
    </group>
  );
}
