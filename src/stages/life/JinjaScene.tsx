import charactersJson from "@content/characters.json";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { JpProp } from "@/factory/jp-props";
import { Panorama } from "@/factory/art";
import { Halos, type Halo } from "@/factory/atmosphere";
import { Foliage } from "@/factory/foliage";
import { FLAT, merge } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { drawRuby, measureRuby } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { useMarine } from "@/lib/marine";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board } from "@/stages/life/InariScene";
import {
  DRAWER,
  drawerAt,
  drawersGeo,
  emaGeo,
  emakakeGeo,
  furuiBoxGeo,
  fenceGeo,
  juyoshoGeo,
  LANTERNS,
  kadomatsuGeo,
  keidai,
  kujiBoxGeo,
  kujiStickGeo,
  musubiGeo,
  myKujiGeo,
  saisenGeo,
  shimenawaGeo,
  speakerGeo,
  yasumiGeo,
  zenzaiGeo,
  WOODS,
} from "@/stages/life/jinja-parts";
import { HitBox, PanelRows, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { torii } from "@/stages/travel-art/drawing";
import { Komorebi, TravelSun, TreeRays } from "@/stages/travel-art/light";
import { shadesOf, type Shade, type SunBeam } from "@/stages/travel-art/sun";
import { Surface } from "@/stages/travel-art/surfaces";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * 初詣の 神社（docs/design/13_週ごとの並び.md §22）。作り物の 神社なので 名前を 付けない。
 * 鳥居 → 放送を 聞く → 右の 列に ならぶ → お参り（見て いるだけでも いい）→ おみくじ → 絵馬 → ぜんざい。
 *
 * 台本との 約束:
 *   地点: start（鳥居の 前）・michi（まん中の 道）・omairi（お参りの 前）・kuji（おみくじの 前）・
 *     ema（絵馬の 前）・seki（赤い いすに 座る）・seki-tatsu（いすの 前に 立つ）
 *   アップ: iriguchi・hendy・hoso・retsu・mae・kuji・hikidashi・kami・musubu・ema・yasumi・hendy-seki
 *   押せる 物: retsu-hidari・retsu-migi・furui-hako・mado（お守りの 窓口）・kuji-bako・hiki-1〜8・
 *     mikuji-1〜4（おみくじの 行）・musubu・emakake
 *   演出（fx）: kuji（箱を ふる。番号の 棒が 出る）・kami（紙を 出す）・musunda・motta・ema（自分の 絵馬を かける）・
 *     zenzai・zenzai-owari・furui（ヘンディさんが 古い お守りを 入れる）
 */
const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const winter = (i: number, coat: string): AvatarConfig => ({
  ...npcLook(i, "casual", { season: "winter" }),
  coat,
  bag: false,
});
const HENDY: AvatarConfig = {
  ...DEFAULT_AVATAR,
  ...LOOKS.find((c) => c.id === "hendy")!.look,
  outfit: "casual",
  casualStyle: "duffle",
  coat: "#3b5b8c",
  bag: false,
  coat2: "#f0dcb6",
  neckwear: "scarf",
  neckColor: "#c98a4a",
  bagStyle: "none",
} as AvatarConfig;
const MATE = winter(4, "#c96f8a");
/** 窓口の 人（白い 服）。 */
const STAFF: AvatarConfig = {
  ...npcLook(1, "casual"),
  figure: "f",
  hairStyle: "lowpony",
  hair: "#241c1a",
  casualStyle: "blouse",
  coat: "#ffffff",
  pants: "#c8392f",
  bag: false,
  hat: "none",
  eyes: "softAlmond",
  mouth: "soft",
  coat2: "#ffffff",
  accessory: "none",
  bottomStyle: "long",
} as AvatarConfig;

const JUYO: V3 = [6.4, 0, -1.2];
const JUYO_YAW = -Math.PI / 2;
/** 台の 上の おみくじ（窓口の 手前がわ）。建物の 中の 座標 → 世界（+z を 向く 形を -x へ 向ける）。 */
const inJuyo = (x: number, y: number, z: number): V3 => [JUYO[0] - z, y, JUYO[2] + x];
const DRAWERS: V3 = inJuyo(-1.25, 1.0, -0.2);
const KUJI_BOX: V3 = inJuyo(-0.05, 1.0, 0.22);
const FURUI: V3 = [-5.4, 0, 0.4];
const MUSUBI: V3 = [5.9, 0, -7.4];
const EMA: V3 = [-5.9, 0, -6.6];
const YASUMI: V3 = [-6.2, 0, 7.0];
/** 休む 所の 台で、すわる 所（ひざから 下が 台の 前に 出る）。 */
const SIT_Z = 0.17;
const HOSO: V3 = [3.1, 0, 5.2];
const HALL_Z = -19.6;
const SAISEN_Z = -11.4;
const KAMI: V3 = [3.55, 1.35, -3.9];
const KAMI_YAW = -0.75;
const KAMI_SIZE: [number, number] = [1.05, 1.35];
const NUMBERS = [
  "hatsumode.kuji.n1",
  "hatsumode.kuji.n2",
  "hatsumode.kuji.n3",
  "hatsumode.kuji.n4",
  "hatsumode.kuji.n5",
  "hatsumode.kuji.n6",
  "hatsumode.kuji.n7",
  "hatsumode.kuji.n8",
] as const satisfies readonly UiKey[];

/** 元日の 朝の 低い 日ざし（左の 前から）。 */
const SUN = [-10, 7, 6.4] as const;
const SHADES: readonly Shade[] = [
  ...shadesOf(WOODS, SUN),
  [-5.4, 12.2, 3.2, 0.9],
  [-0.8, 13.6, 3.0, 0.8],
  [5.6, 10.2, 3.2, 0.85],
  [-6.4, 3.6, 3.2, 0.9],
  [1.6, -0.6, 3.2, 0.7],
  [-3.2, -8.6, 3.0, 0.8],
  [6.2, -9.8, 3.2, 0.85],
];
const RAYS: readonly SunBeam[] = [
  [-6.4, -11.4, 1.6],
  [-3.4, -10.6, 1.0],
  [3.8, -12.2, 1.5],
  [7.2, -9.4, 1.4],
];
/** 小さい 白い ちょうちんの 列と、石の 灯ろうの 明かり。 */
const TORO: readonly Halo[] = [
  [-3.1, 1.25, -8.6, 0.55, "#ffcf86"],
  [3.1, 1.25, -8.6, 0.55, "#ffcf86"],
  [-3.1, 1.25, 2.2, 0.5, "#ffcf86"],
];
const GLOWS = {
  normal: [...LANTERNS.map(([x, y, z]): Halo => [x, y, z, 0.5, "#ffc978"]), ...TORO],
  low: TORO,
};

function friendSpots(section: string): { p: V3; yaw: number; sit?: boolean }[] {
  if (section === "s03-omairi")
    return [
      { p: [2.35, 0, -9.6], yaw: Math.PI },
      { p: [3.0, 0, -8.7], yaw: Math.PI },
    ];
  if (section === "s04-omikuji")
    return [
      { p: [4.0, 0, -0.6], yaw: 2.2 },
      { p: [3.4, 0, 0.4], yaw: 2.0 },
    ];
  if (section === "s05-ema")
    return [
      { p: [-4.0, 0, -4.4], yaw: -2.4 },
      { p: [-6.9, 0, -4.9], yaw: Math.PI },
    ];
  if (section === "s06-zenzai")
    return [
      { p: [YASUMI[0] + 0.95, 0, YASUMI[2] + SIT_Z], yaw: -0.35, sit: true },
      { p: [YASUMI[0] - 1.05, 0, YASUMI[2] + SIT_Z], yaw: 0.35, sit: true },
    ];
  return [
    { p: [1.05, 0, 9.3], yaw: -0.35 },
    { p: [-1.25, 0, 9.0], yaw: 0.4 },
  ];
}

export function JinjaScene() {
  useSceneLayout({
    anchors: {
      start: { pos: [0, 0, 11.4], yaw: Math.PI },
      michi: { pos: [0.4, 0, 3.4], yaw: Math.PI },
      omairi: { pos: [1.15, 0, -9.9], yaw: Math.PI },
      kuji: { pos: [4.7, 0, -2.0], yaw: Math.PI / 2 },
      ema: { pos: [-5.3, 0, -4.9], yaw: Math.PI },
      seki: { pos: [YASUMI[0] - 0.05, 0, YASUMI[2] + SIT_Z], yaw: 0 },
      "seki-tatsu": { pos: [YASUMI[0] + 0.2, 0, YASUMI[2] + 1.2], yaw: 0.4 },
      // ヒントで 見る 所（答えは 指さない）
      retsu: { pos: [0, 1.0, 1.2], yaw: 0 },
      tana: { pos: [DRAWERS[0], 1.75, DRAWERS[2]], yaw: 0 },
      kami: { pos: [KAMI[0], KAMI[1] + 0.85, KAMI[2]], yaw: 0 },
    },
    walk: [{ minX: -9, maxX: 9, minZ: -10.1, maxZ: 13 }],
    blocks: [
      { minX: -0.12, maxX: 0.12, minZ: -9.1, maxZ: 1.1 },
      { minX: JUYO[0] - 0.55, maxX: 9, minZ: JUYO[2] - 3.1, maxZ: JUYO[2] + 3.1 },
      { minX: FURUI[0] - 0.6, maxX: FURUI[0] + 0.5, minZ: FURUI[2] - 0.7, maxZ: FURUI[2] + 0.7 },
      {
        minX: MUSUBI[0] - 1.6,
        maxX: MUSUBI[0] + 1.6,
        minZ: MUSUBI[2] - 0.4,
        maxZ: MUSUBI[2] + 0.4,
      },
      { minX: EMA[0] - 1.6, maxX: EMA[0] + 1.6, minZ: EMA[2] - 0.4, maxZ: EMA[2] + 0.4 },
      {
        minX: YASUMI[0] - 1.8,
        maxX: YASUMI[0] + 1.8,
        minZ: YASUMI[2] - 1,
        maxZ: YASUMI[2] + 0.5,
      },
      { minX: HOSO[0] - 0.25, maxX: HOSO[0] + 0.25, minZ: HOSO[2] - 0.25, maxZ: HOSO[2] + 0.25 },
      { minX: -2.6, maxX: -1.7, minZ: 7.4, maxZ: 8.4 },
      { minX: 1.7, maxX: 2.6, minZ: 7.4, maxZ: 8.4 },
    ] as Rect[],
    shots: {
      iriguchi: { pos: [0.5, 1.9, 14.2], look: [0, 2.5, 2], fov: 62 },
      hendy: { pos: [0.15, 1.25, 11.0], look: [0.95, 0.95, 9.3], fov: 46 },
      hoso: { pos: [2.5, 1.9, 9.6], look: [HOSO[0] + 0.05, 1.75, HOSO[2]], fov: 54 },
      retsu: { pos: [0, 3.1, 6.6], look: [0, 0.75, -2.5], fov: 54 },
      // 左の 箱（古い お守り）と、右の 建物が 両方 見える
      hako: { pos: [0.3, 3.3, 7.3], look: [0.4, 0.55, -0.6], fov: 72 },
      mae: { pos: [1.75, 2.15, -5.6], look: [0.15, 1.35, -12.6], fov: 58 },
      kuji: { pos: [3.7, 1.95, -0.9], look: [DRAWERS[0], 1.15, -1.95], fov: 52 },
      hikidashi: {
        pos: [DRAWERS[0] - 1.95, 1.5, DRAWERS[2] - 0.2],
        look: [DRAWERS[0], 1.12, DRAWERS[2] - 0.2],
        fov: 50,
      },
      kami: {
        pos: [KAMI[0] + Math.sin(KAMI_YAW) * 1.75, 1.42, KAMI[2] + Math.cos(KAMI_YAW) * 1.75],
        look: [
          KAMI[0] - Math.cos(KAMI_YAW) * 0.32,
          KAMI[1] - 0.12,
          KAMI[2] + Math.sin(KAMI_YAW) * 0.32,
        ],
        fov: 58,
      },
      musubu: { pos: [4.8, 1.7, -4.4], look: [MUSUBI[0], 1.1, MUSUBI[2]], fov: 50 },
      ema: { pos: [-5.2, 1.6, -3.7], look: [EMA[0], 1.2, EMA[2]], fov: 50 },
      "my-ema": { pos: [EMA[0] + 0.1, 0.98, EMA[2] + 1.3], look: [EMA[0], 0.8, EMA[2]], fov: 46 },
      yasumi: { pos: [-4.6, 1.8, 10.3], look: [YASUMI[0], 0.95, YASUMI[2]], fov: 50 },
      "hendy-seki": {
        pos: [YASUMI[0] + 0.2, 1.15, YASUMI[2] + 1.95],
        look: [YASUMI[0] + 0.8, 0.62, YASUMI[2]],
        fov: 50,
      },
    },
    camera: { mode: "follow", distance: 4.2, height: 2.0 },
    bounds: { minX: -10, maxX: 10, minZ: -12, maxZ: 15, maxY: 12 },
    showPlayer: true,
  });

  const low = useSettings((s) => s.quality) === "low";
  const waiting = usePlay((s) => s.waitingFor);
  const section = usePlay((s) => s.sectionId);
  const line = usePlay((s) => s.line);
  const on = (id: string) => waiting === `click:${id}`;
  const later = ["s05-ema", "s06-zenzai"].includes(section);
  const [stick, setStick] = useState(false);
  const [shake, setShake] = useState(0);
  const [paper, setPaper] = useState(false);
  const [tied, setTied] = useState(false);
  const [ema, setEma] = useState(() => usePlay.getState().sectionId === "s06-zenzai");
  /** 学生が 絵馬に 書いた 文（端末に のこって いる 物）。 */
  const wish = useMarine((s) => s.texts["hatsumode-ema:negai"] ?? "");
  const [zenzai, setZenzai] = useState(false);
  const [old, setOld] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "kuji") {
          playSfx("kuji");
          setShake(performance.now());
          window.setTimeout(() => setStick(true), 1000);
        }
        if (id === "kami") {
          playSfx("card");
          setPaper(true);
        }
        if (id === "musunda" || id === "motta") {
          playSfx("ok");
          setPaper(false);
          setTied(id === "musunda");
        }
        if (id === "ema") {
          playSfx("ok");
          setEma(true);
        }
        if (id === "zenzai") setZenzai(true);
        if (id === "zenzai-owari") setZenzai(false);
        if (id === "furui") {
          playSfx("card");
          setOld(true);
        }
        if (id === "coin") playSfx("coin");
        if (id === "suzu") playSfx("suzu");
      }),
    [],
  );

  const geo = useMemo(
    () => ({
      fence: fenceGeo(low),
      torii: merge(torii(3.5, 4.25, 0.19, true)),
      kadomatsu: kadomatsuGeo(),
      shimenawa: shimenawaGeo(3.0, low),
      shimenawaBig: shimenawaGeo(4.4, low),
      juyosho: juyoshoGeo(),
      drawers: drawersGeo(),
      musubi: musubiGeo(low),
      emakake: emakakeGeo(),
      ema: emaGeo("#3f86c8"),
      emaPlain: emaGeo("#3f86c8", true),
    }),
    [low],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g.dispose();
    },
    [geo],
  );

  const friends = friendSpots(section);
  const queue = section !== "s06-zenzai";

  return (
    <>
      <TravelSun at={SUN} color="#ffd9a0" power={4.1} sky="#bdd6ff" ground="#eee4d6" air={1.8} />
      <fog attach="fog" args={["#dfeaf6", 30, 108]} />
      {/* 元日の 朝の すんだ 空（上は こい 青、地平線は 朝日の 色） */}
      <SkyDome
        top="#3f8fdc"
        mid="#a9d6f7"
        bottom="#fff0dc"
        clouds={0.5}
        cloudColor="#fffaf2"
        sun="#ffe2ae"
      />
      <Panorama name="horizon-satoyama" radius={92} height={46} y={-3} repeat={3} />
      <Foliage trees={WOODS} />
      <mesh geometry={geo.fence} material={FLAT} raycast={() => null} />
      <Surface surf="asphalt" draw={keidai} extent={[-11, -14, 11, 16]} y={0.012} dark={0.55} />
      <Komorebi
        extent={[-19, -24, 19, 17]}
        shades={SHADES}
        shade="#b0b2d8"
        light="#ffe9bf"
        glow="#ffedcc"
        gain={1.12}
      />
      <TreeRays beams={RAYS} sun={SUN} color="#ffe2a8" strength={0.3} />
      <Halos at={GLOWS[low ? "low" : "normal"]} strength={0.5} />
      <WalkSurface size={[20, 26]} center={[0, 1.5]} />

      {/* 鳥居（門松つき）・こま犬・灯ろう・お参りの 建物 */}
      {/* 鳥居と お参りの 建物は、そろってから 幕を 開ける（しめ縄だけが ういて 見えない ように） */}
      <mesh geometry={geo.torii} material={FLAT} position={[0, 0, 7.9]} raycast={() => null} />
      <JpProp url="shrine/hall" position={[0, 0, HALL_Z]} scale={[1.15, 1.05, 1.05]} />
      <Suspense fallback={null}>
        <JpProp url="shrine/komainu" position={[0, 0, 4.4]} scale={[1.7, 1, 1]} />
        {[-3.1, 3.1].map((x) => (
          <JpProp key={x} url="shrine/lantern" position={[x, 0, -8.6]} />
        ))}
        <JpProp url="shrine/lantern" position={[-3.1, 0, 2.2]} />
        <JpProp url="shrine/chozubachi" position={[-3.4, 0, 9.6]} scale={1.1} />
      </Suspense>
      <mesh
        geometry={geo.shimenawa}
        material={FLAT}
        position={[0, 3.28, 8.14]}
        raycast={() => null}
      />
      {[-1, 1].map((s) => (
        <mesh
          key={s}
          geometry={geo.kadomatsu}
          material={FLAT}
          position={[s * 2.15, 0, 8.7]}
          raycast={() => null}
        />
      ))}
      <mesh
        geometry={geo.shimenawaBig}
        material={FLAT}
        position={[0, 3.35, HALL_Z + 6.75]}
        raycast={() => null}
      />
      <mesh geometry={saisenGeo} material={FLAT} position={[0, 0, SAISEN_Z]} raycast={() => null} />

      {/* 放送の スピーカーと 案内の 板 */}
      <mesh geometry={speakerGeo} material={FLAT} position={HOSO} raycast={() => null} />
      <Board
        position={[HOSO[0], 1.6, HOSO[2] + 0.12]}
        size={[1.15, 0.42]}
        text={t("hatsumode.sign.hoso")}
        bg="#ffffff"
        fg="#2a2523"
      />

      {/* お参りの 列（右と 左。放送を 聞いた 人は 右に ならぶ） */}
      {([-1, 1] as const).map((s) => (
        <Interactable
          key={s}
          id={s > 0 ? "retsu-migi" : "retsu-hidari"}
          marker={[s * 1.1, 1.15, 1.9]}
          disabled={!on("retsu-migi")}
        >
          {on("retsu-migi") && (
            <>
              <mesh position={[s * 1.1, 0.04, 1.9]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.42, 0.56, 28]} />
                <meshBasicMaterial color="#1f7fc9" />
              </mesh>
              <HitBox position={[s * 1.1, 0.3, 1.9]} size={[1.5, 0.6, 1.4]} />
            </>
          )}
        </Interactable>
      ))}
      {queue && <Queue low={low} />}

      {/* 古い お守りの 箱（左） */}
      <Interactable
        id="furui-hako"
        approach={[FURUI[0] + 1.3, FURUI[2]]}
        marker={[FURUI[0], 1.35, FURUI[2]]}
        disabled={!on("furui-hako")}
      >
        <mesh
          geometry={furuiBoxGeo}
          material={FLAT}
          position={FURUI}
          rotation={[0, Math.PI / 2, 0]}
        />
      </Interactable>
      <Board
        position={[FURUI[0] - 0.75, 1.55, FURUI[2]]}
        rotationY={Math.PI / 2}
        size={[1.5, 0.44]}
        text={t("hatsumode.sign.furui")}
        bg="#ffffff"
        fg="#2a2523"
        post
      />
      {old && (
        <mesh position={[FURUI[0] + 0.12, 0.98, FURUI[2]]} rotation={[0.3, 0.6, 0.2]}>
          <boxGeometry args={[0.13, 0.05, 0.18]} />
          <meshStandardMaterial color="#d9483b" />
        </mesh>
      )}

      {/* お守りと おみくじの 建物（右） */}
      <Interactable
        id="mado"
        approach={[JUYO[0] - 1.5, JUYO[2] + 1.2]}
        marker={inJuyo(1.45, 1.75, 0.3)}
        disabled={!(on("mado") || on("furui-hako"))}
      >
        <mesh geometry={geo.juyosho} material={FLAT} position={JUYO} rotation={[0, JUYO_YAW, 0]} />
      </Interactable>
      <Board
        position={inJuyo(1.45, 2.42, 0.5)}
        rotationY={JUYO_YAW}
        size={[1.7, 0.46]}
        text={t("hatsumode.sign.omamori")}
        bg="#a8322a"
        fg="#ffffff"
      />
      <Board
        position={inJuyo(-1.25, 2.42, 0.5)}
        rotationY={JUYO_YAW}
        size={[1.7, 0.46]}
        text={t("hatsumode.sign.omikuji")}
        bg="#a8322a"
        fg="#ffffff"
      />
      <WordSpot
        word="omamori"
        position={inJuyo(1.45, 2.42, 0.53)}
        size={[0.1, 0.42]}
        markerUp={0.34}
      />
      <WordSpot
        word="omikuji"
        position={inJuyo(-1.25, 2.42, 0.53)}
        size={[0.1, 0.42]}
        markerUp={0.34}
      />
      <group position={[JUYO[0] + 0.85, 0.16, JUYO[2] + 1.3]} rotation={[0, JUYO_YAW, 0]}>
        <Chibi config={STAFF} motion={line?.who === "people" ? "talking" : "idle"} />
      </group>
      <group position={[JUYO[0] + 0.85, 0.16, JUYO[2] - 0.15]} rotation={[0, JUYO_YAW, 0]}>
        <Chibi config={{ ...STAFF, hairStyle: "bun" } as AvatarConfig} motion="idle" phase={0.5} />
      </group>

      {/* おみくじ: 箱を ふる → 番号の 引き出し → 紙 */}
      <Interactable
        id="kuji-bako"
        approach={[4.7, KUJI_BOX[2]]}
        marker={[KUJI_BOX[0], 1.62, KUJI_BOX[2]]}
        disabled={!on("kuji-bako")}
      >
        <KujiBox since={shake} stick={stick && section === "s04-omikuji"} />
        <HitBox position={[KUJI_BOX[0], 1.2, KUJI_BOX[2]]} size={[0.45, 0.6, 0.45]} />
      </Interactable>
      <group position={DRAWERS} rotation={[0, JUYO_YAW, 0]}>
        <mesh geometry={geo.drawers} material={FLAT} raycast={() => null} />
        {NUMBERS.map((key, i) => {
          const [x, y, z] = drawerAt(i);
          return (
            <Board
              key={key}
              position={[x, y + 0.03, z + 0.045]}
              size={[0.32, 0.13]}
              text={t(key)}
              bg="#ffffff"
              fg="#2a2523"
            />
          );
        })}
      </group>
      {NUMBERS.map((key, i) => {
        const [x, y, z] = drawerAt(i);
        const at: V3 = [DRAWERS[0] - z, DRAWERS[1] + y, DRAWERS[2] + x];
        return (
          <Interactable
            key={key}
            id={`hiki-${i + 1}`}
            marker={[at[0] - 0.05, at[1] - DRAWER.h * 0.36, at[2]]}
            disabled={!on("hiki-6")}
          >
            <HitBox position={at} size={[0.12, DRAWER.h * 0.94, DRAWER.w * 0.94]} />
          </Interactable>
        );
      })}
      {paper && (
        <>
          <TextPanel
            position={KAMI}
            rotationY={KAMI_YAW}
            size={KAMI_SIZE}
            title={t("hatsumode.kami.title")}
            titleH={0.24}
            center
            post={false}
            frame="#d8c9a8"
            head="#a8322a"
            lines={([1, 2, 3, 4] as const).map((n) => ({
              text: t(`hatsumode.kami.${n}` as UiKey),
            }))}
          />
          <PanelRows
            ids={["mikuji-1", "mikuji-2", "mikuji-3", "mikuji-4"]}
            enabled={on("mikuji-2") || on("mikuji-3")}
            position={KAMI}
            rotationY={KAMI_YAW}
            size={KAMI_SIZE}
            titleH={0.24}
          />
        </>
      )}

      {/* おみくじを 結ぶ 所・絵馬を かける 所 */}
      <Interactable
        id="musubu"
        approach={[MUSUBI[0] - 0.4, MUSUBI[2] + 1.3]}
        marker={[MUSUBI[0], 1.35, MUSUBI[2] + 0.1]}
        disabled={!on("musubu")}
      >
        <mesh geometry={geo.musubi} material={FLAT} position={MUSUBI} />
        <HitBox position={[MUSUBI[0], 1.0, MUSUBI[2]]} size={[2.8, 1.6, 0.2]} />
      </Interactable>
      {(tied || (later && tied)) && (
        <mesh
          geometry={myKujiGeo}
          material={FLAT}
          position={[MUSUBI[0], 1.1, MUSUBI[2] + 0.03]}
          raycast={() => null}
        />
      )}
      <Interactable
        id="emakake"
        approach={[EMA[0] + 0.3, EMA[2] + 1.4]}
        marker={[EMA[0], 1.1, EMA[2] + 0.2]}
        disabled={!on("emakake")}
      >
        <mesh geometry={geo.emakake} material={FLAT} position={EMA} />
        <HitBox position={[EMA[0], 1.1, EMA[2]]} size={[2.7, 1.4, 0.2]} />
      </Interactable>
      {ema && <MyEma plank={wish ? geo.emaPlain : geo.ema} text={wish} />}
      <Board
        position={[EMA[0] + 2.1, 1.35, EMA[2] + 0.2]}
        rotationY={0.1}
        size={[0.9, 0.42]}
        text={t("hatsumode.sign.ema")}
        bg="#ffffff"
        fg="#2a2523"
        post
      />
      <WordSpot word="ema" position={[EMA[0] + 2.1, 1.35, EMA[2] + 0.24]} size={[0.8, 0.38]} />

      {/* 休む 所（ぜんざい） */}
      <mesh geometry={yasumiGeo} material={FLAT} position={YASUMI} raycast={() => null} />
      <Board
        position={[YASUMI[0] - 2.5, 1.45, YASUMI[2] + 0.3]}
        rotationY={0.3}
        size={[1.3, 0.46]}
        text={t("hatsumode.sign.zenzai")}
        bg="#a8322a"
        fg="#ffffff"
        post
      />
      {zenzai &&
        [0.42, 1.35, -0.6].map((dx) => (
          <mesh
            key={dx}
            geometry={zenzaiGeo}
            material={FLAT}
            position={[YASUMI[0] + dx, 0.247, YASUMI[2] + 0.16]}
            scale={1.25}
            raycast={() => null}
          />
        ))}

      {/* 会社の 人（冬の 上着） */}
      {[HENDY, MATE].map((config, i) => {
        const f = friends[i]!;
        const talking = i === 0 ? line?.who === "hendy" : line?.who === "people";
        const motion: ChibiMotion = f.sit
          ? talking
            ? "talking"
            : "sitting"
          : talking
            ? "talking"
            : "idle";
        return (
          <group key={i} position={f.p} rotation={[0, f.yaw, 0]}>
            <Chibi
              config={config}
              motion={motion}
              seated={f.sit}
              expression="happy"
              phase={i * 0.4}
            />
          </group>
        );
      })}
      <Walkers
        seed={5}
        people={[
          {
            from: [-3.6, 10],
            to: [-3.9, 3.2],
            speed: 0.6,
            at: 0.3,
            look: winter(12, "#7a8f5a"),
            holding: null,
          },
          {
            from: [3.9, 4.2],
            to: [4.2, 9.5],
            speed: 0.55,
            at: 0.6,
            look: winter(15, "#b88a4a"),
            holding: null,
          },
          ...(low
            ? []
            : (
                [
                  [-1.35, 6.6, -0.9, 0.2, 21, "#a86a8f"],
                  [0.95, 6.9, 1.2, 1.4, 24, "#5f8f8a"],
                  [-2.9, 7.2, -3.0, 0.4, 27, "#c98f4f"],
                  [3.0, 6.4, 2.6, 1.0, 30, "#7a86c0"],
                ] as const
              ).map(([x, z, x2, z2, n, coat], i) => ({
                from: [x, z] as [number, number],
                to: [x2, z2] as [number, number],
                speed: 0.42 + i * 0.05,
                at: 0.2 * i,
                look: winter(n, coat),
                holding: null,
              }))),
          {
            from: [-3.4, -3.2],
            to: [-3.4, 2.2],
            speed: 0.55,
            at: 0.1,
            look: winter(18, "#6b7fb0"),
            holding: null,
          },
        ]}
      />
      <Ready />
    </>
  );
}

/** 自分の 絵馬。書いた 文が そのまま のる。 */
const EMA_K = 2;
const EMA_W = 0.31 * EMA_K;
const EMA_H = 0.185 * EMA_K;
function MyEma({ plank, text }: { plank: THREE.BufferGeometry; text: string }) {
  return (
    <group position={[EMA[0], 1.2, EMA[2] + 0.12]}>
      <mesh geometry={plank} material={FLAT} scale={EMA_K} raycast={() => null} />
      {text && (
        <CanvasPanel
          width={EMA_W}
          height={EMA_H}
          ppm={900}
          position={[0, -0.24 * EMA_K, 0.021 * EMA_K]}
          fontText={text}
          deps={[text]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#f0d3a4";
            ctx.fillRect(0, 0, w, h);
            const o = { color: "#3a2a20", rubyColor: "#0a6bd6" };
            // 入る 大きさまで 小さく して、何行かに 分ける
            let size = h * 0.24;
            let lines = wrapRuby(ctx, text, w * 0.92, { ...o, size });
            while (lines.length * size * 1.75 > h * 0.96 && size > h * 0.09) {
              size *= 0.9;
              lines = wrapRuby(ctx, text, w * 0.92, { ...o, size });
            }
            const step = size * 1.75;
            const top = (h - step * lines.length) / 2;
            lines.forEach((l, i) =>
              drawRuby(ctx, l, w / 2, top + step * (i + 0.8), { ...o, size, align: "center" }),
            );
          }}
        />
      )}
    </group>
  );
}
/** 空白の 所（無ければ 字の 間）で 行を 分ける。 */
function wrapRuby(
  ctx: CanvasRenderingContext2D,
  text: string,
  max: number,
  o: Parameters<typeof measureRuby>[2],
): string[] {
  const out: string[] = [];
  let now = "";
  const words = text
    .split(/[ \u3000]+/)
    .flatMap((w) => (measureRuby(ctx, w, o) > max ? [...w] : [w]));
  for (const w of words) {
    const next = now ? `${now}${w.length === 1 ? "" : " "}${w}` : w;
    if (now && measureRuby(ctx, next, o) > max) {
      out.push(now);
      now = w;
    } else now = next;
  }
  if (now) out.push(now);
  return out;
}

/** おみくじの 箱（ふると ゆれて、番号の 棒が 出る）。 */
function KujiBox({ since, stick }: { since: number; stick: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const s = since ? (performance.now() - since) / 1000 : 9;
    const k = s < 1 ? Math.sin(s * 34) * 0.32 : 0;
    g.rotation.z = k;
    g.position.y = KUJI_BOX[1] + (s < 1 ? 0.12 : 0);
  });
  return (
    <group ref={ref} position={KUJI_BOX} rotation={[0, JUYO_YAW, 0]}>
      <mesh geometry={kujiBoxGeo} material={FLAT} />
      {stick && (
        <>
          <mesh geometry={kujiStickGeo} material={FLAT} />
          <Board
            position={[0, 0.64, 0]}
            size={[0.46, 0.2]}
            text={t("hatsumode.kuji.n6")}
            bg="#ffffff"
            fg="#2a2523"
          />
        </>
      )}
    </group>
  );
}

/** お参りの 列の 人（右は お参りに 行く 人、左は 帰る 人）。 */
function Queue({ low }: { low: boolean }) {
  const list = useMemo(() => {
    const coats = ["#8a5a6b", "#4f6f8f", "#c9a24a", "#5f8a6a", "#a85a4a", "#6a5f8f"];
    const go = Array.from({ length: low ? 5 : 9 }, (_, i) => ({
      p: [0.8 + (i % 2) * 0.75, 0, -7.6 + Math.floor(i / 2) * 1.55 + (i % 2) * 0.3] as V3,
      look: winter(22 + i, coats[i % 6]!),
    }));
    return go;
  }, [low]);
  return (
    <Suspense fallback={null}>
      {list.map((q, i) => (
        <group key={i} position={q.p} rotation={[0, Math.PI, 0]}>
          <Chibi
            detail="far"
            config={q.look}
            motion={i % 4 === 3 ? "talking" : "idle"}
            phase={i * 0.17}
          />
        </group>
      ))}
      <Walkers
        seed={41}
        people={[
          {
            from: [-1.1, -9],
            to: [-1.3, 6],
            speed: 0.6,
            at: 0.4,
            look: winter(33, "#7a6a8f"),
            holding: null,
          },
        ]}
      />
    </Suspense>
  );
}
