import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { SERVED, ServedFood } from "@/factory/jp-food";
import { JpMany } from "@/factory/jp-props";
import { FLAT, glowMaterial } from "@/factory/kit";
import { Clouds, Prop, SkyDome } from "@/factory/props";
import { plankFloor, WallPicture } from "@/factory/room-finish";
import { Surface } from "@/stages/travel-art/surfaces";
import { foodById, shokudoMenu } from "@/lib/foods";
import { playSfx } from "@/lib/audio";
import { pointOf } from "@/lib/neon";
import { DEFAULT_AVATAR, useGame, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { MangaBook, mangaShot, useMangaFx } from "@/stages/manga-book";
import { usePlay } from "@/stages/play-store";
import { cineShot, useCinematic, type CineKey } from "@/stages/ses/cinematic";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { HighriseView } from "@/factory/office-design";
import { Falling, Halos, SunRays, type Halo } from "@/factory/atmosphere";
import {
  ceilingLight,
  glassSheen,
  pool,
  raysOf,
  RoomLight,
  sunOn,
  wallLight,
  type Shade,
  type SunWindow,
} from "@/factory/room-light";
import { HIGH_SUN, NEON_WASH, NeonDaylight } from "@/stages/ses/neon-light";
import { cityGeometry } from "@/stages/ses/neon-parts";
import { NyukanshoCard, NyukanshoNeck, usePassLost } from "@/stages/ses/nyukansho";
import { moriLook, okudaLook, speaking } from "@/stages/ses/ses-people";
import {
  BLOCKS,
  CASE_Z,
  DISH_ZS,
  chairSpots,
  CONDIMENT,
  COUNTER_TRAY,
  COUNTER_Z,
  CUSTOMER_SEAT,
  curryGeometry,
  drawAjinotomo,
  drawAlert,
  drawBubble,
  drawKiosk,
  drawLabel,
  drawReader,
  drawSampleTag,
  drawShokudoSign,
  drawTodayBoard,
  EATER_SEAT,
  ENTRY,
  KIOSK_Z,
  lampsGeometry,
  LAMPS,
  LINE_X,
  MORI_SEAT,
  MY_SEAT,
  MY_STAND,
  NEIGHBOR_SEAT,
  OKUDA_SEAT,
  READER,
  REGISTER_Z,
  RETURN,
  ROOM,
  ROOM_H,
  ROWS,
  shokudoGeometry,
  TABLE_Y,
  trayGeometry,
  trayStackGeometry,
  TRAYS_Z,
  WALK,
  type Paid,
  TABLE_D,
} from "@/stages/ses/shokudo-parts";
import { Walker, type Route } from "@/stages/ses/walker";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Shot, V3 } from "@/three/layout";
import { placePlayer } from "@/three/player";

/**
 * ネオンモール 本社 32階の 社員食堂（docs/design/19_案件の構成.md §2-3 neon-shokudo）。
 * おくの かべ（-z）は 大きい 窓で、下に 30階と 同じ 大阪の 町。右の かべに そって トレー → 見本 → タッチの 機械 → カウンター → レジ。
 *
 * 台本との 約束（§2-3 の 名前の まま）:
 *   始まる 所: lift（入口）・my-seat-stand（自分の 席の 横）。すわる 所: my-seat
 *   押せる 物: trays・kiosk・register・my-seat・tray-return
 *   アップ: window（動く）・trays・sample-case・counter・register・register-screen・neighbor
 *   演出（fx）: window-view・tray-take・food-on-tray・mori-pay（森さんが 払う。レジの 画面に 金額と ポイント）・mori-go・card-pay・tray-on-table・
 *              mori-come・neighbor-ask・overhear・hush・tray-empty・tray-back
 *   居る 人（6人まで）: 奥田さん・森さん（はじめは レジの 前に 並んで いる）・となりの テーブルの 人・カウンターの 店員さん・食べて いる 人（画質「軽い」では 出さない）
 * 場面3から 始めた ときは、自分も 奥田さんも 席に すわって いて、テーブルに 料理が ある（決めて いなければ 日替わり定食）。
 * 「SES：カードが ない！」（card の 場面4。docs/design/19_案件の構成.md §13）でも 使う。昼休みの あとで、前の 人は 席。
 *   レジの 下の 床に 自分の 入館証が 落ちて いる。押せる 物 lost-card・アップ lost-card・演出 card-pick（拾うと 首に もどる）。
 */

const HALF = Math.PI / 2;
/** かべの 料理の 絵 3まい（からあげ・うどん・カレー）。 */
const DISH_PICTURES: ArtItem[] = DISH_ZS.map((z, i) => ({
  at: [ROOM.maxX - 0.032, 2.3, z],
  size: [0.64, 0.64],
  yaw: -HALF,
  cell: i,
}));
/** 木の 床（日の 光は RoomLight が 上から のせる）。 */
const FLOOR: [number, number, number, number] = [ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ];
const floor = plankFloor(FLOOR, {
  tones: ["#e3c39a", "#dab688", "#ead0ab", "#d3ac7c"],
  lamps: LAMPS.map(([x, z]) => [x, z]),
});
/** 30階の 大きい 窓と、長い テーブルと 床に ななめに さす 日。 */
const WINDOW: SunWindow = {
  wall: "z",
  at: ROOM.minZ - 0.02,
  from: ROOM.minX,
  to: ROOM.maxX,
  bottom: 0.14,
  top: 2.92,
  bar: [-1, 2, 0.045],
};
const RAYS = raysOf(WINDOW, HIGH_SUN, 0.9);
const SHADES: Shade[] = ROWS.flatMap((row) =>
  row.segs.map(([x0, x1]): Shade => [
    x0,
    row.z - TABLE_D / 2,
    x1,
    row.z + TABLE_D / 2,
    TABLE_Y - 0.03,
  ]),
);
const LIGHT = [
  sunOn(ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ, 0.014, { base: -0.15, edge: 0.13 }),
  // テーブルの 天板（日が 当たって、空が うつる）と 足もとの かげ
  ...SHADES.flatMap(([x0, z0, x1, z1]) => [
    sunOn(x0 + 0.01, z0 + 0.01, x1 - 0.01, z1 - 0.01, TABLE_Y + 0.0015, { gloss: 0.35 }),
    pool([(x0 + x1) / 2, 0.016, (z0 + z1) / 2], (x1 - x0) * 0.62, 0.95, -0.26),
  ]),
  ceilingLight(ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ, ROOM_H - 0.008, 0.12),
  wallLight("x", ROOM.maxX, ROOM.minZ, ROOM.maxZ, 1.56, ROOM_H, -1, { ...NEON_WASH, foot: 0 }),
  wallLight("x", ROOM.minX, ROOM.minZ, ROOM.maxZ, 0.97, ROOM_H, 1, { ...NEON_WASH, foot: 0 }),
  // 料理を もらう 列: タイルと 料理の 絵に おりる 明かり・床の 明かり
  ...DISH_ZS.map((z) => pool([ROOM.maxX - 0.034, 2.62, z], 0.62, 0.75, 0.3, "#ffdfa6", "x-")),
  wallLight("x", ROOM.maxX, -4.7, 3.9, 0, 1.5, -1, {
    glow: 0.16,
    color: "#ffe8c2",
    foot: 0.16,
    corner: 0,
    lift: 0.05,
  }),
  pool([5.35, 0.016, 0.2], 1.2, 4.4, 0.1, "#ffe9cc"),
  glassSheen("z", ROOM.minZ - 0.05, ROOM.minX, ROOM.maxX, 0.14, 2.92, 1, 0.14),
];
/** 見本の ケースの 明かりの にじみ。 */
const GLOWS: Halo[] = [
  [LINE_X + 0.1, 1.3, CASE_Z - 0.35, 0.75],
  [LINE_X + 0.1, 1.3, CASE_Z + 0.35, 0.75],
];
const LIFT: V3 = [5.0, 0, ROOM.maxZ - 0.5];
/** カードが ない！: レジの 下の 床に 落ちた 入館証。 */
const LOST_CARD: V3 = [5.8, 0.012, REGISTER_Z + 0.2];
const TRAY_STACK = 8;
/** 前に 並んで いる 森さんの 買い物（定食と コーヒー）。 */
const MORI_YEN = 600;

/** 窓へ 近づき、下の 町を 見下ろして から、遠くへ 上げる（V: 大きな 窓）。 */
const WINDOW_VIEW: CineKey[] = [
  { t: 0, pos: [4.6, 1.75, 5.2], look: [1.5, 1.3, -5], fov: 58 },
  { t: 0.6, pos: [4.6, 1.75, 5.2], look: [1.2, 1.2, -5], fov: 58 },
  { t: 3.0, pos: [0.4, 1.75, -2.6], look: [0.6, -6.5, -13], fov: 55 },
  { t: 4.4, pos: [0.6, 1.8, -2.2], look: [1.6, -3.2, -15], fov: 55 },
];

const ROOM_BOUNDS = {
  minX: ROOM.minX + 0.15,
  maxX: ROOM.maxX - 0.15,
  minZ: ROOM.minZ + 0.2,
  maxZ: ROOM.maxZ + 1.4,
  maxY: ROOM_H - 0.15,
};

/** 名前の 無い 人の 見た目（ネオンモールの 社員・カウンターの 店員さん）。 */
function look(p: Partial<AvatarConfig>): AvatarConfig {
  return { ...DEFAULT_AVATAR, bag: false, bagStyle: "none", ...p } as AvatarConfig;
}
const STAFF = look({
  outfit: "casual",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "lowbuns",
  height: 158,
  eyes: "softDroopy",
  suit: "#ffffff",
  shirt: "#ffffff",
  tie: "#5fb3a5",
  pants: "#3f4450",
  casualStyle: "apron",
  coat: "#5fb3a5",
  coat2: "#ffffff",
  mouth: "open",
  hat: "towel",
  hatColor: "#ffffff",
});
const CUSTOMER = look({
  outfit: "casual",
  casualStyle: "jacket",
  figure: "m",
  hair: "#3a2c24",
  hairStyle: "wavy",
  height: 172,
  eyes: "softAlmond",
  coat: "#4a5568",
  shirt: "#f4f6f8",
  pants: "#2c2f36",
  faceShape: "oval",
});
const NEIGHBOR = look({
  outfit: "suit",
  figure: "m",
  hair: "#2a2522",
  hairStyle: "twoblock",
  glasses: true,
  glassesStyle: "round",
  height: 175,
  eyes: "softCool",
  suit: "#5b4a3a",
  shirt: "#f4f6f8",
  tie: "#c27b0e",
  pants: "#4a3d31",
  eyebrow: "straight",
  faceShape: "softTaper",
});
const EATER = look({
  outfit: "casual",
  casualStyle: "cardigan",
  figure: "f",
  hair: "#4a3226",
  hairStyle: "fishtail",
  height: 160,
  eyes: "lashes",
  coat: "#d6c3a5",
  shirt: "#ffffff",
  pants: "#3f4450",
  cheek: "freckles",
});

function yawTo(from: [number, number], to: [number, number]): number {
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

/** 奥田さんが 貸して くれる まんが（自分の 席の テーブルの 上）。 */
const MANGA_AT: V3 = [MY_SEAT[0], TABLE_Y + 0.002, ROWS[0].z + 0.2];

type TrayAt = "none" | "counter" | "carry" | "table" | "returned";

/** 植木（窓の 両はし）。 */
const GREENS: GreenAt[] = [
  { p: [ROOM.minX + 0.6, 0, ROOM.minZ + 0.6], kind: "tree" },
  { p: [5.2, 0, ROOM.minZ + 0.6], kind: "tree", r: 1 },
];

export function NeonShokudoScene() {
  const [startSection] = useState(() => usePlay.getState().sectionId);
  const late = startSection === "s03-zatsudan";
  // カードが ない！（場面4。昼休みの あと）
  const [lostStage] = useState(() => usePlay.getState().stageId === "card");
  const [cardOnFloor, setCardOnFloor] = useState(lostStage);
  const shots = useMemo<Record<string, Shot>>(
    () => ({
      window: cineShot(WINDOW_VIEW),
      hall: { pos: [6.3, 2.85, 4.7], look: [-2.2, 0.5, -2.6], fov: 62 },
      trays: { pos: [4.6, 1.65, TRAYS_Z - 1.0], look: [LINE_X, 0.95, TRAYS_Z], fov: 50 },
      "sample-case": { pos: [4.7, 1.45, CASE_Z], look: [LINE_X, 1.08, CASE_Z], fov: 52 },
      counter: { pos: [4.7, 1.6, COUNTER_Z + 1.3], look: [LINE_X - 0.2, 1.0, COUNTER_Z], fov: 52 },
      // レジの 画面（金額と ポイント）
      "register-screen": {
        pos: [5.15, 1.27, READER[2] + 0.34],
        look: [READER[0], READER[1] + 0.09, READER[2]],
        fov: 36,
        tall: {
          pos: [5.0, 1.27, READER[2] + 0.4],
          look: [READER[0], READER[1] + 0.09, READER[2]],
          fov: 48,
        },
      },
      register: { pos: [4.6, 1.55, REGISTER_Z + 1.1], look: [READER[0], 1.0, READER[2]], fov: 46 },
      // となりの 人の 顔（自分の 方を 向いた ところ。下の 半分に 答える 欄が 出る）
      neighbor: {
        pos: [NEIGHBOR_SEAT[0] - 1.35, 1.4, NEIGHBOR_SEAT[2] + 0.6],
        look: [NEIGHBOR_SEAT[0], 0.5, NEIGHBOR_SEAT[2]],
        fov: 52,
        tall: {
          pos: [NEIGHBOR_SEAT[0] - 1.35, 1.4, NEIGHBOR_SEAT[2] + 0.6],
          look: [NEIGHBOR_SEAT[0], 0.7, NEIGHBOR_SEAT[2]],
          fov: 60,
        },
      },
      "manga-kashi": mangaShot(MANGA_AT),
      "lost-card": {
        pos: [LOST_CARD[0] - 0.5, 0.62, LOST_CARD[2] + 0.42],
        look: [LOST_CARD[0], 0.02, LOST_CARD[2]],
        fov: 40,
      },
    }),
    [],
  );
  useSceneLayout({
    anchors: {
      lift: { pos: LIFT, yaw: Math.PI },
      "my-seat": { pos: MY_SEAT, yaw: Math.PI },
      "my-seat-stand": { pos: MY_STAND, yaw: Math.PI },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots,
    targets: {
      window: [0, 1.4, ROOM.minZ],
      trays: [LINE_X, 1.2, TRAYS_Z],
      kiosk: [LINE_X, 1.5, KIOSK_Z],
      register: [READER[0], READER[1] + 0.2, READER[2]],
      "my-seat": [MY_SEAT[0], 1.1, MY_SEAT[2]],
      "tray-return": [RETURN[0], 1.5, RETURN[2]],
      "lost-card": [LOST_CARD[0], 0.35, LOST_CARD[2]],
    },
    camera: { mode: "follow", distance: 3.4, height: 2.3 },
    companionSide: -1,
    bounds: ROOM_BOUNDS,
    showPlayer: true,
  });

  const manga = useMangaFx();
  const playCine = useCinematic(shots);
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const foodId = usePlay((s) => s.vars.foodid);
  const low = useSettings((s) => s.quality) === "low";
  // 場面3から 始めた ときは、決めて いなければ 日替わり定食
  const food = foodById(foodId ?? (late ? "higawari" : "")) ?? undefined;

  const [trays, setTrays] = useState(late ? TRAY_STACK - 1 : TRAY_STACK);
  const [trayAt, setTrayAt] = useState<TrayAt>(late ? "table" : "none");
  const [served, setServed] = useState(late);
  const [eaten, setEaten] = useState(false);
  const [paid, setPaid] = useState<Paid | null>(null);
  // レジの 人（料理を わたした あと、レジへ 行く）
  const [staffZ, setStaffZ] = useState(COUNTER_Z);
  const [okudaSeated, setOkudaSeated] = useState(late);
  const [moriSeated, setMoriSeated] = useState(false);
  const [neighborTurn, setNeighborTurn] = useState(false);
  const [overhear, setOverhear] = useState(false);
  const [okudaRoute, setOkudaRoute] = useState<Route>({ key: 0, pts: [], face: Math.PI });
  const [moriRoute, setMoriRoute] = useState<Route | null>(
    late || lostStage ? null : { key: 0, start: [5.35, REGISTER_Z], pts: [], face: HALF },
  );

  // カードが ない！: 拾う までは 首に 入館証が 無い。場面を 出る ときに もどす
  useEffect(() => {
    if (!lostStage) return;
    usePassLost.setState({ lost: true });
    return () => usePassLost.setState({ lost: false });
  }, [lostStage]);
  const myAvatar = useGame((s) => s.avatar);
  const myName = useGame((s) => s.profile.nickname.trim() || s.profile.name.trim());

  useEffect(
    () =>
      onFx((id) => {
        if (id === "card-pick") {
          playSfx("ok");
          setCardOnFloor(false);
          usePassLost.setState({ lost: false });
        }
        if (id === "window-view") {
          placePlayer(LIFT[0], LIFT[2] - 0.6, Math.PI);
          playCine("window", WINDOW_VIEW);
        }
        if (id === "tray-take") {
          playSfx("click");
          setTrays((n) => Math.max(0, n - 1));
          setTrayAt("counter");
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [[5.0, CASE_Z + 0.3]],
            face: HALF,
          }));
        }
        if (id === "food-on-tray") {
          playSfx("page");
          setServed(true);
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [[5.0, COUNTER_Z + 1.0]],
            face: HALF,
          }));
        }
        if (id === "mori-pay") {
          playSfx("pi");
          setStaffZ(REGISTER_Z);
          setPaid({ yen: MORI_YEN, pt: pointOf(MORI_YEN, "thu"), items: t("shokudo.moriFood") });
        }
        // 森さんは 調味料の 台へ（あとで 席に 来る）
        if (id === "mori-go") {
          setPaid(null);
          setMoriRoute({
            key: 1,
            pts: [
              [4.95, REGISTER_Z - 0.5],
              [5.65, CONDIMENT[2] + 0.1],
            ],
            face: HALF,
          });
        }
        if (id === "card-pay") {
          playSfx("pi");
          const yen = Number(usePlay.getState().vars.foodprice) || 500;
          setStaffZ(REGISTER_Z);
          setPaid({ yen, pt: pointOf(yen, "thu") });
          setTrayAt("carry");
          // 奥田さんは 先に 席へ（すわって 待つ）
          setOkudaRoute((r) => ({
            key: r.key + 1,
            pts: [
              [4.95, -2.05],
              [OKUDA_SEAT[0], -2.05],
            ],
            face: Math.PI,
            onEnd: () => setOkudaSeated(true),
          }));
        }
        if (id === "tray-on-table") {
          setTrayAt("table");
          setOkudaSeated(true);
        }
        if (id === "mori-come") {
          setMoriRoute((r) => ({
            key: 2,
            start: r ? undefined : [5.0, COUNTER_Z + 0.4],
            pts: [
              ...(r ? ([[4.95, -3.5]] as [number, number][]) : []),
              [4.95, -2.05],
              [MORI_SEAT[0], -2.05],
            ],
            face: Math.PI,
            fast: true,
            onEnd: () => setMoriSeated(true),
          }));
        }
        if (id === "neighbor-ask") setNeighborTurn(true);
        // 言いすぎた とき: まわりの 人が こちらを 見る（叱る 音は 出さない）
        if (id === "overhear") setOverhear(true);
        if (id === "hush") setOverhear(false);
        if (id === "tray-empty") setEaten(true);
        if (id === "tray-back") {
          playSfx("click");
          setTrayAt("returned");
          setNeighborTurn(false);
        }
      }),
    [playCine],
  );

  const room = useMemo(() => shokudoGeometry(), []);
  const lamps = useMemo(() => lampsGeometry(), []);
  const city = useMemo(() => cityGeometry(), []);
  const stack = useMemo(() => trayStackGeometry(trays), [trays]);
  const tray = useMemo(() => trayGeometry(), []);
  const curry = useMemo(() => curryGeometry(), []);
  const lampMat = useMemo(() => glowMaterial("#ffffff", 1), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e3f4fb",
        transparent: true,
        opacity: 0.12,
        roughness: 0.1,
        depthWrite: false,
      }),
    [],
  );
  const caseGlass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#eaf6fb",
        transparent: true,
        opacity: 0.22,
        roughness: 0.05,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [room, lamps, city, tray, curry]) g.dispose();
      lampMat.dispose();
      glassMat.dispose();
      caseGlass.dispose();
    },
    [room, lamps, city, tray, curry, lampMat, glassMat, caseGlass],
  );
  useEffect(() => () => stack.dispose(), [stack]);

  const chairs = useMemo(() => chairSpots(), []);
  const menu = useMemo(
    () => shokudoMenu().map((m) => ({ id: m.food.id, name: m.food.name, price: m.price })),
    [],
  );
  const okuda = useMemo(() => okudaLook(), []);
  const mori = useMemo(() => moriLook(), []);
  const okudaChest = <NyukanshoNeck config={okuda} name={t("neon.okudaName")} />;
  const moriChest = <NyukanshoNeck config={mori} name={t("shokudo.moriName")} />;
  const neighborAt: [number, number] = [NEIGHBOR_SEAT[0], NEIGHBOR_SEAT[2]];
  const meAt: [number, number] = [MY_SEAT[0], MY_SEAT[2]];

  /** 料理（おぼんの 上。食べる 人は +z）。 */
  const dish = (f: typeof food) => {
    if (!f) return null;
    if (SERVED[f.id]) return <ServedFood foodId={f.id} position={[0, 0.03, 0]} />;
    if (f.id === "curry")
      return <mesh geometry={curry} material={FLAT} position={[0, 0.03, 0]} raycast={() => null} />;
    return f.img ? (
      <Suspense fallback={null}>
        <FoodPhoto img={f.img} />
      </Suspense>
    ) : null;
  };

  return (
    <>
      <NeonDaylight />
      <pointLight position={[-2, 2.8, -1]} intensity={3} distance={10} color="#fff6e8" />
      <pointLight position={[4.5, 2.8, 0]} intensity={4} distance={8} color="#fff0d8" />
      <color attach="background" args={["#c4e7f8"]} />
      <SkyDome />
      {!low && <Clouds count={8} y={22} />}

      {/* 窓の 下の 町（30階と 同じ。かるい 画質でも 出す） */}
      <HighriseView />
      <mesh geometry={city} material={FLAT} raycast={() => null} />
      <mesh geometry={room} material={FLAT} raycast={() => null} />
      <mesh geometry={lamps} material={lampMat} raycast={() => null} />
      <mesh
        position={[0, 0.14 + (ROOM_H - 0.42) / 2, ROOM.minZ - 0.06]}
        material={glassMat}
        raycast={() => null}
      >
        <planeGeometry args={[ROOM.maxX - ROOM.minX, ROOM_H - 0.42]} />
      </mesh>
      <Surface extent={FLOOR} y={0.004} draw={floor} />
      {/* 窓から さす 日・テーブルの つや・料理の 列の 明かり（1回で 描く） */}
      <RoomLight patches={LIGHT} window={WINDOW} sun={HIGH_SUN} shades={SHADES} />
      <SunRays rays={RAYS} color="#ffeecb" strength={0.15} />
      <Halos at={GLOWS} color="#ffdca0" strength={0.3} />
      <Falling
        kind="dust"
        center={[-1.5, 0.4, -2.4]}
        box={[10, 2.2, 4.6]}
        count={34}
        opacity={0.6}
      />
      <WallPicture
        src="ui/bg-area-town3.webp"
        w={2.6}
        h={1.3}
        position={[ROOM.minX + 0.04, 1.85, -1.2]}
        yaw={HALF}
      />
      <WallPicture
        src="posters/cafe.webp"
        w={0.86}
        h={1.12}
        position={[ROOM.minX + 0.04, 1.85, 1.6]}
        yaw={HALF}
      />
      {/* 料理の 絵（右の かべ。もらう 列の 上） */}
      <ArtQuads name="teishoku" items={DISH_PICTURES} grid={[3, 1]} />
      <WalkSurface size={[15, 12]} center={[0, 0.5]} />

      {/* 入口の 上の 看板 */}
      <CanvasPanel
        width={1.8}
        height={0.42}
        position={[(ENTRY.minX + ENTRY.maxX) / 2, 2.72, ROOM.maxZ - 0.01]}
        rotation={[0, Math.PI, 0]}
        fontText={t("shokudo.sign")}
        draw={drawShokudoSign}
      />

      {/* いす（日本の 素材）。自分の 席は 押せる */}
      <JpMany url="shop/chair" at={chairs.map((c) => ({ p: c.p, r: c.r }))} />

      {/* トレーの 台 */}
      <mesh geometry={stack} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={0.6}
        height={0.22}
        position={[LINE_X - 0.29, 0.62, TRAYS_Z]}
        rotation={[0, -HALF, 0]}
        fontText={t("shokudo.trays")}
        draw={(ctx, w, h) => drawLabel(ctx, w, h, t("shokudo.trays"), "#8a5a36")}
      />
      <Interactable
        id="trays"
        approach={[5.55, TRAYS_Z]}
        marker={[LINE_X, 1.4, TRAYS_Z]}
        disabled={waiting !== "click:trays"}
      >
        <mesh position={[LINE_X, 0.95, TRAYS_Z]}>
          <boxGeometry args={[0.6, 0.4, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 見本の ケース（ガラスの 中に 3つの 料理。上に 今日の 日替わりの 札） */}
      <mesh position={[LINE_X - 0.01, 1.16, CASE_Z]} material={caseGlass} raycast={() => null}>
        <boxGeometry args={[0.58, 0.5, 1.66]} />
      </mesh>
      <CanvasPanel
        width={1.5}
        height={0.42}
        position={[LINE_X + 0.2, 1.78, CASE_Z]}
        rotation={[0, -HALF, 0]}
        fontText={`${t("shokudo.today")}${t("shokudo.todayDish")}`}
        draw={(ctx, w, h) => drawTodayBoard(ctx, w, h, menu[0]?.price ?? 0)}
      />
      {menu.map((m, i) => {
        const z = CASE_Z + 0.55 - i * 0.55;
        const f = foodById(m.id);
        return (
          <group key={m.id}>
            <group position={[LINE_X, 0.93, z]} rotation={[0, -HALF, 0]} scale={1.15}>
              {SERVED[m.id] ? (
                <ServedFood foodId={m.id} position={[0, 0, 0]} />
              ) : (
                <mesh geometry={curry} material={FLAT} raycast={() => null} />
              )}
            </group>
            <CanvasPanel
              width={0.46}
              height={0.18}
              position={[LINE_X - 0.31, 0.78, z]}
              rotation={[0, -HALF, 0]}
              fontText={`${f?.name ?? ""}${t("shokudo.yen", { n: m.price })}`}
              draw={(ctx, w, h) => drawSampleTag(ctx, w, h, f?.name ?? "", m.price)}
            />
          </group>
        );
      })}

      {/* タッチの 機械（画面に 3つの 料理） */}
      <CanvasPanel
        width={0.46}
        height={0.58}
        ppm={500}
        position={[LINE_X - 0.09, 1.29, KIOSK_Z]}
        rotation={[0, -HALF, -0.18]}
        emissive
        fontText={[t("shokudo.kiosk"), ...menu.map((m) => m.name)].join("")}
        draw={(ctx, w, h) => drawKiosk(ctx, w, h, menu)}
      />
      <Interactable
        id="kiosk"
        approach={[5.5, KIOSK_Z]}
        marker={[LINE_X - 0.1, 1.8, KIOSK_Z]}
        disabled={waiting !== "click:kiosk"}
      >
        <mesh position={[LINE_X - 0.1, 1.25, KIOSK_Z]}>
          <boxGeometry args={[0.3, 0.7, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* カウンター（料理を もらう 所）と 店員さん */}
      <Prop url="cafe/counter" position={[LINE_X, 0, COUNTER_Z]} rotationY={-HALF} />
      <Prop url="cafe/carafe" position={[LINE_X + 0.1, 0.95, COUNTER_Z - 0.7]} />
      <Person
        look={STAFF}
        at={[LINE_X + 0.55, staffZ]}
        yaw={-HALF}
        talking={line?.who === "waiter"}
      />

      {/* 自分の トレー（カウンター → 持って いる 間は 見えない → テーブル → 返す 棚） */}
      {trayAt === "counter" && (
        <group position={COUNTER_TRAY} rotation={[0, HALF, 0]}>
          <mesh geometry={tray} material={FLAT} raycast={() => null} />
          {served && dish(food)}
        </group>
      )}
      {trayAt === "table" && (
        <group position={[MY_SEAT[0], TABLE_Y, ROWS[0].z + 0.18]}>
          <mesh geometry={tray} material={FLAT} raycast={() => null} />
          {!eaten && dish(food)}
        </group>
      )}
      {trayAt === "returned" && (
        <mesh
          geometry={tray}
          material={FLAT}
          position={[RETURN[0], 0.66, RETURN[2]]}
          raycast={() => null}
        />
      )}
      {manga && <MangaBook manga={manga} at={MANGA_AT} />}
      {/* 奥田さんの トレー（すわって いる とき） */}
      {okudaSeated && (
        <group position={[OKUDA_SEAT[0], TABLE_Y, ROWS[0].z + 0.18]}>
          <mesh geometry={tray} material={FLAT} raycast={() => null} />
          <ServedFood foodId="higawari" position={[0, 0.03, 0]} />
        </group>
      )}
      {moriSeated && (
        <group position={[MORI_SEAT[0], TABLE_Y, ROWS[0].z + 0.18]}>
          <mesh geometry={tray} material={FLAT} raycast={() => null} />
          <ServedFood foodId="higawari" position={[0, 0.03, 0]} />
        </group>
      )}

      {/* レジ（カードを 読む 機械と 画面） */}
      <Prop url="cafe/pos" position={[LINE_X + 0.1, 0.95, REGISTER_Z - 0.3]} rotationY={-HALF} />
      <CanvasPanel
        key={`reader-${paid?.yen ?? "no"}-${paid?.items ?? ""}`}
        width={0.3}
        height={0.2}
        ppm={700}
        position={[READER[0] - 0.02, READER[1] + 0.12, READER[2]]}
        rotation={[0, -HALF, 0]}
        emissive
        fontText={`${t("shokudo.cardHere")}${t("shokudo.paid")}${t("shokudo.moriFood")}${t("shokudo.yen", { n: paid?.yen ?? 0 })}${t("neon.pointsN", { n: paid?.pt ?? 0 })}`}
        draw={(ctx, w, h) => drawReader(ctx, w, h, paid)}
      />
      <CanvasPanel
        width={0.6}
        height={0.28}
        position={[LINE_X, 1.85, REGISTER_Z]}
        rotation={[0, -HALF, 0]}
        fontText={t("food.register")}
        draw={(ctx, w, h) => drawLabel(ctx, w, h, t("food.register"), "#2f4a6b")}
      />
      <Interactable
        id="register"
        approach={[5.35, REGISTER_Z + 0.2]}
        marker={[READER[0], READER[1] + 0.45, READER[2]]}
        disabled={waiting !== "click:register"}
      >
        <mesh position={[READER[0], READER[1], READER[2]]}>
          <boxGeometry args={[0.35, 0.4, 0.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* カードが ない！: レジの 下に 落ちた 入館証（床に 平らに。押すと 拾う） */}
      {cardOnFloor && (
        <group position={LOST_CARD}>
          <group rotation={[-HALF, 0, 0.5]}>
            <NyukanshoCard config={myAvatar} name={myName} />
          </group>
          {/* 目に つく ように、まわりに うすい 光の 輪 */}
          <mesh position={[0, -0.004, 0]} rotation={[-HALF, 0, 0]} raycast={() => null}>
            <ringGeometry args={[0.1, 0.13, 32]} />
            <meshBasicMaterial color="#ffd166" transparent opacity={0.8} toneMapped={false} />
          </mesh>
        </group>
      )}
      <Interactable
        id="lost-card"
        approach={[LOST_CARD[0] - 0.55, LOST_CARD[2] + 0.1]}
        marker={[LOST_CARD[0], 0.4, LOST_CARD[2]]}
        disabled={waiting !== "click:lost-card"}
      >
        <mesh position={[LOST_CARD[0], 0.1, LOST_CARD[2]]}>
          <boxGeometry args={[0.35, 0.2, 0.35]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 調味料の 台（しょうゆ入れと「味の友」の びん。作り物の 名前） */}
      <Prop
        url="cafe/caddy"
        position={[CONDIMENT[0], 0.89, CONDIMENT[2] + 0.2]}
        rotationY={-HALF}
      />
      <group position={[CONDIMENT[0] - 0.05, 0.89, CONDIMENT[2] - 0.2]}>
        <mesh position={[0, 0.08, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.045, 0.045, 0.16, 12]} />
          <meshStandardMaterial color="#fbf6ee" />
        </mesh>
        <mesh position={[0, 0.175, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.03, 0.04, 0.03, 12]} />
          <meshStandardMaterial color="#c8453a" />
        </mesh>
        <CanvasPanel
          width={0.09}
          height={0.06}
          ppm={1200}
          position={[-0.047, 0.08, 0]}
          rotation={[0, -HALF, 0]}
          fontText={t("shokudo.ajinotomo")}
          draw={drawAjinotomo}
        />
      </group>

      {/* トレーを 返す 所（手前の かべの 左） */}
      <CanvasPanel
        width={1.3}
        height={0.3}
        position={[RETURN[0], 1.75, RETURN[2] + 0.2]}
        rotation={[0, Math.PI, 0]}
        fontText={t("shokudo.return")}
        draw={(ctx, w, h) => drawLabel(ctx, w, h, t("shokudo.return"), "#5f6b7a", "#ffffff", 0.36)}
      />
      <Interactable
        id="tray-return"
        approach={[RETURN[0], RETURN[2] - 0.8]}
        marker={[RETURN[0], 1.65, RETURN[2] - 0.1]}
        disabled={waiting !== "click:tray-return"}
      >
        <mesh position={[RETURN[0], 0.8, RETURN[2]]}>
          <boxGeometry args={[1.3, 1.4, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 自分の 席（窓の 列。奥田さんの となり） */}
      <Interactable
        id="my-seat"
        approach={[MY_STAND[0], MY_STAND[2]]}
        marker={[MY_SEAT[0], 1.25, MY_SEAT[2]]}
        disabled={waiting !== "click:my-seat"}
      >
        <mesh position={[MY_SEAT[0], 0.5, MY_SEAT[2]]}>
          <boxGeometry args={[0.6, 1.0, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 植木（窓の 両はし・入口） */}
      <OfficeGreens at={GREENS} />

      {/* 人: 奥田さん（入口 → 列 → 席）・森さん・前の 人・となりの テーブルの 人・食べて いる 人 */}
      {okudaSeated ? (
        <Seated
          look={okuda}
          pos={OKUDA_SEAT}
          yaw={Math.PI}
          talking={speaking(line, "okuda")}
          chest={okudaChest}
        />
      ) : (
        <Walker
          look={okuda}
          start={[LIFT[0] - 0.8, LIFT[2] - 0.6]}
          startYaw={Math.PI}
          route={okudaRoute}
          talking={speaking(line, "okuda")}
          chest={okudaChest}
        />
      )}
      {moriSeated ? (
        <Seated
          look={mori}
          pos={MORI_SEAT}
          yaw={Math.PI}
          talking={line?.who === "mori"}
          chest={moriChest}
        />
      ) : (
        moriRoute && (
          <Walker
            look={mori}
            start={moriRoute.start ?? [5.0, COUNTER_Z]}
            startYaw={Math.PI}
            route={moriRoute}
            talking={line?.who === "mori"}
            chest={moriChest}
          />
        )
      )}
      <Seated
        look={CUSTOMER}
        pos={CUSTOMER_SEAT}
        yaw={overhear ? -HALF : Math.PI}
        talking={false}
      />
      <group position={[CUSTOMER_SEAT[0], TABLE_Y, ROWS[0].z + 0.18]}>
        <mesh geometry={tray} material={FLAT} raycast={() => null} />
        <mesh geometry={curry} material={FLAT} position={[0, 0.03, 0]} raycast={() => null} />
      </group>
      <Seated
        look={NEIGHBOR}
        pos={NEIGHBOR_SEAT}
        yaw={neighborTurn ? yawTo(neighborAt, meAt) : Math.PI}
        talking={line?.who === "people"}
      />
      <group position={[NEIGHBOR_SEAT[0], TABLE_Y, ROWS[0].z + 0.18]}>
        <mesh geometry={tray} material={FLAT} raycast={() => null} />
        <ServedFood foodId="tempura-udon" position={[0, 0.03, 0]} />
      </group>
      {!low && (
        <>
          <Seated
            look={EATER}
            pos={EATER_SEAT}
            yaw={overhear ? yawTo([EATER_SEAT[0], EATER_SEAT[2]], meAt) : 0}
            talking={false}
          />
          <group position={[EATER_SEAT[0], TABLE_Y, ROWS[1].z - 0.18]} rotation={[0, Math.PI, 0]}>
            <mesh geometry={tray} material={FLAT} raycast={() => null} />
            <ServedFood foodId="yakizakana" position={[0, 0.03, 0]} />
          </group>
        </>
      )}

      {/* 言いすぎた とき: 自分の 前の ふきだしと、まわりの 人の「！」 */}
      {overhear && (
        <>
          <CanvasPanel
            width={0.72}
            height={0.29}
            ppm={500}
            position={[MY_SEAT[0] - 0.28, 1.3, MY_SEAT[2] - 0.6]}
            transparent
            doubleSide
            fontText={t("shokudo.bubble")}
            draw={(ctx, w, h) => drawBubble(ctx, w, h, t("shokudo.bubble"))}
          />
          {[NEIGHBOR_SEAT, CUSTOMER_SEAT, ...(low ? [] : [EATER_SEAT])].map((p) => (
            <CanvasPanel
              key={p.join(",")}
              width={0.22}
              height={0.22}
              ppm={400}
              position={[p[0], 1.6, p[2]]}
              transparent
              doubleSide
              draw={drawAlert}
            />
          ))}
        </>
      )}

      <Ready />
    </>
  );
}

/** 立って いる 人（動かない）。 */
function Person({
  look: cfg,
  at,
  yaw,
  talking,
}: {
  look: AvatarConfig;
  at: [number, number];
  yaw: number;
  talking: boolean;
}) {
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, yaw, 0]}>
      <Suspense fallback={null}>
        <Chibi config={cfg} motion={talking ? "talking" : "idle"} expression="happy" />
      </Suspense>
    </group>
  );
}

/** すわって いる 人（yaw が 変わると ゆっくり 向きを 変える）。 */
function Seated({
  look: cfg,
  pos,
  yaw,
  talking,
  chest,
}: {
  look: AvatarConfig;
  pos: V3;
  yaw: number;
  talking: boolean;
  chest?: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  // 向きは はじめだけ props で 決め、あとは 毎フレーム ゆっくり 回す（props で 一気に 変えない）
  const [yaw0] = useState(yaw);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    let d = yaw - g.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y += d * Math.min(1, dt * 5);
  });
  return (
    <group ref={ref} position={pos} rotation={[0, yaw0, 0]}>
      <Suspense fallback={null}>
        <Chibi
          config={cfg}
          motion={talking ? "talking" : "idle"}
          seated
          expression="happy"
          chest={chest}
        />
      </Suspense>
    </group>
  );
}

/** 料理の 絵（3D の 料理が 無い 物）。おぼんの 上に 少し 起こして 置く。 */
function FoodPhoto({ img }: { img: string }) {
  const tex = useTexture(`${import.meta.env.BASE_URL}img/foods/${img}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (
    <mesh position={[0, 0.13, -0.02]} rotation={[-0.9, 0, 0]}>
      <planeGeometry args={[0.3, 0.3]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}
