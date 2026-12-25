import type { BufferGeometry, Material, Matrix4 } from "three";
import type {
  FaceShape,
  Figure,
  HairStyle,
  HairTip,
  SocksStyle,
  SuitNeck,
  TopMark,
  TopPattern,
} from "@/lib/store";
import {
  ARM_OUT,
  join,
  mirror,
  type Detail,
  type P2,
  type P3,
  type Torso,
} from "@/three/avatar/form";

/** 付く 所。body = 体（足の 下が y=0）、head = 頭の まん中が 原点、arm = 肩が 原点、leg = 股が 原点。L = 自分の 左（x が ＋）。 */
export type Joint = "body" | "head" | "armL" | "armR" | "legL" | "legR";

/** 部品の 1かたまり。同じ 関節・同じ 材質の 物は、build.ts が 1つに まとめて 1回で 描く。 */
export interface Piece {
  on: Joint;
  geo: BufferGeometry;
  /** 材質（書かなければ 頂点の 色の 布。materials.ts の paint）。 */
  mat?: Material;
  /** 上着の もよう（topPattern）を 貼る 所。 */
  print?: boolean;
  /** くつ（座敷で ぬぐ 物）。 */
  off?: boolean;
  /** いすに 座った ときの 形（スカート・長い コートの すそ）。sew.ts の lapDown で 作る。 */
  sit?: BufferGeometry;
}
type PieceOptions = Omit<Piece, "on" | "geo">;
/** 関節に 付ける（いくつでも 1つに つなぐ）。 */
export const on = (joint: Joint, geos: BufferGeometry[], o: PieceOptions = {}): Piece => ({
  on: joint,
  geo: geos.length === 1 ? geos[0]! : join(geos),
  ...o,
});
/**
 * 左右の うで・足。形は 自分の 左がわだけを 書く（右は うつす。うでは 体の 丸みに そって 少し 外へ 開く）。
 * side = 1 左・-1 右（左右で 色を 変える ときだけ 使う）。
 */
export const sides = (
  limb: "arm" | "leg",
  make: (side: 1 | -1) => BufferGeometry[],
  o: PieceOptions = {},
): Piece[] =>
  ([1, -1] as const).map((s) => {
    const left = join(make(s));
    const g = s === 1 ? left : mirror(left);
    if (limb === "arm") g.rotateZ(s * ARM_OUT);
    return { on: `${limb}${s === 1 ? "L" : "R"}` as Joint, geo: g, ...o };
  });

/** 部品の 関数が 受けとる 物。色は 全部 "#rrggbb"。 */
export interface PartArgs {
  /** 選んだ id。 */
  id: string;
  /** その 部品の おもな 色・2つ目の 色（coat2。前からの 服で 選んで いない ときは 無い）。 */
  color: string;
  color2?: string;
  figure: Figure;
  /** 体の 形の 式（form.ts の onBody・frontOf に わたす）。 */
  t: Torso;
  skin: string;
  shirt: string;
  tie: string;
  /** スーツの 首もと・くつした・上着の もよう・しるし。 */
  neck: SuitNeck;
  socks: SocksStyle;
  socksColor: string;
  /** 見えて いる 足の 色（はだ・スーツの スカートは タイツ）。 */
  legs: string;
  pattern: TopPattern;
  mark: TopMark;
  face: FaceShape;
  hair: HairStyle;
  hairColor: string;
  tip: HairTip;
  hair2: string;
  detail: Detail;
  /** 頭の 部品だけ: いまの 髪の 表面（角度は 度・0 が 正面・＋が 自分の 左、高さは 頭の まん中から m）に 乗せる 行列。ぼうしの 下には 入らない。 */
  onHair: (deg: number, y: number, lift?: number) => Matrix4;
  /** かばん・首もとだけ: 着て いる 上着の 厚み（m）。角度は 正面が 0・自分の 左が ＋、高さは 体の 高さ（bag-fit.ts）。 */
  over: (a: number, y: number) => number;
  /** 下の 服だけ: 長い コートの 内がわの 広さ（体の 高さ → 浮きの 上限 m）。コートを 着て いない ときは 無い。 */
  room?: (y: number) => number;
}

/** ぼうしが 髪を おさえる 情報。ふちより 上の 髪は、頭の 表から lift までに 平らに なる。 */
export interface HairPress {
  /** ぼうしの ふちの 高さ（前・横・後ろ。頭の まん中から m）。 */
  rim: P3;
  /** 髪に のこす 厚み（m。ぼうしの 内がわは これより 外に 作る）。 */
  lift: number;
}
/** 首もと・せなかの 物の 出っぱり: 体の 高さ [下, 上] の 間は、長い 髪が 体の 表から out だけ 外を 通る。 */
export interface HairClear {
  y: P2;
  out: number;
  /** 後ろだけ（かばん・フード）。 */
  back?: boolean;
  /** せなかの かばん: 横の 半分（m）。この はばの 髪は、せなかと かばんの 間に 入る（かばんが 髪に かくれない）。 */
  under?: number;
}

/** 部品 1つ。 */
export interface PartDef {
  make: (a: PartArgs) => Piece[];
  /** ぼうし: 髪を おさえる。 */
  press?: HairPress;
  /** 上着・首もと・かばん: 長い 髪が よける。 */
  clear?: HairClear;
  /** 下の 服: 足が 見える（はだの 足・タイツ・くつしたを 土台が 足す）。 */
  bare?: boolean;
  /** 上着: 下の 服まで つながって いる（ワンピース。下の 服を 出さず、はだの 足に する）。 */
  whole?: boolean;
  /** ひざ上までの コート: 布の [高さ, 浮き]（下 → 上）。スカートを この 内がわに おさえる（すそから 突きぬけない）。 */
  cover?: P2[];
  /** 上着: むねの しるしを 出す 所（まん中からの 横・高さ・大きさ m。marks.ts）。無ければ 出さない。 */
  markAt?: { x: number; y: number; size: number };
}
/** 組の ファイルが 出す 表（catalog.ts の id が 全部 ある ことは tests/avatar-catalog.test.ts が 見る）。 */
export type PartTable<Id extends string> = Partial<Record<Id, PartDef>>;
