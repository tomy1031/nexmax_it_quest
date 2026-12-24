import * as THREE from "three";
import { yukataTexture } from "@/three/yukata-cloth";
import type {
  AvatarConfig,
  BagStyle,
  CasualStyle,
  CheekStyle,
  GlassesStyle,
  Kigurumi,
} from "@/lib/store";
import { drapeHair, earScale, wornFaceShape } from "@/three/avatar-head";
import { pastelize, type PastelOpts } from "@/factory/kit";

/**
 * アバターの部品（ブレンダーで作った public/models/avatar/avatar.glb。作り方は tools/blender/build_avatar.py）。
 * 部品の名前の頭で色を決める（top_ 上着・bottom_ ズボン/スカート・shirt_ シャツ・tie_ ネクタイ/リボン・hair_ 髪 など）。
 * 腕・足は付け根（肩・股）が原点。髪・耳・めがねは頭の中心（joint_head）からの位置に直して使う。
 */

export const AVATAR_URL = `${import.meta.env.BASE_URL}models/avatar/avatar.glb`;
/** avatar.glb は Draco で小さくしてある。読み手は外のサーバーでなく public/draco/ に置いたもの。 */
export const DRACO_URL = `${import.meta.env.BASE_URL}draco/`;

export interface AvatarJoints {
  head: THREE.Vector3;
  shoulderL: THREE.Vector3;
  shoulderR: THREE.Vector3;
  hipL: THREE.Vector3;
  hipR: THREE.Vector3;
}

export interface AvatarParts {
  joints: AvatarJoints;
  /** 体（腰を中心に曲げる）に付く部品。位置は体の座標のまま。 */
  body: THREE.Mesh[];
  /** 頭に付く部品（頭の中心からの位置）。 */
  head: THREE.Mesh[];
  armL: THREE.Mesh[];
  armR: THREE.Mesh[];
  legL: THREE.Mesh[];
  legR: THREE.Mesh[];
}

/** くつの形（tomy さん 2026-11-23「靴もかわぐつ、スニーカー、サンダルを選べるように」）。 */
export function shoeTypeOf(cfg: AvatarConfig): "leather" | "sneaker" | "sandal" {
  if (cfg.shoeType) return cfg.shoeType;
  if (cfg.outfit === "suit" || cfg.outfit === "santa") return "leather";
  return cfg.outfit === "aloha" ? "sandal" : "sneaker";
}

/** めがねの形（古い保存データの glasses: boolean とも互換）。 */
export function glassesStyleOf(cfg: AvatarConfig): GlassesStyle {
  if (cfg.glassesStyle) return cfg.glassesStyle;
  return cfg.glasses ? "round" : "none";
}

/** バッグの形（古い保存データの bag: boolean とも互換）。 */
export function bagStyleOf(cfg: AvatarConfig): BagStyle {
  if (cfg.bagStyle) return cfg.bagStyle;
  return cfg.bag === false ? "none" : "backpack";
}

/** ほっぺの形（古い保存データの blush: boolean とも互換）。 */
export function cheekOf(cfg: AvatarConfig): CheekStyle {
  if (cfg.cheek) return cfg.cheek;
  return cfg.blush === false ? "none" : "round";
}

/** ふだんの服の 上着の形。 */
export function casualStyleOf(cfg: AvatarConfig): CasualStyle {
  return cfg.casualStyle ?? "hoodie";
}

const SHOE_DEFAULT = { leather: "#24201f", sneaker: "#f4f4f2", sandal: "#5b4a3f" } as const;

/** 下の服（男性はズボン。女性はスカートかズボン）。 */
export function bottomOf(cfg: AvatarConfig): "pants" | "skirt" {
  if (cfg.figure !== "f" || cfg.outfit === "kigurumi") return "pants";
  if (cfg.bottom) return cfg.bottom;
  return cfg.outfit === "suit" || cfg.outfit === "santa" ? "skirt" : "pants";
}

/**
 * くつしたの 色（座敷で くつを ぬいだ とき。docs/design/08_ランチと飲み会.md §3-5）。
 * スーツの スカートは 足と 同じ ストッキングの 色。スーツは こい 紺。ふだんの 服は 白。
 * 寝巻きは はだし（はだの 色）。着ぐるみは 足の 色。
 */
export function socksColorOf(cfg: AvatarConfig): string {
  if (cfg.outfit === "pajama") return cfg.skin;
  if (cfg.outfit === "kigurumi") {
    const k = KIG_COLORS[cfg.kigurumi ?? "bear"] ?? KIG_COLORS.bear;
    return k.limb ?? k.main;
  }
  if (cfg.outfit === "suit") return bottomOf(cfg) === "skirt" ? "#3b302c" : "#2b303c";
  if (cfg.outfit === "santa") return bottomOf(cfg) === "skirt" ? SANTA_TIGHTS : SANTA_RED;
  if (cfg.outfit === "aloha" || cfg.outfit === "yukata") return cfg.skin;
  return "#efede6";
}

/** サンタの 服の 赤と、スカートの ときの 白い タイツ（tomy さん 2026-12-12「変な服」）。 */
export const SANTA_RED = "#d33b3b";
export const SANTA_TIGHTS = "#f6f1e8";

const alohaTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * アロハシャツの 花の 模様（Canvas で 描く。色は 上着の 色）。
 * ハイビスカスの 花（白・黄・ピンク）と 葉っぱを、くり返す 1まいに ちらす。
 */
function alohaTexture(base: string): THREE.CanvasTexture {
  const hit = alohaTexCache.get(base);
  if (hit) return hit;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    const leaf = (x: number, y: number, r: number) => {
      g.fillStyle = "#3f9a5a";
      g.beginPath();
      g.ellipse(x, y, r * 1.5, r * 0.55, r, 0, Math.PI * 2);
      g.fill();
    };
    const flower = (x: number, y: number, r: number, petal: string) => {
      g.fillStyle = petal;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#c8323c";
      g.beginPath();
      g.arc(x, y, r * 0.28, 0, Math.PI * 2);
      g.fill();
    };
    // 端で 切れても つながるよう、はみ出す 花は 反対がわにも 描く
    const spots: [number, number, number, string][] = [
      [44, 48, 26, "#fff6e8"],
      [172, 36, 20, "#ffd65a"],
      [120, 132, 28, "#ff9fb5"],
      [224, 156, 22, "#fff6e8"],
      [48, 204, 24, "#ffd65a"],
      [184, 232, 18, "#ff9fb5"],
    ];
    for (const [x, y, r] of spots) leaf(x + r * 0.9, y + r * 0.8, r * 0.7);
    for (const [x, y, r, col] of spots)
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) flower(x + dx, y + dy, r, col);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (g) {
    const img = new Image();
    img.onload = () => {
      g.fillStyle = base;
      g.fillRect(0, 0, S, S);
      g.drawImage(img, 0, 0, S, S);
      tex.needsUpdate = true;
    };
    img.src = `${import.meta.env.BASE_URL}img/fabric/aloha.webp`;
  }
  alohaTexCache.set(base, tex);
  return tex;
}

const alohaMatCache = new Map<string, THREE.Material>();
/** アロハシャツの 素材（模様の 絵を そのまま 色に 使う。陰は ほかの 服と 同じ 4だん）。 */
function alohaMaterial(base: string): THREE.Material {
  const hit = alohaMatCache.get(base);
  if (hit) return hit;
  const ref = softMaterial("#ffffff") as THREE.MeshToonMaterial;
  const m = new THREE.MeshToonMaterial({ map: alohaTexture(base), gradientMap: ref.gradientMap });
  pastelize(m, PASTEL_CLOTH);
  alohaMatCache.set(base, m);
  return m;
}

const yukataMatCache = new Map<string, THREE.Material>();
/** 浴衣の 布（模様の 絵を そのまま 色に 使う）。 */
export function yukataMaterial(base: string): THREE.Material {
  const hit = yukataMatCache.get(base);
  if (hit) return hit;
  const ref = softMaterial("#ffffff") as THREE.MeshToonMaterial;
  const m = new THREE.MeshToonMaterial({
    map: yukataTexture(base),
    gradientMap: ref.gradientMap,
    side: THREE.DoubleSide,
  });
  yukataMatCache.set(base, m);
  return m;
}

const matCache = new Map<string, THREE.Material>();
let gradient: THREE.DataTexture | null = null;

/** 布の模様（既存の4種は .png、追加の3種は .webp）。選んだ服の色に かける。 */
export type Fabric = "twill" | "knit" | "denim" | "check" | "fleece" | "cotton" | "leather";
/** 模様の くり返し（UV の 1 = 0.25m。tools/blender/build_avatar.py の FABRIC_TILE）。 */
const FABRIC_REPEAT: Record<Fabric, number> = {
  twill: 1.2,
  knit: 0.7,
  denim: 1,
  check: 1.1,
  fleece: 1.5,
  cotton: 1.6,
  leather: 1.8,
};
const WEBP_FABRICS = new Set<Fabric>(["fleece", "cotton", "leather"]);
const fabricCache = new Map<Fabric, THREE.Texture>();

function fabricTexture(f: Fabric): THREE.Texture {
  const hit = fabricCache.get(f);
  if (hit) return hit;
  const ext = WEBP_FABRICS.has(f) ? "webp" : "png";
  const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}img/fabric/${f}.${ext}`);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(FABRIC_REPEAT[f], FABRIC_REPEAT[f]);
  // 灰色の こさを そのまま「かける数」に使う（色の空間の変換をしない）
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  fabricCache.set(f, tex);
  return tex;
}

/** やわらかい陰（4だん）の素材。色ごとに1つだけ作って、みんなで使う。 */
/** 服・髪の色の パステル（はだは そのまま。はだの色を白くしない）。 */
const PASTEL_CLOTH: PastelOpts = { lift: 0.02, sat: 1.22, tint: "#fffaf2" };
const PASTEL_HAIR: PastelOpts = { lift: 0.01, sat: 1.18, tint: "#fff7ee" };

export function softMaterial(
  color: string,
  vertexColors = false,
  fabric?: Fabric,
  tone: "cloth" | "hair" | "skin" = "skin",
): THREE.Material {
  const key = `${color}|${vertexColors}|${fabric ?? ""}|${tone}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  if (!gradient) {
    // Three.js のトゥーンは赤成分だけを読む。逆光側を絞り、頬や袖の丸みを残す。
    const d = new Uint8Array([12, 18, 32, 61, 126, 207, 245, 255]);
    gradient = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
    gradient.minFilter = THREE.LinearFilter;
    gradient.magFilter = THREE.LinearFilter;
    gradient.needsUpdate = true;
  }
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: gradient,
    vertexColors,
    map: fabric ? fabricTexture(fabric) : null,
  });
  if (tone !== "skin") pastelize(m, tone === "hair" ? PASTEL_HAIR : PASTEL_CLOTH);
  if (tone === "hair") {
    // 毛の流れに沿う広い反射と縁の反射。テクスチャや追加の光源は不要。
    const pastel = m.onBeforeCompile;
    const baseKey = m.customProgramCacheKey();
    m.customProgramCacheKey = () => baseKey + "-satin";
    m.onBeforeCompile = (shader, renderer) => {
      pastel.call(m, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        vec3 eyeDir = normalize(vViewPosition);
        float edge = 1.0 - max(dot(normal, eyeDir), 0.0);
        float highlight = max(dot(normal, normalize(vec3(-.44, .71, .55))), 0.0);
        outgoingLight += vec3(1., .81, .64) * (.064 * pow(highlight, 13.) + .041 * edge * edge);
        #include <opaque_fragment>`,
      );
    };
  }
  matCache.set(key, m);
  return m;
}

export function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  if (k <= 1) c.multiplyScalar(k);
  else c.lerp(new THREE.Color("#ffffff"), k - 1);
  return `#${c.getHexString()}`;
}

/** 色の明るさだけを上げる（色あいは そのまま。頂点の色 0.8 をかけると元の色にもどる）。 */
function boost(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, c.r * k);
  c.g = Math.min(1, c.g * k);
  c.b = Math.min(1, c.b * k);
  return `#${c.getHexString()}`;
}

/** 着ぐるみの色（体・手足・おなか・耳の内がわ・しっぽ）。 */
const KIG_COLORS: Record<
  Kigurumi,
  {
    main: string;
    limb?: string;
    belly: string;
    inner: string;
    tail: string;
    hoodBase: "bear" | "cat" | "rabbit" | "none";
    tailBase: "bear" | "cat" | "rabbit" | "none";
  }
> = {
  bear: {
    main: "#9a6a48",
    belly: "#f0d9b8",
    inner: "#e2b98f",
    tail: "#9a6a48",
    hoodBase: "bear",
    tailBase: "bear",
  },
  cat: {
    main: "#f0b25e",
    belly: "#fff4e2",
    inner: "#f7a8b8",
    tail: "#f0b25e",
    hoodBase: "cat",
    tailBase: "cat",
  },
  rabbit: {
    main: "#f6f3ee",
    belly: "#ffffff",
    inner: "#f7b2c0",
    tail: "#ffffff",
    hoodBase: "rabbit",
    tailBase: "rabbit",
  },
  panda: {
    main: "#f8f7f3",
    limb: "#2b2d34",
    belly: "#ffffff",
    inner: "#2b2d34",
    tail: "#2b2d34",
    hoodBase: "none",
    tailBase: "bear",
  },
  frog: {
    main: "#74c27c",
    belly: "#f5f1d4",
    inner: "#f5f1d4",
    tail: "#74c27c",
    hoodBase: "none",
    tailBase: "none",
  },
  shiba: {
    main: "#e3a254",
    belly: "#fff4df",
    inner: "#fff0d6",
    tail: "#e3a254",
    hoodBase: "cat",
    tailBase: "none",
  },
};

/** 着ぐるみのときの色（null なら使わない）。髪・人の耳・ふつうの服の小物は かくす。 */
function kigurumiColor(name: string, cfg: AvatarConfig): string | null {
  const kind = cfg.kigurumi ?? "bear";
  const k = KIG_COLORS[kind] ?? KIG_COLORS.bear;
  const limb = k.limb ?? k.main;
  const side = name.replace(/_[LR]$/, "");
  switch (side) {
    case "top_torso":
      return cfg.figure === "f" ? null : k.main;
    case "top_torsoF":
      return cfg.figure === "f" ? k.main : null;
    case "sleeve":
    case "leg":
    case "hand":
      return limb;
    case "bottom_hips":
      return k.main;
    case "shoe":
      return shade(limb, 0.82);
    case "kig_belly":
      return k.belly;
    default:
      if (k.hoodBase !== "none" && name === `kig_hood_${k.hoodBase}`) return k.main;
      if (k.hoodBase !== "none" && name === `kig_inner_${k.hoodBase}`) return k.inner;
      if (k.tailBase !== "none" && name === `kig_tail_${k.tailBase}`) return k.tail;
      return null;
  }
}

/** 寝巻きのときの色（上下 同じ色・はだし）。 */
function pajamaColor(name: string, cfg: AvatarConfig): string | null {
  const c = cfg.pajama ?? "#a9cdeb";
  const side = name.replace(/_[LR]$/, "");
  switch (side) {
    case "top_torso":
      return cfg.figure === "f" ? null : c;
    case "top_torsoF":
      return cfg.figure === "f" ? c : null;
    case "sleeve":
    case "bottom_hips":
    case "leg":
      return c;
    case "hand":
    case "ear":
    case "skin_foot":
      return cfg.skin;
    case "acc_flowerPetals":
    case "acc_flowerCenter":
    case "acc_ribbon":
      return null;
    default:
      if (name === `hair_${cfg.hairStyle}`) return cfg.hair;
      if (name === `acc_tie_${cfg.hairStyle}`) return shade(cfg.hair, 0.7);
      if (name === `acc_clip_${cfg.hairStyle}`) return "#f2c14e";
      if (name === `acc_band_${cfg.hairStyle}`) return "#f3e3c8";
      return null;
  }
}

/** 部品の名前 → 色（null なら この設定では使わない）。 */
function colorFor(name: string, cfg: AvatarConfig): string | null {
  // 耳をおおう髪型では耳の端が毛先からのぞかないようにする。
  if (
    name.startsWith("ear_") &&
    ["bob", "lob", "hime", "long", "longwave", "halfup", "wavy", "clipbob", "headband"].includes(
      cfg.hairStyle,
    )
  )
    return null;

  // めがねは avatar-extras.tsx で いろいろな形を描く（GLB の 仮めがねは 使わない）
  if (name === "glasses_frame") return null;
  if (cfg.outfit === "kigurumi") return kigurumiColor(name, cfg);
  if (cfg.outfit === "pajama") return pajamaColor(name, cfg);
  if (name.startsWith("kig_")) return null;
  {
    // くつ（形を えらぶ）。着ぐるみでないときは、まるい「shoe」は使わない
    const st = shoeTypeOf(cfg);
    const shoe = cfg.shoes ?? SHOE_DEFAULT[st];
    const sd = name.replace(/_[LR]$/, "");
    if (sd === "shoe") return null;
    if (sd === "shoe_leather") return st === "leather" ? shoe : null;
    if (sd === "shoe_sneaker") return st === "sneaker" ? shoe : null;
    if (sd === "white_sneakerSole") return st === "sneaker" ? "#f6f6f4" : null;
    if (sd === "shoe_sandal") return st === "sandal" ? shoe : null;
    if (sd === "dark_sandalSole") return st === "sandal" ? "#d8c09a" : null;
    if (sd === "skin_foot") return st === "sandal" ? cfg.skin : null;
  }
  const suit = cfg.outfit === "suit";
  const santa = cfg.outfit === "santa";
  const aloha = cfg.outfit === "aloha";
  const hoodie = cfg.outfit === "casual" && casualStyleOf(cfg) === "hoodie";
  const yukata = cfg.outfit === "yukata";
  const bottom = bottomOf(cfg);
  const top = suit ? cfg.suit : santa ? SANTA_RED : cfg.coat;
  const pants = suit ? cfg.suit : santa ? SANTA_RED : cfg.pants;
  const female = cfg.figure === "f";
  const side = name.replace(/_[LR]$/, "");
  switch (side) {
    case "top_torso":
      return female ? null : top;
    case "top_torsoF":
      return female ? top : null;
    case "sleeve":
      return top;
    case "brass_suitButtons":
      return suit ? "#efc287" : null;
    case "top_suitHem":
    case "shirt_suitV":
    case "dark_suitLapel":
      if (!suit) return null;
      return side === "shirt_suitV"
        ? cfg.shirt
        : side === "dark_suitLapel"
          ? shade(top, 1.044)
          : top;
    case "cuff":
      return suit ? cfg.shirt : null;
    case "tie_suitTie":
      return suit && !female ? cfg.tie : null;
    case "tie_suitRibbon":
      return suit && female ? cfg.tie : null;
    case "top_hoodieHood":
      return hoodie ? shade(top, 0.93) : null;
    case "dark_hoodiePocket":
      return hoodie ? shade(top, 0.86) : null;
    case "white_hoodieStrings":
      return hoodie ? "#f2f2f2" : null;
    case "bag_backpack":
      return !suit && bagStyleOf(cfg) === "backpack" ? (cfg.bagColor ?? "#2b2f37") : null;
    case "bottom_hips":
      if (yukata) return null;
      return bottom === "pants" ? pants : null;
    case "bottom_skirt":
      if (yukata) return null;
      return bottom === "skirt" ? pants : null;
    case "leg":
      // アロハは 短パン（足は はだ）。サンタの スカートは 白い タイツ
      if (aloha || yukata) return cfg.skin;
      if (bottom === "skirt") return suit ? "#3b302c" : santa ? SANTA_TIGHTS : cfg.skin;
      return pants;
    case "hand":
    case "ear":
      return cfg.skin;
    case "acc_flowerPetals":
      return cfg.accessory === "flower" ? "#fff3c4" : null;
    case "acc_flowerCenter":
      return cfg.accessory === "flower" ? "#f2b705" : null;
    case "acc_ribbon":
      return cfg.accessory === "ribbon" && cfg.hairStyle !== "ponytail" ? "#e85c7a" : null;
    default:
      if (name === `hair_${cfg.hairStyle}`) return cfg.hair;
      // 髪をむすぶ ゴム（ポニーテール・ハーフアップ・みつあみ）。かざりが リボンなら ピンク
      if (name === `acc_tie_${cfg.hairStyle}`)
        return cfg.accessory === "ribbon" ? "#e85c7a" : shade(cfg.hair, 0.7);
      // ヘアピン（黄色）・カチューシャ（クリーム色）
      if (name === `acc_clip_${cfg.hairStyle}`) return "#f2c14e";
      if (name === `acc_band_${cfg.hairStyle}`) return "#f3e3c8";
      return null;
  }
}

/** 部品の名前 → 布の模様（スーツは ツイル・着ぐるみは フリース・Tシャツは コットン・革靴やバッグは レザー）。 */
function fabricFor(name: string, cfg: AvatarConfig): Fabric | undefined {
  const side = name.replace(/_[LR]$/, "");
  if (cfg.outfit === "kigurumi") {
    if (
      side === "top_torso" ||
      side === "top_torsoF" ||
      side === "sleeve" ||
      side === "leg" ||
      side === "hand" ||
      side === "bottom_hips" ||
      side === "shoe" ||
      side === "kig_belly" ||
      name.startsWith("kig_hood_") ||
      name.startsWith("kig_tail_")
    )
      return "fleece";
    return undefined;
  }
  if (side === "shoe_leather" || side === "bag_backpack") return "leather";
  if (cfg.outfit === "pajama") return "check";
  const suit = cfg.outfit === "suit";
  // アロハの 上着は 花の 模様（alohaMaterial）。サンタは ふわっと した ニット
  if (
    (cfg.outfit === "aloha" || cfg.outfit === "yukata") &&
    (side === "top_torso" || side === "top_torsoF" || side === "sleeve")
  )
    return undefined;
  if (cfg.outfit === "santa")
    return side === "leg" && bottomOf(cfg) === "skirt" ? undefined : "knit";
  if (
    side === "top_torso" ||
    side === "top_torsoF" ||
    side === "sleeve" ||
    side === "top_suitHem"
  ) {
    if (suit) return "twill";
    const cs = casualStyleOf(cfg);
    return cs === "tshirt" ? "cotton" : cs === "jacket" ? "twill" : "knit";
  }
  if (side === "bottom_hips" || (side === "leg" && bottomOf(cfg) === "pants"))
    return suit ? "twill" : "denim";
  if (side === "bottom_skirt") return suit ? "twill" : "check";
  return undefined;
}

/** GLB の中身から、設定に合う部品を選んで色をぬる（形は共有。メッシュだけ新しく作る）。 */
export function pickParts(scene: THREE.Object3D, cfg: AvatarConfig): AvatarParts {
  const at = (n: string) => scene.getObjectByName(n)?.position.clone() ?? new THREE.Vector3();
  const joints: AvatarJoints = {
    head: at("joint_head"),
    shoulderL: at("joint_shoulder_L"),
    shoulderR: at("joint_shoulder_R"),
    hipL: at("joint_hip_L"),
    hipR: at("joint_hip_R"),
  };
  const out: AvatarParts = { joints, body: [], head: [], armL: [], armR: [], legL: [], legR: [] };
  const shape = wornFaceShape(cfg);
  scene.traverse((o) => {
    const src = o as THREE.Mesh;
    if (!src.isMesh) return;
    const name = src.name;
    const color = colorFor(name, cfg);
    if (!color) return;
    // 髪は頂点の色（つやの帯。ふつうの所は 0.8）を使うので、色を明るくしておく
    const isHair = name.startsWith("hair_");
    const alohaTop = cfg.outfit === "aloha" && /^(top_torsoF?|sleeve_[LR])$/.test(name);
    const yukataTop = cfg.outfit === "yukata" && /^(top_torsoF?|sleeve_[LR])$/.test(name);
    const m = new THREE.Mesh(
      src.geometry,
      isHair
        ? softMaterial(boost(color, 1.25), true, undefined, "hair")
        : alohaTop
          ? alohaMaterial(color)
          : yukataTop
            ? yukataMaterial(color)
            : softMaterial(
                color,
                false,
                fabricFor(name, cfg),
                color === cfg.skin ? "skin" : "cloth",
              ),
    );
    m.name = name;
    if (/^(sleeve|hand|cuff)_L$/.test(name)) {
      out.armL.push(m);
    } else if (/^(sleeve|hand|cuff)_R$/.test(name)) {
      out.armR.push(m);
    } else if (/^(leg|shoe\w*|white_sneakerSole|dark_sandalSole|skin_foot)_L$/.test(name)) {
      out.legL.push(m);
    } else if (/^(leg|shoe\w*|white_sneakerSole|dark_sandalSole|skin_foot)_R$/.test(name)) {
      out.legR.push(m);
    } else if (/^(hair_|ear_|glasses_|acc_|kig_hood_|kig_inner_)/.test(name)) {
      m.position.copy(src.position).sub(joints.head);
      if (isHair) m.geometry = drapeHair(src.geometry, m.position, cfg.hairStyle, shape);
      if (name.startsWith("ear_")) m.position.x *= earScale(shape);
      out.head.push(m);
    } else {
      m.position.copy(src.position);
      // 細身の上着でもボタン・結び目の裏が身頃に接するようにする。
      if (name === "brass_suitButtons") m.position.z -= cfg.figure === "f" ? 0.007 : 0.004;
      if (name === "tie_suitRibbon") m.position.z -= 0.01;
      if (name === "tie_suitTie") m.position.z -= 0.002;
      out.body.push(m);
    }
  });
  return out;
}
