import { FirstFrame } from "@/three/FirstFrame";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { ContactShadow } from "@/factory/wood-texture";
import { playSfx } from "@/lib/audio";
import { logAnswer } from "@/lib/answers";
import { outfitEvent, plazaLook } from "@/lib/outfit";
import { questEvents } from "@/stages/events";
import {
  faceShapeOf,
  useGame,
  useSettings,
  type AccessoryStyle,
  type BagStyle,
  type CasualStyle,
  type CheekStyle,
  type EyebrowStyle,
  type FaceMark,
  type FaceShape,
  type GlassesStyle,
  type HairStyle,
  type HatStyle,
  type Kigurumi,
  type MouthStyle,
  type NeckwearStyle,
  type NoseStyle,
} from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import {
  bagStyleOf,
  bottomOf,
  casualStyleOf,
  cheekOf,
  glassesStyleOf,
  shoeTypeOf,
} from "@/three/avatar-parts";
import {
  HAIR_GROUPS,
  buildRandomAvatar,
  pickCoord,
  recommendationsFor,
  type AvatarPreset,
  type HairGroup,
  type PresetFigure,
} from "@/three/avatar-presets";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { drawEyePair, paintFaceCrop, type Expression, type FaceCrop } from "@/three/chibi";
import { loadFaceAtlas, type AvatarLook as AvatarConfig, type EyeMotif } from "@/three/face-parts";
import { changeClothes, wornNow } from "@/stages/wear";
import { usePlay } from "@/stages/play-store";
import { EYE_DESIGNS, EYE_GROUPS, eyeDesignOf } from "@/three/eye-designs";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { avatarVoiceGender } from "@/lib/speaker-voices";
import { IconCheck } from "@/ui/icons";

/**
 * キャラクターメイキング（アバターづくり）。
 * どうぶつの森のような、明るくパステルな 着がえスタジオと、目・まゆ・鼻・口・ほっぺ・ぼうし・
 * めがね・クロマー・着ぐるみ・バッグ・ポーズ確認で、自分だけの個性を 楽しく作れる。
 *
 * mode="today": 入社式の 日の 着がえ（朝の 家と、会場の 鏡）。服は どれでも 選べる（tomy さん 2026-12-11「どんな服でも選べるようにする。
 * みんなが何を選ぶか（変な服も）を見るのも楽しい」）。案内の「スーツで 来て ください。」を 上に 出すだけで、止めない。
 * 選んだ 時点では 判定しない。会場で ヘンディさんが ツッコミ、スーツに 着がえて もらう（tomy さん 2026-12-15。
 * docs/design/12_1日目の流れ.md §1-1-2）。おまかせは 服だけを 変える（男女で コーデが ちがう）。
 */

type Category = "presets" | "face" | "hair" | "outfit" | "items";

type SubTab =
  | "presets"
  | "faceShape"
  | "skin"
  | "eyes"
  | "eyebrow"
  | "nose"
  | "mouth"
  | "cheek"
  | "hairStyle"
  | "hair"
  | "outfit"
  | "figure"
  | "colors"
  | "shoes"
  | "bag"
  | "hat"
  | "glasses"
  | "neckwear"
  | "accessory";

const BASE = import.meta.env.BASE_URL;

type BackdropId = "rainbow" | "sakura" | "mint" | "sunset" | "cyber";

const BACKDROPS: Record<
  BackdropId,
  { label: UiKey; css: string; dot: string; mat: string; ring: string; rim: string }
> = {
  rainbow: {
    label: "avatar.bg.rainbow",
    css: `url(${BASE}img/ui/pastel-sky.webp) center/cover no-repeat, radial-gradient(circle at 50% 24%, #e6f7ff 0%, #c4ebff 60%, #ffe6f2 100%)`,
    dot: "linear-gradient(135deg,#ff9fc5,#ffe478,#7ddbb0,#6bc8ff)",
    mat: "#fff4df",
    ring: "#6fd4ff",
    rim: "#e8f8ff",
  },
  sakura: {
    label: "avatar.bg.sakura",
    css: "radial-gradient(circle at 50% 24%, #fff8fa 0%, #ffe1ee 46%, #d9eeff 100%)",
    dot: "#ffb7d5",
    mat: "#f7e3c4",
    ring: "#ff9fc5",
    rim: "#ffd6ea",
  },
  mint: {
    label: "avatar.bg.mint",
    css: "radial-gradient(circle at 50% 24%, #fffef5 0%, #dff7ea 50%, #cde9f7 100%)",
    dot: "#7ddbb0",
    mat: "#f0d8b2",
    ring: "#67c995",
    rim: "#d8ffea",
  },
  sunset: {
    label: "avatar.bg.sunset",
    css: "radial-gradient(circle at 50% 24%, #fff5df 0%, #ffd5b8 48%, #d9c8f2 100%)",
    dot: "#ffb07c",
    mat: "#f2d2a9",
    ring: "#ff9870",
    rim: "#ffe0b8",
  },
  cyber: {
    label: "avatar.bg.cyber",
    css: "radial-gradient(circle at 50% 28%, #3a7bff 0%, #0d327d 62%, #061842 100%)",
    dot: "#38e1ff",
    mat: "#1a4a9e",
    ring: "#38e1ff",
    rim: "#8ae8ff",
  },
};

const POSES: { id: ChibiMotion; label: UiKey; expr?: Expression }[] = [
  { id: "idle", label: "avatar.pose.idle" },
  { id: "wave", label: "avatar.pose.wave", expr: "happy" },
  { id: "cheer", label: "avatar.pose.cheer", expr: "happy" },
  { id: "walk", label: "avatar.pose.walk" },
  { id: "bow", label: "avatar.pose.bow" },
  { id: "twirl", label: "avatar.pose.twirl", expr: "happy" },
];

const FACE_SHAPES: { id: FaceShape; label: UiKey; detail: UiKey; outline: string }[] = [
  {
    id: "classic",
    label: "avatar.faceShape.classic",
    detail: "avatar.faceShape.classicNote",
    outline: "M24 4C13 4 5 11 4 23c-1 12 9 18 20 18s21-6 20-18C43 11 35 4 24 4Z",
  },
  {
    id: "oval",
    label: "avatar.faceShape.oval",
    detail: "avatar.faceShape.ovalNote",
    outline: "M24 3C14 3 8 11 8 23c0 12 7 20 16 20s16-8 16-20C40 11 34 3 24 3Z",
  },
  {
    id: "softTaper",
    label: "avatar.faceShape.softTaper",
    detail: "avatar.faceShape.softTaperNote",
    outline: "M24 4C13 4 5 11 5 21c0 9 7 15 14 20 3 2 7 2 10 0 7-5 14-11 14-20C43 11 35 4 24 4Z",
  },
];

const PRESET_FILTERS: { id: PresetFigure; label: UiKey }[] = [
  { id: "all", label: "avatar.presetFigure.all" },
  { id: "f", label: "avatar.presetFigure.f" },
  { id: "m", label: "avatar.presetFigure.m" },
];

function EyePair({
  style,
  skin,
  iris,
  motif,
}: {
  style: AvatarConfig["eyes"];
  skin: string;
  iris?: string;
  motif?: EyeMotif | "classic";
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    let live = true;
    void loadFaceAtlas().then(() => {
      if (!live) return;
      ctx.clearRect(0, 0, 152, 88);
      drawEyePair(ctx, { eyes: style, eyeColor: iris, eyeMotif: motif }, 76, 44, 36, 368);
    });
    return () => {
      live = false;
    };
  }, [style, iris, motif]);
  return (
    <canvas
      ref={ref}
      width={152}
      height={88}
      className="h-11 w-[76px] rounded-[45%]"
      style={{ background: skin }}
      aria-hidden="true"
    />
  );
}

const EYE_COLORS: string[] = [
  "#2d1c16",
  "#5c3524",
  "#9a5a26",
  "#c48d36",
  "#3b84c8",
  "#2c9994",
  "#3d9b5c",
  "#8463bd",
  "#d46691",
  "#b83c4c",
];

const EYEBROW_GROUPS: { label: UiKey; items: [EyebrowStyle, UiKey][] }[] = [
  {
    label: "avatar.browGroup.basic",
    items: [
      ["soft", "avatar.brow.soft"],
      ["thick", "avatar.brow.thick"],
      ["straight", "avatar.brow.straight"],
      ["gentle", "avatar.brow.gentle"],
      ["arch", "avatar.brow.arch"],
      ["sharp", "avatar.brow.sharp"],
    ],
  },
  {
    label: "avatar.browGroup.fun",
    items: [
      ["tsunagari", "avatar.brow.tsunagari"],
      ["gokubuto", "avatar.brow.gokubuto"],
      ["maro", "avatar.brow.maro"],
      ["hachi", "avatar.brow.hachi"],
      ["inazuma", "avatar.brow.inazuma"],
      ["kirekomi", "avatar.brow.kirekomi"],
    ],
  },
];

const NOSES: [NoseStyle, UiKey][] = [
  ["dot", "avatar.nose.dot"],
  ["curve", "avatar.nose.curve"],
  ["triangle", "avatar.nose.triangle"],
  ["button", "avatar.nose.button"],
  ["dots", "avatar.nose.dots"],
  ["side", "avatar.nose.side"],
];

const MOUTHS: [MouthStyle, UiKey][] = [
  ["smile", "avatar.mouth.smile"],
  ["open", "avatar.mouth.open"],
  ["happy", "avatar.mouth.happy"],
  ["cat", "avatar.mouth.cat"],
  ["flat", "avatar.mouth.flat"],
  ["pout", "avatar.mouth.pout"],
  ["grin", "avatar.mouth.grin"],
  ["soft", "avatar.mouth.soft"],
];

const CHEEKS: [CheekStyle, UiKey][] = [
  ["none", "avatar.cheek.none"],
  ["round", "avatar.cheek.round"],
  ["oval", "avatar.cheek.oval"],
  ["lines", "avatar.cheek.lines"],
  ["freckles", "avatar.cheek.freckles"],
  ["gloss", "avatar.cheek.gloss"],
  ["heart", "avatar.cheek.heart"],
];

const FACE_MARKS: [FaceMark, UiKey][] = [
  ["none", "avatar.mark.none"],
  ["bandaid", "avatar.mark.bandaid"],
  ["star", "avatar.mark.star"],
  ["mole", "avatar.mark.mole"],
];

const HAIR_STYLES: [HairStyle, UiKey][] = [
  ["model", "avatar.hs.model"],
  ["spiky", "avatar.hs.spiky"],
  ["side", "avatar.hs.side"],
  ["wavy", "avatar.hs.wavy"],
  ["curly", "avatar.hs.curly"],
  ["buzz", "avatar.hs.buzz"],
  ["center", "avatar.hs.center"],
  ["bob", "avatar.hs.bob"],
  ["long", "avatar.hs.long"],
  ["ponytail", "avatar.hs.ponytail"],
  ["twin", "avatar.hs.twin"],
  ["bun", "avatar.hs.bun"],
  ["halfup", "avatar.hs.halfup"],
  ["braid", "avatar.hs.braid"],
  ["twinbun", "avatar.hs.twinbun"],
  ["shichisan", "avatar.hs.shichisan"],
  ["allback", "avatar.hs.allback"],
  ["twoblock", "avatar.hs.twoblock"],
  ["mohawk", "avatar.hs.mohawk"],
  ["afro", "avatar.hs.afro"],
  ["sidetail", "avatar.hs.sidetail"],
  ["lowpony", "avatar.hs.lowpony"],
  ["hime", "avatar.hs.hime"],
  ["longwave", "avatar.hs.longwave"],
  ["osage", "avatar.hs.osage"],
  ["swirl", "avatar.hs.swirl"],
  ["messy", "avatar.hs.messy"],
  ["topknot", "avatar.hs.topknot"],
  ["mash", "avatar.hs.mash"],
  ["wolf", "avatar.hs.wolf"],
  ["tucked", "avatar.hs.tucked"],
  ["pixie", "avatar.hs.pixie"],
  ["lob", "avatar.hs.lob"],
  ["budtail", "avatar.hs.budtail"],
  ["crown", "avatar.hs.crown"],
  ["perm", "avatar.hs.perm"],
  ["lowpuff", "avatar.hs.lowpuff"],
  ["clipbob", "avatar.hs.clipbob"],
  ["headband", "avatar.hs.headband"],
];

const HATS: [HatStyle, UiKey][] = [
  ["none", "avatar.hat.none"],
  ["cap", "avatar.hat.cap"],
  ["beanie", "avatar.hat.beanie"],
  ["beret", "avatar.hat.beret"],
  ["bucket", "avatar.hat.bucket"],
  ["headphones", "avatar.hat.headphones"],
  ["catears", "avatar.hat.catears"],
  ["crown", "avatar.hat.crown"],
  ["flowerCrown", "avatar.hat.flowerCrown"],
];

const GLASSES_LIST: [GlassesStyle, UiKey][] = [
  ["none", "avatar.gl.none"],
  ["round", "avatar.gl.round"],
  ["square", "avatar.gl.square"],
  ["sunglasses", "avatar.gl.sunglasses"],
  ["star", "avatar.gl.star"],
  ["visor", "avatar.gl.visor"],
];

const NECKWEARS: [NeckwearStyle, UiKey][] = [
  ["none", "avatar.neck.none"],
  ["krama", "avatar.neck.krama"],
  ["scarf", "avatar.neck.scarf"],
  ["bowtie", "avatar.neck.bowtie"],
  ["lanyard", "avatar.neck.lanyard"],
];

const ACCESSORIES: [AccessoryStyle, UiKey][] = [
  ["none", "avatar.acc.none"],
  ["flower", "avatar.acc.flower"],
  ["ribbon", "avatar.acc.ribbon"],
  ["starClip", "avatar.acc.starClip"],
  ["earrings", "avatar.acc.earrings"],
  ["sprout", "avatar.acc.sprout"],
];

const BAGS: [BagStyle, UiKey][] = [
  ["none", "avatar.bag.none"],
  ["backpack", "avatar.bag.backpack"],
  ["bearBag", "avatar.bag.bearBag"],
  ["wings", "avatar.bag.wings"],
  ["laptopBag", "avatar.bag.laptopBag"],
];

const CASUAL_STYLES: [CasualStyle, UiKey][] = [
  ["hoodie", "avatar.cs.hoodie"],
  ["cardigan", "avatar.cs.cardigan"],
  ["tshirt", "avatar.cs.tshirt"],
  ["jacket", "avatar.cs.jacket"],
];

const KIGURUMI: [Kigurumi, UiKey][] = [
  ["bear", "avatar.kig.bear"],
  ["cat", "avatar.kig.cat"],
  ["rabbit", "avatar.kig.rabbit"],
  ["panda", "avatar.kig.panda"],
  ["frog", "avatar.kig.frog"],
  ["shiba", "avatar.kig.shiba"],
];

const SKINS = [
  "#fff0e2",
  "#fde5d0",
  "#fae0c8",
  "#f5d5b8",
  "#f0c9a6",
  "#e8bc96",
  "#ddb086",
  "#d19e72",
  "#c28c62",
  "#ac7750",
  "#8d5d3e",
  "#6d4631",
];

const HAIRS = [
  "#1f1a19",
  "#2e211b",
  "#4a3326",
  "#5e4030",
  "#7a5236",
  "#9a7452",
  "#c9a46c",
  "#e8d29a",
  "#a3a3a3",
  "#ece8e2",
  "#9c3d2c",
  "#e07a5f",
  "#f2a0b8",
  "#9b7fd1",
  "#5b8fd6",
  "#2c3e70",
  "#6fbf9a",
  "#3b2a24",
  "#b07a4a",
  "#f0c36a",
  "#c43c5a",
  "#7fc8e8",
];

const SUITS_OK = ["#1c1e24", "#232f52", "#3a3d45", "#5b616c"];
const SUITS_LOUD = ["#b8312f", "#e8e8e8", "#3f7f4f"];
const TIES = [
  "#1f3f7a",
  "#8a1c2b",
  "#2d5e3a",
  "#5a3e8a",
  "#c9a227",
  "#222222",
  "#e85c7a",
  "#3a8fb7",
  "#d9773b",
];
const SHIRTS = ["#f4f6f8", "#dfefff", "#fff2f7", "#e8f6ea", "#fdf3dc", "#ece6f7"];
const COATS = [
  "#8a8f98",
  "#3b6ea5",
  "#9c3b3b",
  "#4e7d4e",
  "#d8c3a5",
  "#2b2b2b",
  "#f4c7c3",
  "#cfe3c4",
  "#c7dbef",
  "#e6d8f2",
  "#f6e3a8",
  "#ffffff",
  "#7a5a8c",
  "#e8965a",
];
const PANTS = [
  "#3a3d44",
  "#2a3550",
  "#6b5a45",
  "#20232a",
  "#4a6a8a",
  "#c9b79c",
  "#5a6b4a",
  "#8a3a3a",
  "#f2efe8",
];
/** アロハシャツの 地の 色（花の 模様が のる）。 */
const ALOHAS = ["#2f6fb5", "#d9483b", "#2c8a7a", "#f28aa6", "#f6c445", "#5fc3c9", "#24201f"];
/** 服を 選んだ ときの 変え方。アロハは 明るい 地の 色と サンダル、サンタは 黒い ブーツに そろえる。 */
function outfitPatch(o: AvatarConfig["outfit"], cur: AvatarConfig): Partial<AvatarConfig> {
  if (o === "aloha")
    return {
      outfit: o,
      coat: ALOHAS.includes(cur.coat) ? cur.coat : ALOHAS[0]!,
      shoeType: "sandal",
      shoes: "#5b4a3f",
    };
  if (o === "santa") return { outfit: o, shoeType: "leather", shoes: "#24201f" };
  return { outfit: o };
}
const PAJAMAS = ["#a9cdeb", "#f4c7c3", "#cfe3c4", "#e6d8f2", "#f6e3a8", "#f2f2f2", "#9fb8d8"];
const SHOES_SUIT = ["#24201f", "#4a2e20", "#2a2f3a", "#6b4430", "#8a5a3b"];
const SHOES_CASUAL = [
  "#f4f4f2",
  "#24201f",
  "#d94b4b",
  "#3b6ea5",
  "#e8c547",
  "#f6a6b8",
  "#7fc8a0",
  "#8a5a3b",
];
const ITEM_COLORS = [
  "#c83e4d",
  "#3b6ea5",
  "#2c3e70",
  "#2a2d35",
  "#e8965a",
  "#f4c7c3",
  "#6fbf9a",
  "#9b7fd1",
  "#f0c36a",
  "#ffffff",
  "#8a5a3b",
];

const SHOE_TYPES: [NonNullable<AvatarConfig["shoeType"]>, UiKey][] = [
  ["leather", "avatar.shoe.leather"],
  ["sneaker", "avatar.shoe.sneaker"],
  ["sandal", "avatar.shoe.sandal"],
];

const OUTFIT_LABEL: Record<AvatarConfig["outfit"], UiKey> = {
  suit: "avatar.suit",
  casual: "avatar.casual",
  kigurumi: "avatar.kigurumi",
  pajama: "avatar.pajama",
  aloha: "avatar.aloha",
  santa: "avatar.santa",
};

const FIGURES = [
  { label: "avatar.figureM", figure: "m", bottom: "pants" },
  { label: "avatar.figureF", figure: "f", bottom: "skirt" },
  { label: "avatar.figureFP", figure: "f", bottom: "pants" },
] as const satisfies readonly {
  label: UiKey;
  figure: AvatarConfig["figure"];
  bottom: "pants" | "skirt";
}[];

const CATEGORIES: { id: Category; label: UiKey }[] = [
  { id: "presets", label: "avatar.cat.presets" },
  { id: "face", label: "avatar.cat.face" },
  { id: "hair", label: "avatar.cat.hair" },
  { id: "outfit", label: "avatar.cat.outfit" },
  { id: "items", label: "avatar.cat.items" },
];

const SUB_TABS: Record<Category, { id: SubTab; label: UiKey }[]> = {
  presets: [{ id: "presets", label: "avatar.cat.presets" }],
  face: [
    { id: "faceShape", label: "avatar.faceShape" },
    { id: "skin", label: "avatar.skin" },
    { id: "eyes", label: "avatar.eyes" },
    { id: "eyebrow", label: "avatar.eyebrow" },
    { id: "nose", label: "avatar.nose" },
    { id: "mouth", label: "avatar.mouth" },
    { id: "cheek", label: "avatar.blush" },
  ],
  hair: [
    { id: "hairStyle", label: "avatar.hairStyle" },
    { id: "hair", label: "avatar.hair" },
  ],
  outfit: [
    { id: "outfit", label: "avatar.outfit" },
    { id: "figure", label: "avatar.figure" },
    { id: "colors", label: "avatar.colors" },
    { id: "shoes", label: "avatar.shoes" },
    { id: "bag", label: "avatar.bag" },
  ],
  items: [
    { id: "hat", label: "avatar.hat" },
    { id: "glasses", label: "avatar.glasses" },
    { id: "neckwear", label: "avatar.neckwear" },
    { id: "accessory", label: "avatar.accessory" },
  ],
};

/** サブタブごとの カメラの 寄り（体の高さ・距離）。 */
const BACK_VIEW = Math.PI;
const FOCUS: Record<SubTab, { y: number; d: number; up?: number }> = {
  presets: { y: 0.67, d: 2.75 },
  faceShape: { y: 0.89, d: 1.72 },
  skin: { y: 0.88, d: 1.56 },
  eyes: { y: 0.87, d: 1.5 },
  eyebrow: { y: 0.9, d: 1.5 },
  nose: { y: 0.85, d: 1.5 },
  mouth: { y: 0.82, d: 1.5 },
  cheek: { y: 0.85, d: 1.52 },
  hairStyle: { y: 0.86, d: 2.1 },
  hair: { y: 0.9, d: 1.92 },
  outfit: { y: 0.67, d: 2.72 },
  figure: { y: 0.66, d: 2.8 },
  colors: { y: 0.64, d: 2.55 },
  shoes: { y: 0.17, d: 1.25, up: 0.34 },
  bag: { y: 0.62, d: 2.3 },
  hat: { y: 0.95, d: 2.3 },
  glasses: { y: 0.87, d: 1.52 },
  neckwear: { y: 0.66, d: 1.72 },
  accessory: { y: 0.93, d: 2.05 },
};

export function AvatarEditor({
  mode,
  onDone,
  underToolbar = false,
}: {
  mode: "today" | "free";
  onDone: () => void;
  /** ステージの 中で 出す とき。右上の メニューの ボタンに「おまかせ」が かくれない ように、下に ずらして 低く する。 */
  underToolbar?: boolean;
}) {
  const low = useSettings((s) => s.quality === "low");
  const avatar: AvatarConfig = useGame((s) => s.avatar);
  const nickname = useGame((s) => s.profile.nickname);
  const setAvatar = useGame((s) => s.setAvatar);

  // 広場では、まだ 服を 選んで いない 人は ふだんの 服で 立って いる（src/lib/outfit.ts）。着がえの 画面も 同じ 服から 始める
  const inStage = window.location.pathname.includes("/stage/");
  useEffect(() => {
    const saved = useGame.getState().avatar;
    if (mode === "free" && !inStage && plazaLook(saved) !== saved)
      setAvatar({ outfit: plazaLook(saved).outfit });
  }, [mode, inStage, setAvatar]);

  // 入社式の 朝（mode="today"）は 服タブから 開く（e2e と 流れに 合わせる）。自由着がえは おすすめから！
  const [ready, setReady] = useState(false);
  const [cat, setCat] = useState<Category>(mode === "today" ? "outfit" : "presets");
  const [sub, setSub] = useState<SubTab>(mode === "today" ? "outfit" : "presets");
  const [hairGroup, setHairGroup] = useState<HairGroup>("all");
  const [backdrop, setBackdrop] = useState<BackdropId>("rainbow");
  const [pose, setPose] = useState<ChibiMotion>("idle");
  const [viewMode, setViewMode] = useState<"auto" | "face" | "full">("auto");
  const [facing, setFacing] = useState({ angle: 0 });
  const yawTarget = facing.angle;
  // 同じ向きのボタンをもう一度押した場合もドラッグの角度を戻す。
  const setYawTarget = (angle: number) => setFacing({ angle });
  const [sparkleTick, setSparkleTick] = useState(0);
  const [smileFlash, setSmileFlash] = useState(false);
  const [history, setHistory] = useState<AvatarConfig[]>([]);
  const [warn, setWarn] = useState<UiKey | null>(null);

  const smileTimer = useRef<number | null>(null);
  const poseTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (smileTimer.current) window.clearTimeout(smileTimer.current);
      if (poseTimer.current) window.clearTimeout(poseTimer.current);
    },
    [],
  );

  const triggerJoy = (withSmile = true) => {
    setSparkleTick((n) => n + 1);
    if (withSmile) {
      setSmileFlash(true);
      if (smileTimer.current) window.clearTimeout(smileTimer.current);
      smileTimer.current = window.setTimeout(() => setSmileFlash(false), 1100);
    } else {
      if (smileTimer.current) window.clearTimeout(smileTimer.current);
      setSmileFlash(false);
    }
  };

  // v7 以前の未指定も「今までの形」として履歴に残し、部分更新でも元に戻せるようにする。
  const rememberLook = () => {
    setHistory((h) => [
      ...h.slice(-19),
      {
        eyeMotif: undefined,
        eyeColor: undefined,
        outfitBy: undefined,
        ...avatar,
        faceShape: faceShapeOf(avatar.faceShape),
      },
    ]);
  };

  /** 服を 選んだら、台本の 服（wear）を やめて 選んだ 服で 歩く。式の ための 着がえは「自分の ふだんの 服」に しない。 */
  const wearOwn = (patch: Partial<AvatarConfig>): Partial<AvatarConfig> => {
    if (!("outfit" in patch) && !("casualStyle" in patch)) return patch;
    changeClothes();
    if (!("outfit" in patch)) return patch;
    const forCeremony =
      mode === "today" || usePlay.getState().waitingFor?.startsWith("outfit:") === true;
    return { ...patch, outfitBy: forCeremony ? undefined : "self" };
  };

  const set = (patch: Partial<AvatarConfig>, opts?: { quiet?: boolean }) => {
    playSfx("click");
    setWarn(null);
    rememberLook();
    setAvatar(wearOwn(patch));
    const isFaceEdit =
      "faceShape" in patch ||
      "eyes" in patch ||
      "eyeColor" in patch ||
      "eyebrow" in patch ||
      "nose" in patch ||
      "mouth" in patch ||
      "cheek" in patch ||
      "faceMark" in patch;
    if (!opts?.quiet) triggerJoy(!isFaceEdit);
    if (patch.suit && SUITS_LOUD.includes(patch.suit)) setWarn("avatar.loudSuit");
  };

  const undo = () => {
    if (history.length === 0) return;
    playSfx("click");
    const prev = history[history.length - 1]!;
    setHistory((h) => h.slice(0, -1));
    setAvatar(prev);
    setWarn(null);
  };

  const selectCategory = (next: Category) => {
    playSfx("click");
    setCat(next);
    const first = SUB_TABS[next][0]!.id;
    setSub(first);
    setViewMode("auto");
    setYawTarget(first === "bag" ? BACK_VIEW : 0);
    if (next === "face") {
      if (smileTimer.current) window.clearTimeout(smileTimer.current);
      setSmileFlash(false);
    }
  };

  const selectSub = (next: SubTab) => {
    playSfx("click");
    setSub(next);
    setViewMode("auto");
    setYawTarget(next === "bag" ? BACK_VIEW : 0);
  };

  // おすすめとおまかせで、気に入った顔や髪を残したまま服を試せる。
  const [clothesOnly, setClothesOnly] = useState(false);
  const [presetFilter, setPresetFilter] = useState<PresetFigure>("all");
  const presetGroupId = useId();
  const dress = (patch: Partial<AvatarConfig>) => {
    if (!clothesOnly) {
      if (patch.eyes) patch = { ...patch, eyeMotif: undefined };
      return setAvatar(wearOwn(patch));
    }
    const clothes = { ...patch };
    const keep: (keyof AvatarConfig)[] = [
      "figure",
      "height",
      "voiceGender",
      "skin",
      "faceShape",
      "hair",
      "hairStyle",
      "eyes",
      "eyeColor",
      "eyebrow",
      "nose",
      "mouth",
      "cheek",
      "blush",
      "faceMark",
      "glasses",
      "glassesStyle",
      "glassesColor",
      "eyeMotif",
    ];
    for (const key of keep) delete clothes[key];
    setAvatar(wearOwn(clothes));
  };

  const applyPreset = (p: AvatarPreset) => {
    playSfx("ok");
    setWarn(null);
    rememberLook();
    dress(p.patch);
    setPose("cheer");
    triggerJoy(true);
    if (poseTimer.current) window.clearTimeout(poseTimer.current);
    poseTimer.current = window.setTimeout(
      () => setPose((cur) => (cur === "cheer" ? "idle" : cur)),
      1400,
    );
  };

  const random = () => {
    playSfx("ok");
    setWarn(null);
    rememberLook();
    // 朝の 着がえは 服だけ（体の 形と 髪に 合う コーデ）。アバターづくりは 全部
    dress(
      mode === "today"
        ? pickCoord(avatar.figure, avatar.hairStyle).patch
        : buildRandomAvatar(
            "free",
            HAIR_STYLES.map(([hs]) => hs),
          ),
    );
    triggerJoy();
  };

  const finish = () => {
    playSfx("ok");
    // 入社式の 日は、選んだ 服（変えなかった ときも）で 出かける
    if (mode === "today") changeClothes();
    // 入社式の 日の 服は、学生には ここで 判定を 見せない（会場で ヘンディさんが 言う。tomy さん 2026-12-15）。
    // 先生の 画面には、何を 着たかを 残す
    if (mode === "today")
      logAnswer({
        kind: "task",
        itemId: "task:outfit-today",
        label: t("avatar.todayNote"),
        answer: avatar.outfit,
        result: avatar.outfit === "suit" ? "ok" : "ng",
      });
    // 台本が「スーツに 着がえる」を 待って いれば、この 合図で 進む（src/stages/runner.ts）
    questEvents.emit(outfitEvent(wornNow().outfit));
    onDone();
  };

  const visibleHair = useMemo(() => {
    const grp = HAIR_GROUPS.find((g) => g.id === hairGroup);
    if (!grp?.styles) return HAIR_STYLES;
    const setIds = new Set(grp.styles);
    return HAIR_STYLES.filter(([id]) => setIds.has(id));
  }, [hairGroup]);

  const bg = BACKDROPS[backdrop];
  const poseMeta = POSES.find((p) => p.id === pose);
  const activeExpr: Expression = smileFlash ? "happy" : (poseMeta?.expr ?? "normal");
  const curGlasses = glassesStyleOf(avatar);
  const curBag = bagStyleOf(avatar);
  const curCheek = cheekOf(avatar);
  const curCasual = casualStyleOf(avatar);
  // 朝の 着がえでは、スーツの おすすめを 先に（ほかの 服の おすすめも 選べる）
  const presets = recommendationsFor(presetFilter, mode === "today");
  const faceShape = faceShapeOf(avatar.faceShape);
  // 寝巻きと 着ぐるみは くつを はかないので、くつを 選ぶ 間だけ ふだんの 服で 見せる（保存した 服は そのまま）
  const barefoot = sub === "shoes" && (avatar.outfit === "pajama" || avatar.outfit === "kigurumi");

  /** 色の見本＋自由カラーピッカー（はだ・スーツは 見本だけ）。 */
  const swatches = (
    values: string[],
    key: keyof AvatarConfig,
    opts: { custom?: boolean; fallback?: string; label?: UiKey } = {},
  ) => {
    const custom = opts.custom ?? true;
    const cur = String(avatar[key] ?? opts.fallback ?? "#888888");
    return (
      <div className="flex flex-col gap-2">
        {opts.label && (
          <div className="text-ink text-sm font-extrabold">
            <RubyText text={t(opts.label)} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {values.map((c) => (
            <button
              key={c}
              type="button"
              className={`h-9 w-9 rounded-full border-[3px] shadow transition ${cur === c ? "scale-110 border-[#1f9b6c] ring-2 ring-[#47352b]" : "border-white hover:scale-105"}`}
              style={{ background: c }}
              onClick={() => set({ [key]: c })}
              aria-label={c}
            />
          ))}
          {custom && (
            <label className="flex cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#48362c] bg-[#6e5648] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#7d6253]">
              <input
                type="color"
                value={cur}
                onChange={(e) => set({ [key]: e.target.value }, { quiet: true })}
                className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                data-testid={`avatar-${key}-custom`}
              />
              <RubyText text={t("avatar.colorCustom")} />
            </label>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`pop text-ink flex w-full max-w-6xl flex-col gap-3 overflow-hidden rounded-[30px] border-2 border-white bg-[#fffdf6] p-3.5 shadow-[0_18px_55px_#123d5340] md:flex-row md:p-4 ${underToolbar ? "max-h-[92vh] md:mt-[6.75rem] md:max-h-[calc(100vh-8rem)]" : "max-h-[92vh]"}`}
      data-testid="avatar-editor"
    >
      {/* 左: どう森ふう パステル着がえスタジオ */}
      <div
        className="relative h-72 shrink-0 overflow-hidden rounded-[22px] border-2 border-[#e6d4b3] shadow-inner md:h-auto md:min-h-[440px] md:w-[44%]"
        style={{ background: bg.css }}
      >
        <Canvas
          camera={{ fov: 34, position: [0, 0.9, 2.35] }}
          dpr={low ? [0.75, 1] : [1, 1.5]}
          gl={{ antialias: !low, toneMapping: THREE.NoToneMapping, alpha: true }}
        >
          <hemisphereLight args={["#fffaff", "#ffdfcc", 1.38]} />
          <directionalLight position={[-3, 3.8, 3.8]} intensity={2.05} color="#fffcf5" />
          <directionalLight position={[3, 1.6, -2.4]} intensity={1.15} color={bg.rim} />
          <Suspense fallback={null}>
            <Turntable facing={facing}>
              <Chibi
                shadow={false}
                config={barefoot ? { ...avatar, outfit: "casual" } : avatar}
                motion={pose}
                expression={activeExpr}
                hopTrigger={sparkleTick}
              />
            </Turntable>
            <SparkleBurst trigger={sparkleTick} />
            {!ready && <FirstFrame onReady={() => setReady(true)} />}
          </Suspense>
          <ContactShadow position={[0, 0.03]} size={[0.86, 0.56]} opacity={0.56} />
          {/* どう森ふうの まるい ラグマット */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <circleGeometry args={[0.72, 48]} />
            <meshBasicMaterial color={bg.mat} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
            <ringGeometry args={[0.66, 0.72, 48]} />
            <meshBasicMaterial color={bg.ring} transparent opacity={0.85} />
          </mesh>
          <FocusCamera height={avatar.height} tab={sub} viewMode={viewMode} />
        </Canvas>
        {!ready && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-6">
            <LoadingMeter />
          </div>
        )}

        {/* 左上: 名前・身長バッジ & クリーム色のカメラ切り替え */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 rounded-full border border-[#e6d4b3] bg-[#fffaf0]/95 px-3 py-1 text-xs font-extrabold text-[#47352b] shadow-sm">
            {nickname && <span>{nickname}</span>}
            <span className="text-[#7c5d48]">{avatar.height} cm</span>
          </div>
          <div className="pointer-events-auto flex flex-wrap gap-1">
            <button
              type="button"
              className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold shadow-xs transition ${yawTarget === 0 ? "border-[#147a52] bg-[#1f9b6c] text-white" : "border-[#e2cfb0] bg-[#fffaf0]/95 text-[#47352b] hover:bg-[#fff3d6]"}`}
              onClick={() => {
                playSfx("click");
                setYawTarget(0);
              }}
            >
              <RubyText text={t("avatar.viewFront")} />
            </button>
            <button
              type="button"
              className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold shadow-xs transition ${yawTarget === Math.PI ? "border-[#147a52] bg-[#1f9b6c] text-white" : "border-[#e2cfb0] bg-[#fffaf0]/95 text-[#47352b] hover:bg-[#fff3d6]"}`}
              onClick={() => {
                playSfx("click");
                setYawTarget(Math.PI);
              }}
            >
              <RubyText text={t("avatar.viewBack")} />
            </button>
            <button
              type="button"
              className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold shadow-xs transition ${viewMode === "face" ? "border-[#147a52] bg-[#1f9b6c] text-white" : "border-[#e2cfb0] bg-[#fffaf0]/95 text-[#47352b] hover:bg-[#fff3d6]"}`}
              onClick={() => {
                playSfx("click");
                setViewMode((v) => (v === "face" ? "auto" : "face"));
              }}
            >
              <RubyText text={t("avatar.viewFace")} />
            </button>
            <button
              type="button"
              className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold shadow-xs transition ${viewMode === "full" ? "border-[#147a52] bg-[#1f9b6c] text-white" : "border-[#e2cfb0] bg-[#fffaf0]/95 text-[#47352b] hover:bg-[#fff3d6]"}`}
              onClick={() => {
                playSfx("click");
                setViewMode((v) => (v === "full" ? "auto" : "full"));
              }}
            >
              <RubyText text={t("avatar.viewFull")} />
            </button>
          </div>
        </div>

        {/* 右上: スタジオの 背景テーマ 5つ */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 rounded-full border border-[#e6d4b3] bg-[#fffaf0]/92 px-2.5 py-1.5 shadow-sm">
          {(Object.keys(BACKDROPS) as BackdropId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`h-5 w-5 rounded-full border-2 transition ${backdrop === id ? "scale-115 border-[#47352b] ring-2 ring-[#f5bf3b]" : "border-white opacity-95 hover:opacity-100"}`}
              style={{ background: BACKDROPS[id].dot }}
              onClick={() => {
                playSfx("click");
                setBackdrop(id);
              }}
              title={t(BACKDROPS[id].label)}
              aria-label={t(BACKDROPS[id].label)}
            />
          ))}
        </div>

        {/* 下: クリーム色の ポーズ確認バー */}
        <div className="absolute right-2 bottom-2 left-2 flex flex-col items-center gap-1">
          <div className="rounded-full border border-[#e6d4b3] bg-[#fffaf0]/90 px-3 py-0.5 text-[11px] font-bold text-[#5c463a] shadow-xs">
            <RubyText text={t("avatar.dragHint")} />
          </div>
          <div className="flex flex-wrap justify-center gap-1 rounded-full border-2 border-[#e6d4b3] bg-[#fffaf0]/95 p-1 shadow-md">
            {POSES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`rounded-full px-2.5 py-1 text-xs font-extrabold transition ${pose === p.id ? "bg-[#1f9b6c] text-white shadow-xs" : "bg-[#f8efde] text-[#47352b] hover:bg-[#ffefc8]"}`}
                onClick={() => {
                  playSfx("click");
                  setPose(p.id);
                }}
              >
                <RubyText text={t(p.label)} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 右: カテゴリ＆カスタマイズ パネル */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
        {/* ヘッダー（雲＋桜のアクセント・ピンクもどる・ミントおまかせ） */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img
              src={`${BASE}img/ui/cloud-sakura.webp`}
              alt=""
              className="h-10 w-auto shrink-0 drop-shadow-xs"
            />
            <div>
              <h2 className="text-ink text-xl leading-tight font-extrabold md:text-2xl">
                <RubyText text={t("avatar.title")} />
              </h2>
              <p className="text-cocoa text-xs font-bold">
                <RubyText text={t("avatar.subtitle")} />
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn rounded-full border-2 border-[#c2506d] bg-[linear-gradient(180deg,#f07a96,#d45877)] px-4 py-1.5 text-sm text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.35),0_3px_0_#a53f59]"
              onClick={undo}
              disabled={history.length === 0}
              data-testid="avatar-undo"
            >
              <RubyText text={t("avatar.undo")} />
            </button>
            <button
              type="button"
              className="btn btn-primary rounded-full px-4 py-1.5 text-sm"
              onClick={random}
              data-testid="avatar-random"
            >
              <RubyText text={t("avatar.random")} />
            </button>
          </div>
        </div>

        {/* 第1階層: あたたかいクリーム＆ハニーゴールドの 5カテゴリ タブ */}
        <div className="grid grid-cols-5 gap-1.5">
          {CATEGORIES.map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-2 text-xs font-extrabold transition md:flex-row md:gap-1.5 md:text-sm ${
                  active
                    ? "border-[#11675f] bg-[#10796f] text-white shadow-[0_3px_0_#0e5851]"
                    : "border-[#c7e3df] bg-[#f1faf9] text-[#1a5255] shadow-[0_2px_0_#c7e3df] hover:bg-[#e0f5ef]"
                }`}
                onClick={() => selectCategory(c.id)}
                data-testid={`avatar-cat-${c.id}`}
              >
                <CategoryIcon id={c.id} className="h-4 w-4 shrink-0" />
                <RubyText text={t(c.label)} />
              </button>
            );
          })}
        </div>

        {/* 第2階層: カテゴリ内の サブタブ */}
        {SUB_TABS[cat].length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {SUB_TABS[cat].map((tb) => (
              <button
                key={tb.id}
                type="button"
                className={`rounded-full border-2 px-3.5 py-1 text-sm font-extrabold transition ${
                  sub === tb.id
                    ? "border-[#146e4c] bg-[#1f9b6c] text-white shadow-xs"
                    : "border-[#e2cfb0] bg-[#fffaf0] text-[#47352b] hover:bg-[#fff3d6]"
                }`}
                onClick={() => selectSub(tb.id)}
                data-testid={`avatar-tab-${tb.id}`}
              >
                <RubyText text={t(tb.label)} />
              </button>
            ))}
          </div>
        )}

        {/* 選択エリア（スクロール可能） */}
        <div className="cream-box pretty-scroll min-h-0 flex-1 overflow-y-auto rounded-[24px] p-3.5">
          {/* ── おすすめコーデ（nanobanana 3 イラストつき 大きめカード） ── */}
          {mode === "free" && sub === "presets" && (
            <label className="text-ink flex cursor-pointer items-center gap-2 rounded-2xl bg-[#e4f6ef] px-3 py-2 text-sm font-bold">
              <input
                type="checkbox"
                checked={clothesOnly}
                onChange={(e) => setClothesOnly(e.target.checked)}
                className="h-5 w-5 accent-[#147a52]"
                data-testid="avatar-clothes-only"
              />
              <RubyText text={t("avatar.cat.presets")} /> / <RubyText text={t("avatar.random")} />
              <span aria-hidden>→</span>
              <RubyText text={t("avatar.cat.outfit")} /> ＋{" "}
              <RubyText text={t("avatar.cat.items")} />
            </label>
          )}
          {sub === "presets" && (
            <fieldset className="mt-3">
              <legend className="text-ink mb-2 text-sm font-extrabold">
                <RubyText text={t("avatar.presetFigure")} />
              </legend>
              <div className="flex flex-wrap gap-2">
                {PRESET_FILTERS.map(({ id, label }) => (
                  <label key={id} className="cursor-pointer">
                    <input
                      className="peer sr-only"
                      type="radio"
                      name={presetGroupId}
                      value={id}
                      checked={presetFilter === id}
                      onChange={() => {
                        playSfx("click");
                        setPresetFilter(id);
                      }}
                      data-testid={"avatar-preset-filter-" + id}
                    />
                    <span className="text-ink block min-w-16 rounded-full border-2 border-[#e2cfb0] bg-[#fffaf0] px-3 py-1 text-center text-sm font-extrabold peer-checked:border-[#146e4c] peer-checked:bg-[#146e4c] peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#154d70]">
                      <RubyText text={t(label)} />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {sub === "presets" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-4">
              {presets.map((p) => {
                const iconFile =
                  p.id === "krama"
                    ? "preset-krama.webp"
                    : p.id === "engineer"
                      ? "preset-engineer.webp"
                      : p.id === "pastel"
                        ? "preset-pastel.webp"
                        : p.id === "campus"
                          ? "preset-campus.webp"
                          : p.id === "frog"
                            ? "preset-frog.webp"
                            : p.id === "panda"
                              ? "preset-panda.webp"
                              : p.id === "shiba"
                                ? "preset-shiba.webp"
                                : "preset-suit.webp";
                return (
                  <button
                    key={p.id}
                    type="button"
                    style={{ background: `linear-gradient(155deg, white 12%, ${p.accent}1c)` }}
                    className="text-ink group mt-2 flex flex-col items-center justify-center gap-1.5 rounded-[19px] border-2 border-white px-2.5 py-3 text-center font-extrabold shadow-[0_3px_7px_#72532922] transition hover:-translate-y-0.5 hover:border-[#168076]"
                    onClick={() => applyPreset(p)}
                    data-testid={`avatar-preset-${p.id}`}
                  >
                    <img
                      src={`${BASE}img/ui/${iconFile}`}
                      alt=""
                      className="h-14 w-14 object-contain drop-shadow-[0_3px_5px_rgba(74,52,38,0.16)] transition group-hover:scale-105"
                    />
                    <span className="text-sm leading-snug">
                      <RubyText text={t(p.label)} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {sub === "faceShape" && (
            <div className="flex flex-col gap-3">
              <p className="text-ink text-sm leading-relaxed font-bold">
                <RubyText
                  text={t(
                    avatar.outfit === "kigurumi"
                      ? "avatar.faceShape.hood"
                      : "avatar.faceShape.guide",
                  )}
                />
              </p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(115px,1fr))] gap-2.5">
                {FACE_SHAPES.map(({ id, label, detail, outline }) => {
                  const on = id === faceShape;
                  return (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={on}
                      className={
                        "text-ink relative flex min-w-0 flex-col items-center gap-2 rounded-2xl border-2 px-2 py-3 text-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#154d70] " +
                        (on
                          ? "border-[#18795f] bg-[#e6f7ef]"
                          : "border-[#e2cfb0] bg-white hover:border-[#18795f]")
                      }
                      onClick={() => {
                        if (!on) set({ faceShape: id }, { quiet: true });
                      }}
                      data-testid={"avatar-face-shape-" + id}
                    >
                      <svg viewBox="0 0 48 46" className="size-12" aria-hidden="true">
                        <path d={outline} fill="#f3cfad" stroke="#86654f" strokeWidth="1.6" />
                      </svg>
                      {on && <IconCheck className="absolute top-2 right-2 size-4 text-[#146e4c]" />}
                      <span className="text-sm leading-relaxed font-extrabold">
                        <RubyText text={t(label)} />
                      </span>
                      <span className="text-xs leading-relaxed font-semibold">
                        <RubyText text={t(detail)} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── 顔: はだ ── */}
          {sub === "skin" && swatches(SKINS, "skin", { custom: false })}

          {/* ── 顔: 目＋目の色 ── */}
          {sub === "eyes" && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <div className="text-ink text-sm font-extrabold">
                  <RubyText text={t("avatar.eyeColor")} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold text-white transition ${!avatar.eyeColor ? "border-[#146e4c] bg-[#1f9b6c]" : "border-[#48362c] bg-[#6e5648] hover:bg-[#7d6253]"}`}
                    aria-pressed={!avatar.eyeColor}
                    onClick={() => set({ eyeColor: undefined })}
                  >
                    {!avatar.eyeColor && "✓ "}
                    <RubyText text={t("avatar.eyeColorDefault")} />
                  </button>
                  <label className="flex cursor-pointer items-center gap-2 rounded-full bg-[#5d493f] px-3 py-1 text-xs font-bold text-white">
                    <input
                      type="color"
                      className="h-6 w-6 cursor-pointer"
                      value={avatar.eyeColor ?? "#53352c"}
                      onChange={(e) => set({ eyeColor: e.target.value }, { quiet: true })}
                      data-testid="avatar-eyeColor-custom"
                    />
                    <RubyText text={t("avatar.colorCustom")} />
                  </label>
                  {EYE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`h-8 w-8 rounded-full border-[3px] shadow transition ${avatar.eyeColor === c ? "scale-110 border-[#1f9b6c] ring-2 ring-[#47352b]" : "border-white hover:scale-105"}`}
                      style={{ background: c }}
                      onClick={() => set({ eyeColor: c })}
                      aria-label={c}
                      aria-pressed={avatar.eyeColor === c}
                    >
                      {avatar.eyeColor === c && (
                        <IconCheck className="mx-auto h-4 w-4 text-white drop-shadow-md" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
              {[{ id: "own" as const, label: null }, ...EYE_GROUPS].map((g) => {
                const mine = eyeDesignOf(avatar);
                // 前の 版で 選んだ 目（今は 並べて いない 目）は、その 人にだけ 先頭に 出す
                const cards =
                  g.id === "own"
                    ? mine.group
                      ? []
                      : [mine]
                    : EYE_DESIGNS.filter((e) => e.group === g.id);
                if (cards.length === 0) return null;
                return (
                  <div key={g.id} className="flex flex-col gap-1.5">
                    {g.label && (
                      <h4 className="text-ink text-sm font-extrabold">
                        <RubyText text={t(g.label)} />
                      </h4>
                    )}
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2">
                      {cards.map((e) => {
                        const active = mine.id === e.id;
                        return (
                          <button
                            key={e.id}
                            type="button"
                            aria-pressed={active}
                            data-testid={`avatar-eyes-${e.id}`}
                            className={`relative flex flex-col items-center gap-1 rounded-2xl border-2 px-1 py-1.5 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155d55] ${active ? "border-[#157864] bg-[#dbf7ed]" : "border-[#e7ddcc] bg-white hover:border-[#5fbfa5]"}`}
                            onClick={() => set({ eyes: e.eyes, eyeMotif: e.motif })}
                          >
                            <EyePair
                              style={e.eyes}
                              skin={avatar.skin}
                              iris={avatar.eyeColor}
                              motif={e.motif}
                            />
                            <RubyText text={t(e.label)} />
                            {active && (
                              <span
                                aria-hidden="true"
                                className="absolute top-1 right-1 rounded-full bg-[#116953] p-0.5 text-white"
                              >
                                <IconCheck className="h-4 w-4" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── 顔: まゆ（ふつうの 6つの あとに、おもしろい 6つ） ── */}
          {sub === "eyebrow" && (
            <div className="flex flex-col gap-3">
              {EYEBROW_GROUPS.map((g) => (
                <div key={g.label} className="flex flex-col gap-1.5">
                  <div className="text-ink text-sm font-extrabold">
                    <RubyText text={t(g.label)} />
                  </div>
                  <div className={CARD_GRID}>
                    {g.items.map(([b, key]) => (
                      <PartCard
                        key={b}
                        on={(avatar.eyebrow ?? "soft") === b}
                        label={key}
                        onClick={() => set({ eyebrow: b })}
                        testid={`avatar-brow-${b}`}
                      >
                        <FaceCropView cfg={{ ...avatar, eyebrow: b }} crop="brow" />
                      </PartCard>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── 顔: 鼻 ── */}
          {sub === "nose" && (
            <div className={CARD_GRID}>
              {NOSES.map(([n, key]) => (
                <PartCard
                  key={n}
                  on={(avatar.nose ?? "dot") === n}
                  label={key}
                  onClick={() => set({ nose: n })}
                  testid={`avatar-nose-${n}`}
                >
                  <FaceCropView cfg={{ ...avatar, nose: n }} crop="nose" />
                </PartCard>
              ))}
            </div>
          )}

          {/* ── 顔: 口 ── */}
          {sub === "mouth" && (
            <div className={CARD_GRID}>
              {MOUTHS.map(([m, key]) => (
                <PartCard
                  key={m}
                  on={(avatar.mouth ?? "smile") === m}
                  label={key}
                  onClick={() => set({ mouth: m })}
                  testid={`avatar-mouth-${m}`}
                >
                  <FaceCropView cfg={{ ...avatar, mouth: m }} crop="mouth" />
                </PartCard>
              ))}
            </div>
          )}

          {/* ── 顔: ほっぺ＋ワンポイント ── */}
          {sub === "cheek" && (
            <div className="flex flex-col gap-4">
              <div className={CARD_GRID}>
                {CHEEKS.map(([ch, key]) => (
                  <PartCard
                    key={ch}
                    on={curCheek === ch}
                    label={key}
                    onClick={() => set({ cheek: ch, blush: ch !== "none" })}
                    testid={`avatar-cheek-${ch}`}
                  >
                    <FaceCropView cfg={{ ...avatar, cheek: ch, faceMark: "none" }} crop="cheek" />
                  </PartCard>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-ink text-sm font-extrabold">
                  <RubyText text={t("avatar.faceMark")} />
                </div>
                <div className={CARD_GRID}>
                  {FACE_MARKS.map(([mk, key]) => (
                    <PartCard
                      key={mk}
                      on={(avatar.faceMark ?? "none") === mk}
                      label={key}
                      onClick={() => set({ faceMark: mk })}
                      testid={`avatar-mark-${mk}`}
                    >
                      <FaceCropView cfg={{ ...avatar, faceMark: mk }} crop="cheek" />
                    </PartCard>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── 髪: 髪型（グループ絞り込み付き） ── */}
          {sub === "hairStyle" && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {HAIR_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold transition ${hairGroup === g.id ? "border-[#146e4c] bg-[#1f9b6c] text-white" : "border-[#e2cfb0] bg-[#fffaf0] text-[#47352b] hover:bg-[#fff3d6]"}`}
                    onClick={() => {
                      playSfx("click");
                      setHairGroup(g.id);
                    }}
                  >
                    <RubyText text={t(g.label)} />
                  </button>
                ))}
              </div>
              <div className={CARD_GRID}>
                {visibleHair.map(([hs, key]) => (
                  <PartCard
                    key={hs}
                    on={avatar.hairStyle === hs}
                    label={key}
                    onClick={() => set({ hairStyle: hs })}
                    testid={`avatar-hair-${hs}`}
                  >
                    <PartImage name={`hair-${hs}`} />
                  </PartCard>
                ))}
              </div>
            </div>
          )}

          {/* ── 髪: 髪の色 ── */}
          {sub === "hair" && swatches(HAIRS, "hair")}

          {/* ── 服: 種類・ふだんの服アレンジ・着ぐるみ種類・寝巻き色 ── */}
          {sub === "outfit" && (
            <div className="flex flex-col gap-4">
              <div className={CARD_GRID}>
                {(["suit", "casual", "kigurumi", "pajama", "aloha", "santa"] as const).map((o) => (
                  <PartCard
                    key={o}
                    on={avatar.outfit === o}
                    label={OUTFIT_LABEL[o]}
                    onClick={() => set(outfitPatch(o, avatar))}
                    testid={`avatar-outfit-${o}`}
                  >
                    <PartImage name={`outfit-${o}`} />
                  </PartCard>
                ))}
              </div>

              {avatar.outfit === "casual" && (
                <div className="flex flex-col gap-2">
                  <div className="text-ink text-sm font-extrabold">
                    <RubyText text={t("avatar.casualStyle")} />
                  </div>
                  <div className={CARD_GRID}>
                    {CASUAL_STYLES.map(([cs, key]) => (
                      <PartCard
                        key={cs}
                        on={curCasual === cs}
                        label={key}
                        onClick={() => set({ casualStyle: cs })}
                        testid={`avatar-casual-${cs}`}
                      >
                        <PartImage name={`casual-${cs}`} />
                      </PartCard>
                    ))}
                  </div>
                </div>
              )}

              {avatar.outfit === "kigurumi" && (
                <div className="flex flex-col gap-2">
                  <div className="text-ink text-sm font-extrabold">
                    <RubyText text={t("avatar.kigurumiKind")} />
                  </div>
                  <div className={CARD_GRID}>
                    {KIGURUMI.map(([k, key]) => (
                      <PartCard
                        key={k}
                        on={(avatar.kigurumi ?? "bear") === k}
                        label={key}
                        onClick={() => set({ kigurumi: k })}
                        testid={`avatar-kigurumi-${k}`}
                      >
                        <PartImage name={`kig-${k}`} />
                      </PartCard>
                    ))}
                  </div>
                </div>
              )}

              {avatar.outfit === "pajama" &&
                swatches(PAJAMAS, "pajama", { label: "avatar.pajamaColor", fallback: "#a9cdeb" })}

              {avatar.outfit === "aloha" &&
                swatches(ALOHAS, "coat", { label: "avatar.alohaColor" })}
            </div>
          )}

          {/* ── 服: 体の形・身長 ── */}
          {sub === "figure" && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2.5">
                {FIGURES.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    className={`btn ${avatar.figure === f.figure && bottomOf(avatar) === f.bottom ? "btn-primary" : "btn-ghost"}`}
                    onClick={() => set({ figure: f.figure, bottom: f.bottom })}
                  >
                    <RubyText text={t(f.label)} />
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-ink text-sm font-extrabold">
                  <RubyText text={t("avatar.height")} />
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <input
                    type="range"
                    min={150}
                    max={190}
                    step={1}
                    value={avatar.height}
                    onChange={(e) => set({ height: Number(e.target.value) }, { quiet: true })}
                    className="w-64 accent-[#1f9b6c]"
                    data-testid="avatar-height"
                  />
                  <span className="text-ink text-2xl font-extrabold">{avatar.height} cm</span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-ink text-sm font-extrabold">
                  <RubyText text={t("settings.voiceGender")} />
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {(
                    [
                      ["m", t("settings.voiceMale")],
                      ["f", t("settings.voiceFemale")],
                    ] as const
                  ).map(([vg, label]) => (
                    <button
                      key={vg}
                      type="button"
                      className={`btn ${avatarVoiceGender(avatar) === vg ? "btn-primary" : "btn-ghost"}`}
                      onClick={() => set({ voiceGender: vg })}
                      data-testid={`avatar-voice-${vg}`}
                    >
                      <RubyText text={label} />
                    </button>
                  ))}
                  <SpeakButton
                    text={t("settings.voiceSample")}
                    who="me"
                    voiceGender={avatarVoiceGender(avatar)}
                    label={t("settings.voiceTest")}
                    testid="avatar-voice-test"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── 服: 色をまとめて調整 ── */}
          {sub === "colors" && (
            <div className="flex flex-col gap-4">
              {avatar.outfit === "suit" && (
                <>
                  {swatches([...SUITS_OK, ...SUITS_LOUD], "suit", {
                    custom: false,
                    label: "avatar.suitColor",
                  })}
                  {swatches(TIES, "tie", {
                    label: avatar.figure === "f" ? "avatar.ribbon" : "avatar.tie",
                  })}
                  {swatches(SHIRTS, "shirt", { label: "avatar.shirt" })}
                </>
              )}
              {avatar.outfit === "casual" && (
                <>
                  {swatches(COATS, "coat", { label: "avatar.coat" })}
                  {swatches(PANTS, "pants", { label: "avatar.pants" })}
                  {(curCasual === "cardigan" || curCasual === "jacket") &&
                    swatches(SHIRTS, "shirt", { label: "avatar.shirt" })}
                </>
              )}
              {avatar.outfit === "pajama" &&
                swatches(PAJAMAS, "pajama", { label: "avatar.pajamaColor", fallback: "#a9cdeb" })}
              {avatar.outfit === "aloha" && (
                <>
                  {swatches(ALOHAS, "coat", { label: "avatar.alohaColor" })}
                  {swatches(PANTS, "pants", { label: "avatar.shorts" })}
                </>
              )}
              {avatar.outfit === "santa" && (
                <p className="text-ink text-sm font-extrabold">
                  <RubyText text={t("avatar.santaNote")} />
                </p>
              )}
              {avatar.outfit === "kigurumi" && (
                <div className={CARD_GRID}>
                  {KIGURUMI.map(([k, key]) => (
                    <PartCard
                      key={k}
                      on={(avatar.kigurumi ?? "bear") === k}
                      label={key}
                      onClick={() => set({ kigurumi: k })}
                    >
                      <PartImage name={`kig-${k}`} />
                    </PartCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── 服: くつ ── */}
          {sub === "shoes" && (
            <div className="flex flex-col gap-3">
              {barefoot && (
                <p className="text-ink text-sm font-bold">
                  <RubyText text={t("avatar.shoePreview")} />
                </p>
              )}
              <div className={CARD_GRID}>
                {SHOE_TYPES.map(([st, key]) => (
                  <PartCard
                    key={st}
                    on={shoeTypeOf(avatar) === st}
                    label={key}
                    onClick={() => {
                      set({ shoeType: st });
                      if (avatar.outfit === "suit" && st !== "leather") setWarn("avatar.shoeSuit");
                    }}
                    testid={`avatar-shoe-${st}`}
                  >
                    <PartImage name={`shoe-${st}`} />
                  </PartCard>
                ))}
              </div>
              {swatches(shoeTypeOf(avatar) === "leather" ? SHOES_SUIT : SHOES_CASUAL, "shoes")}
            </div>
          )}

          {/* ── 服: バッグ ── */}
          {sub === "bag" && (
            <div className="flex flex-col gap-4">
              <div className={CARD_GRID}>
                {BAGS.map(([b, key]) => (
                  <PartCard
                    key={b}
                    on={curBag === b}
                    label={key}
                    onClick={() => {
                      set({ bagStyle: b, bag: b !== "none" });
                      if (b !== "none") setYawTarget(BACK_VIEW);
                    }}
                    testid={`avatar-bag-${b}`}
                  >
                    <PartImage name={`bag-${b}`} />
                  </PartCard>
                ))}
              </div>
              {curBag !== "none" &&
                swatches(ITEM_COLORS, "bagColor", {
                  label: "avatar.bagColor",
                  fallback: "#2b2f37",
                })}
            </div>
          )}

          {/* ── 小物: ぼうし・ヘッドホン ── */}
          {sub === "hat" && (
            <div className="flex flex-col gap-4">
              <div className={CARD_GRID}>
                {HATS.map(([h, key]) => (
                  <PartCard
                    key={h}
                    on={(avatar.hat ?? "none") === h}
                    label={key}
                    onClick={() => set({ hat: h })}
                    testid={`avatar-hat-${h}`}
                  >
                    <PartImage name={`hat-${h}`} />
                  </PartCard>
                ))}
              </div>
              {avatar.hat &&
                avatar.hat !== "none" &&
                avatar.hat !== "crown" &&
                avatar.hat !== "flowerCrown" &&
                swatches(ITEM_COLORS, "hatColor", {
                  label: "avatar.hatColor",
                  fallback: "#3b6ea5",
                })}
            </div>
          )}

          {/* ── 小物: めがね ── */}
          {sub === "glasses" && (
            <div className="flex flex-col gap-4">
              <div className={CARD_GRID}>
                {GLASSES_LIST.map(([g, key]) => (
                  <PartCard
                    key={g}
                    on={curGlasses === g}
                    label={key}
                    onClick={() => set({ glassesStyle: g, glasses: g !== "none" })}
                    testid={`avatar-glasses-${g}`}
                  >
                    <PartImage name={`glasses-${g}`} />
                  </PartCard>
                ))}
              </div>
              {curGlasses !== "none" &&
                swatches(ITEM_COLORS, "glassesColor", {
                  label: "avatar.glassesColor",
                  fallback: "#2a2d35",
                })}
            </div>
          )}

          {/* ── 小物: 首もと（クロマー・マフラー・ちょうネクタイ・社員証） ── */}
          {sub === "neckwear" && (
            <div className="flex flex-col gap-4">
              <div className={CARD_GRID}>
                {NECKWEARS.map(([nw, key]) => (
                  <PartCard
                    key={nw}
                    on={(avatar.neckwear ?? "none") === nw}
                    label={key}
                    onClick={() => set({ neckwear: nw })}
                    testid={`avatar-neck-${nw}`}
                  >
                    <PartImage name={`neck-${nw}`} />
                  </PartCard>
                ))}
              </div>
              {avatar.neckwear &&
                avatar.neckwear !== "none" &&
                swatches(ITEM_COLORS, "neckColor", {
                  label: "avatar.neckColor",
                  fallback: "#c83e4d",
                })}
            </div>
          )}

          {/* ── 小物: 髪・耳のかざり ── */}
          {sub === "accessory" && (
            <div className={CARD_GRID}>
              {ACCESSORIES.map(([a, key]) => (
                <PartCard
                  key={a}
                  on={(avatar.accessory ?? "none") === a}
                  label={key}
                  onClick={() => set({ accessory: a })}
                  testid={`avatar-acc-${a}`}
                >
                  <PartImage name={`acc-${a}`} />
                </PartCard>
              ))}
            </div>
          )}
        </div>

        {/* 入社式の 日の 着がえ: NMChat の 案内（スーツで 来て ください）。選ぶのは 自由（スーツ以外は 会場で ツッコミ） */}
        {mode === "today" && (
          <p
            className="flex items-center gap-2 rounded-2xl border-2 border-[#9cc7e8] bg-[#eef7ff] px-4 py-2 text-base font-extrabold text-[#2c4a66]"
            data-testid="avatar-today-note"
          >
            <span aria-hidden className="text-xl">
              📩
            </span>
            <RubyText text={t("avatar.todayNote")} />
          </p>
        )}

        {/* 注意メッセージ */}
        {warn && (
          <p
            className="pop rounded-2xl border-2 border-[#e0b248] bg-[#fff5d6] px-4 py-2.5 text-base font-extrabold text-[#6b4408]"
            data-testid="avatar-warn"
          >
            <RubyText text={t(warn)} />
          </p>
        )}

        {/* 決定ボタン（あたたかいハニーゴールドのぷっくりボタン） */}
        <div className="flex justify-end">
          <button
            type="button"
            className="btn rounded-full border-2 border-[#b8670d] bg-[linear-gradient(180deg,#f5b936,#dc8214)] px-9 text-lg text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.45),0_4px_0_#9e5508,0_8px_18px_rgb(220_130_20/0.35)] hover:brightness-105"
            onClick={finish}
            data-testid="avatar-done"
          >
            <RubyText text={t("avatar.done")} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 3D スタジオ補助部品 ──────────────────────────────────

/** 見本の台。ドラッグで 360度 ぐるっと回せる。ボタンで 前・後ろへ なめらかに向く。 */
function Turntable({ children, facing }: { children: React.ReactNode; facing: { angle: number } }) {
  const ref = useRef<THREE.Group>(null);
  const drag = useRef<{ on: boolean; x: number; offset: number; lastTarget: typeof facing }>({
    on: false,
    x: 0,
    offset: 0,
    lastTarget: facing,
  });
  useFrame((s, dt) => {
    const g = ref.current;
    if (!g) return;
    if (drag.current.lastTarget !== facing) {
      drag.current.lastTarget = facing;
      drag.current.offset = 0;
    }
    const sway = drag.current.on ? 0 : Math.sin(s.clock.elapsedTime * 0.7) * 0.14;
    const want = facing.angle + drag.current.offset + sway;
    g.rotation.y += (want - g.rotation.y) * Math.min(1, dt * 6);
  });
  return (
    <group
      ref={ref}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
        drag.current.on = true;
        drag.current.x = e.clientX;
      }}
      onPointerUp={(e) => {
        drag.current.on = false;
        (e.target as Element).releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => (drag.current.on = false)}
      onLostPointerCapture={() => (drag.current.on = false)}
      onPointerMove={(e) => {
        if (!drag.current.on) return;
        const dx = e.clientX - drag.current.x;
        drag.current.x = e.clientX;
        drag.current.offset += dx * 0.012;
      }}
    >
      {children}
    </group>
  );
}

function FocusCamera({
  tab,
  viewMode,
  height,
}: {
  height: number;
  tab: SubTab;
  viewMode: "auto" | "face" | "full";
}) {
  const { camera, size } = useThree();
  const up = viewMode === "auto" ? (FOCUS[tab].up ?? 0.08) : 0.08;
  const look = useRef(new THREE.Vector3(0, 0.72, 0));
  useFrame((_, dt) => {
    const f =
      viewMode === "face"
        ? { y: 0.87, d: 1.52 }
        : viewMode === "full"
          ? { y: 0.67, d: 2.75 }
          : FOCUS[tab];
    // 身長に合わせて注目する位置を動かし、全身のときは上下のボタンを避ける。
    const scale = height / 168;
    const full =
      viewMode === "full" ||
      (viewMode === "auto" && ["presets", "figure", "outfit", "colors"].includes(tab));
    const y = (full ? 0.61 : f.y) * scale;
    const narrow = tab === "shoes" && viewMode === "auto" ? 0.9 : 1.36;
    const d = Math.max(full ? 3 : f.d, (narrow * size.height) / Math.max(1, size.width)) * scale;
    const k = 1 - Math.exp(-7 * dt);
    camera.position.y += (y + up - camera.position.y) * k;
    camera.position.z += (d - camera.position.z) * k;
    look.current.y += (y - look.current.y) * k;
    camera.lookAt(look.current);
  });
  return null;
}

const SPARKLE_COLORS = ["#ffe066", "#ff9ec4", "#6ce5ff", "#a7f3b0", "#fff4b8"];

/** 着がえたときに ふわっと 飛び出す キラキラ 3D パーティクル。 */
function SparkleBurst({ trigger }: { trigger: number }) {
  const group = useRef<THREE.Group>(null);
  const state = useRef({ last: trigger, t: 1 });
  const specs = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return {
          dx: Math.cos(a) * (0.48 + (i % 3) * 0.12),
          dz: Math.sin(a) * (0.38 + (i % 2) * 0.1),
          y0: 0.45 + (i % 4) * 0.18,
          vy: 0.35 + (i % 3) * 0.14,
          color: SPARKLE_COLORS[i % SPARKLE_COLORS.length]!,
        };
      }),
    [],
  );

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (trigger !== state.current.last) {
      state.current.last = trigger;
      state.current.t = 0;
    }
    if (state.current.t >= 1) {
      g.visible = false;
      return;
    }
    state.current.t = Math.min(1, state.current.t + dt * 1.45);
    const p = state.current.t;
    const ease = 1 - (1 - p) ** 2;
    const sc = Math.sin(p * Math.PI) * 0.055;
    g.visible = true;
    g.children.forEach((child, i) => {
      const sp = specs[i]!;
      child.position.set(sp.dx * ease, sp.y0 + sp.vy * ease, sp.dz * ease);
      child.rotation.y += dt * 4;
      child.rotation.z += dt * 3;
      child.scale.setScalar(Math.max(0.001, sc));
    });
  });

  return (
    <group ref={group} visible={false}>
      {specs.map((sp, i) => (
        <mesh key={i}>
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color={sp.color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// ── 顔のパーツ プレビュー部品 ────────────────────────────

const CARD_GRID = "grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2";

/** 絵と 名前の カード（顔・髪・服・小物で 共通）。選んだ カードは 緑の わくと しるし。 */
function PartCard({
  on,
  label,
  onClick,
  testid,
  children,
}: {
  on: boolean;
  label: UiKey;
  onClick: () => void;
  testid?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`text-ink relative flex min-w-0 flex-col items-center justify-end gap-1 rounded-2xl border-2 px-1 pt-2 pb-1.5 text-center text-xs font-extrabold transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#154d70] ${on ? "border-[#18795f] bg-[#e6f7ef]" : "border-[#e2cfb0] bg-white hover:border-[#18795f]"}`}
      onClick={onClick}
      data-testid={testid}
    >
      {on && <IconCheck className="absolute top-1 right-1 z-10 size-4 text-[#146e4c]" />}
      {children}
      <RubyText text={t(label)} />
    </button>
  );
}

/** 本物の 3D の 部品を 撮った 絵（scripts/avatar_thumbs.mjs → public/img/avatar/）。 */
function PartImage({ name }: { name: string }) {
  return (
    <img
      src={`${BASE}img/avatar/${name}.webp`}
      alt=""
      width={160}
      height={160}
      loading="lazy"
      className="aspect-square w-full max-w-24 rounded-xl bg-[#e8f4fb] object-contain"
      draggable={false}
    />
  );
}

/** 今の 顔の まゆ・鼻・口・ほっぺの 所だけを 見せる 絵（3D の 顔と 同じ 描き方）。 */
function FaceCropView({ cfg, crop }: { cfg: AvatarConfig; crop: FaceCrop }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    void loadFaceAtlas().then(() => {
      if (live && ref.current) paintFaceCrop(ref.current, cfg, crop);
    });
    return () => {
      live = false;
    };
  }, [cfg, crop]);
  return (
    <canvas
      ref={ref}
      width={160}
      height={96}
      className="h-12 w-20 rounded-xl"
      style={{ background: cfg.skin }}
      aria-hidden="true"
    />
  );
}

/** カテゴリタブの 小さな線のアイコン（UI記号）。 */
function CategoryIcon({ id, className }: { id: Category; className?: string }) {
  if (id === "presets") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
        <path d="M12 2l2.6 6.2 6.7.6-5.1 4.4 1.6 6.6L12 16.3 6.2 19.8l1.6-6.6-5.1-4.4 6.7-.6z" />
      </svg>
    );
  }
  if (id === "face") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" />
        <circle cx="9" cy="10" r="1" fill="currentColor" />
        <circle cx="15" cy="10" r="1" fill="currentColor" />
        <path d="M8.5 14.5c1 1.5 2.2 2 3.5 2s2.5-.5 3.5-2" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "hair") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden
      >
        <path
          d="M5 15c0-6 3-10 7-10s7 4 7 10c0 2-1 4-3 4-1-3-2-5-4-5s-3 2-4 5c-2 0-3-2-3-4z"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === "outfit") {
    return (
      <svg
        viewBox="0 0 24 24"
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden
      >
        <path d="M8 4l4 3 4-3 5 4-3 3v9H6v-9L3 8z" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden
    >
      <circle cx="7.5" cy="14" r="3.5" />
      <circle cx="16.5" cy="14" r="3.5" />
      <path d="M11 14h2M4 13l1-5h2M20 13l-1-5h-2" strokeLinecap="round" />
    </svg>
  );
}
