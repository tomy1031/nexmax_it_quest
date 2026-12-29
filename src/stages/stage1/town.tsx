import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { box, cyl, FLAT, merge, paint, shade } from "@/factory/kit";
import { AUTUMN_GINKGO, Many, Prop, type Place } from "@/factory/props";
import { JpMany, JpProp } from "@/factory/jp-props";
import { Falling } from "@/factory/atmosphere";
import { useSceneSeason, type SceneSeason } from "@/lib/season";
import { useSettings } from "@/lib/store";
import { Noren, VSign } from "@/factory/town-parts";
import { ContactShadow, WallAoStrip } from "@/factory/wood-texture";
import { WhySpot } from "@/three/WhySpot";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { AR_RUBY, FONT_FAMILY, drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";

/**
 * 町なみ。駅前の通りの「家の前〜交差点〜メトロの入口」のまわりに、店・看板・電柱・イチョウ並木・遠くのビルを置く。
 * 建物と道の物は、日本の 3D 素材（Free Game 3D Assets・CC0。docs/design/12_日本の3D素材.md）。
 * 素材は実寸（1 = 1m）なので、ちびキャラ（身長 約1.2m）に合うように、建物は 0.75〜0.88 倍で置く。
 * 進行に関わる物（信号・押しボタン・入口）は StreetScene.tsx にある。ここは見た目と、寄り道の「町の 場所」の印だけ。
 *
 * 決まり: 正面は +z（素材の正面も +z にそろえてある）。建物は「正面の線」と「まん中」で置く（place）。
 *   手前の列（家の側）   … 正面 z=-0.4（向き 0）
 *   向かいの列           … 正面 z=13.7（向き π）。まん中（x=-8〜8）は町内の神社
 *   交差する道の西の列   … 正面 x=25.2（向き π/2）
 *   交差する道の東の列   … 正面 x=38.8（向き -π/2）。横断歩道を わたった 角に 交番
 *   メトロの入口のある通り … 南の列は正面 z=-0.4（コンビニ）、北の列は正面 z=3.6（向き π）
 * 素材は奥行きが 9〜13m あるので、角では奥どうしがぶつからないように、交差する道の列の始まりを少し下げてある。
 * 木は季節で入れかわる（SeasonTrees。季節は src/lib/season.ts。入社式の 4月1日は春）:
 *   春 … 並木も桜にし、花びらが散って地面にもつもる（4月の下旬は葉桜）／5月 … 明るい若葉／夏 … イチョウと桜の緑の葉／
 *   秋 … イチョウは黄色・桜は紅葉（頂点の色を置きかえる）／冬 … 葉の落ちた木。
 * 画質「軽い」では、遠くのビルと小物の飾りを置かない。
 */

const R0 = 0;
const RPI = Math.PI;
const RW = Math.PI / 2; // 正面が +x
const RE = -Math.PI / 2; // 正面が -x

/** 素材の 幅（x）と 奥行き（z）。npm run assets:fetch:jp の表の値（m）。 */
const SIZE: Record<string, [number, number]> = {
  "town/kanban1": [4.56, 9.97],
  "town/kanban2": [9.12, 10.21],
  "town/zakkyo1": [6.04, 13.06],
  "town/zakkyo2": [12.02, 15.01],
  "town/diner": [3.96, 7.11],
  "town/apartment": [16.26, 12.15],
  "town/konbini": [21.04, 14.5],
  "town/koban": [8.99, 7.41],
  "town/sento": [13.5, 25.9],
  "town/arcade": [7.0, 9.87],
};

type B = [url: string, scale: number, rot: number, front: number, mid: number];

/** 正面の線（front）と、列にそった まん中（mid）から、置く場所を出す。 */
function place([url, s, r, front, mid]: B): Place {
  const d = (SIZE[url]?.[1] ?? 4) * s;
  if (r === R0) return { p: [mid, 0, front - d / 2], r, s };
  if (r === RPI) return { p: [mid, 0, front + d / 2], r, s };
  if (r === RW) return { p: [front - d / 2, 0, mid], r, s };
  return { p: [front + d / 2, 0, mid], r, s };
}

const K = 0.88;
/**
 * 歩道の 上の 高さ。5cm より 高く すると、足もとの かげ（SceneLook。床から 5cm より 上の 物を 見る）が
 * 歩道 ぜんぶを「物の 下」と まちがえて、道が 暗い 茶色に なる。
 */
const WALK_Y = 0.036;
/** 銭湯（向かいの列。前は看板建築だった所）。 */
const SENTO_X = 11;
const SENTO_S = 0.8;
/**
 * 商店街の入口（向かいの列の東の はし。門は 歩く 道の 方を 向く）。
 * 前は 交差する道の 西の 列の 北（z=27）に あったが、歩く 道から 見えず、町の 場所の ピンが 関係ない 所に
 * うかんで 見えた（tomy さん 2026-12-16）ので、家の 前の 歩道から 見える 所に 動かした。
 */
const ARCADE_X = 22.7;
/**
 * 小さい公園（交差する道の東の列の北。x=39〜47・z=12.6〜20.6）。
 * 角の 店を のけて、メトロの 入口の 通りまで 広げた（x=39〜42.8・z=4〜12.6。横断歩道を わたった 所から 見える。tomy さん 2026-12-16）。
 */
const PARK = { x: 43, z: 16.6 };
/** 駅前の大きな商業ビル（メトロの入口の通りの つきあたりの 南。遠景）。 */
const DEPART: Place = { p: [86, 0, -26], r: RE, s: 0.75 };
const BUILDINGS: B[] = [
  // 手前の列（家の側）: 看板建築の商店・5階建てのアパート（家）・定食屋・看板建築・角の雑居ビル
  ["town/kanban1", K, R0, -0.4, -18],
  ["town/kanban2", K, R0, -0.4, -12],
  ["town/apartment", 0.74, R0, -0.4, 0],
  ["town/diner", 1, R0, -0.4, 8],
  ["town/kanban1", K, R0, -0.4, 12],
  ["town/kanban2", K, R0, -0.4, 18],
  ["town/zakkyo1", 0.75, R0, -0.4, 25],
  // 向かいの列（まん中は神社。となりは銭湯。煙突は うしろ）
  ["town/zakkyo2", K, RPI, 13.7, -14],
  ["town/sento", SENTO_S, RPI, 13.7, SENTO_X],
  ["town/diner", 1, RPI, 13.7, 18],
  // 商店街の入口（アーケードの門。歩く 道から 見える）
  ["town/arcade", 0.8, RPI, 13.7, ARCADE_X],
  // 交差する道の西の列
  ["town/kanban1", K, RW, 25.2, -12.8],
  ["town/kanban1", K, RW, 25.2, -16.8],
  ["town/zakkyo2", K, RW, 25.2, -24.1],
  ["town/kanban2", K, RW, 25.2, -33.6],
  ["town/kanban2", K, RW, 25.2, 27],
  ["town/zakkyo1", K, RW, 25.2, 33.9],
  // 交差する道の東の列（横断歩道を わたった 角に 交番。信号の 向こうに 見える）
  ["town/koban", K, RE, 38.8, -4.35],
  ["town/kanban2", K, RE, 38.8, -13],
  ["town/zakkyo2", K, RE, 38.8, -22.5],
  ["town/kanban1", K, RE, 38.8, -30],
  // （z=12〜21 は 小さい 公園。Park）
  ["town/zakkyo2", K, RE, 38.8, 26.1],
  ["town/kanban1", K, RE, 38.8, 33.6],
  // メトロの入口のある通り（南はコンビニ・北の列）
  ["town/konbini", 0.75, R0, -0.4, 55.8],
  // （x=38.5〜42.8 は 公園の 入口。Park）
  ["town/diner", 1, RPI, 3.6, 44.8],
  ["town/zakkyo1", K, RPI, 3.6, 50.5],
  ["town/kanban2", K, RPI, 3.6, 57.2],
];

/** 同じ素材ごとにまとめる（1つの素材は1回の描画で全部出す）。 */
const BUILDING_GROUPS: [string, Place[]][] = (() => {
  const m = new Map<string, Place[]>();
  for (const b of BUILDINGS) m.set(b[0], [...(m.get(b[0]) ?? []), place(b)]);
  return [...m.entries()];
})();

/** 町内の神社（向かいの列のまん中。鳥居は道に向く）。 */
const SHRINE_X = 2;

/** 地面（あたたかいクリーム歩道・やわらかラベンダースレート車道・点字ブロック・タイルの目地）。 */
function Ground() {
  const geo = useMemo(() => {
    const walk = "#fdebd2";
    const curb = "#ded6c6";
    const road = "#c6c9d6";
    const paved = { surf: "tile" } as const;
    const parts = [
      // 車道（明るい はい色の アスファルト）
      box(48, 0.04, 7.4, road, { pos: [3.7, -0.02, 7.0], surf: "asphalt" }),
      box(8.6, 0.04, 92, road, { pos: [32, -0.021, 0], surf: "asphalt" }),
      box(260, 0.1, 200, "#eadfc8", { pos: [20, -0.06, 0], surf: null }),
      box(44, 0.05, 0.12, "#fafcff", { pos: [3.7, 0.0, 7.0] }),
      box(0.12, 0.05, 34, "#fafcff", { pos: [32, 0.0, 28] }),
      box(0.12, 0.05, 40, "#fafcff", { pos: [32, 0.0, -24] }),
      // 停止線
      box(4, 0.05, 0.3, "#fafcff", { pos: [30, 0.0, 4.6] }),
      box(4, 0.05, 0.3, "#fafcff", { pos: [34, 0.0, -1.2] }),
      // 歩道
      box(48, 0.14, 3.6, walk, { pos: [3.7, WALK_Y - 0.07, 1.4], ...paved }),
      box(48, 0.14, 3.0, walk, { pos: [3.7, WALK_Y - 0.07, 12.2], ...paved }),
      box(2.5, 0.14, 46, walk, { pos: [26.45, WALK_Y - 0.07, -23.4], ...paved }),
      box(2.5, 0.14, 32, walk, { pos: [26.45, WALK_Y - 0.07, 29.7], ...paved }),
      box(2.5, 0.14, 46, walk, { pos: [37.55, WALK_Y - 0.07, -23.4], ...paved }),
      box(2.5, 0.14, 42, walk, { pos: [37.55, WALK_Y - 0.07, 24.6], ...paved }),
      box(26, 0.14, 4.0, walk, { pos: [49.3, WALK_Y - 0.07, 1.6], ...paved }),
      // 神社の 境内（白っぽい 砂利）と 参道の 石だたみ
      box(13.5, 0.04, 17.5, "#f3ecdb", { pos: [SHRINE_X, 0.0, 22.5], surf: "ballast" }),
      box(1.5, 0.06, 5.6, "#d8d2c4", { pos: [SHRINE_X, 0.01, 16.6], surf: "stone" }),
      // 縁石
      box(48, 0.18, 0.15, curb, { pos: [3.7, -0.034, 3.22] }),
      box(48, 0.18, 0.15, curb, { pos: [3.7, -0.034, 10.72] }),
    ];
    // 点字ブロック（あたたかい黄色い線）: 手前の歩道 → 横断歩道 → 向こう → メトロの入口へ
    const yellow = "#f7cb3d";
    const strip = (x0: number, x1: number, z: number) => {
      parts.push(box(x1 - x0, 0.03, 0.3, yellow, { pos: [(x0 + x1) / 2, 0.031, z] }));
      for (let k = -1; k <= 1; k += 1) {
        parts.push(
          box(x1 - x0, 0.015, 0.03, shade(yellow, 0.82), {
            pos: [(x0 + x1) / 2, 0.0415, z + k * 0.09],
          }),
        );
      }
    };
    const dots = (x: number, z: number) => {
      parts.push(box(0.6, 0.03, 0.6, yellow, { pos: [x, 0.031, z] }));
      for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 4; j += 1) {
          parts.push(
            box(0.05, 0.02, 0.05, shade(yellow, 0.82), {
              pos: [x - 0.21 + i * 0.14, 0.039, z - 0.21 + j * 0.14],
            }),
          );
        }
      }
    };
    strip(-19, 26.6, 1.2);
    dots(26.9, 1.2);
    dots(37.6, 1.2);
    strip(37.9, 41.9, 1.2);
    dots(42.2, 1.2);
    return merge(parts);
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 建物・縁石・止まって いる 車の 足元の、うすい あたたかい かげ（木の 下は Boulevard の 木もれ日）。 */
function StreetContactShadows() {
  return (
    <group>
      <WallAoStrip position={[3.7, -0.35]} length={48} depth={0.6} y={0.038} opacity={0.24} />
      <WallAoStrip position={[3.7, 3.25]} length={48} depth={0.6} y={0.008} opacity={0.24} />
      <WallAoStrip
        position={[3.7, 10.7]}
        length={48}
        depth={0.6}
        rotationY={Math.PI}
        y={0.008}
        opacity={0.22}
      />
      <ContactShadow position={[8, 5.2]} size={[3.6, 1.9]} y={0.015} opacity={0.24} />
      <ContactShadow position={[-9, 8.8]} size={[4.0, 2.0]} y={0.015} opacity={0.24} />
      {[-10, -2, 6, 14].map((x) => (
        <ContactShadow key={x} position={[x, 11.6]} size={[3.6, 1.7]} y={0.039} opacity={0.16} />
      ))}
    </group>
  );
}

/** 遠くのビル（日本の素材のオフィスビル。町を まるく 囲み、まん中を 向く）。数を決めて毎回同じ並びにする。 */
const FAR: Place[] = Array.from({ length: 16 }, (_, i) => {
  const ang = (i / 16) * Math.PI * 2 + 0.17;
  const dist = 78 + ((i * 37) % 5) * 9;
  const x = 20 + Math.cos(ang) * dist;
  const z = 4 + Math.sin(ang) * dist;
  // 正面（+z）を 町の まん中に 向ける
  return {
    p: [x, 0, z] as [number, number, number],
    r: Math.atan2(20 - x, 4 - z),
    s: 0.85 + (i % 3) * 0.12,
  };
});

const GINKGO: Place[] = [
  // 向かいの歩道（イチョウ並木。x=22 は 商店街の 門を かくすので 置かない）
  ...[-18, -10, -2, 6, 14].map((x) => ({
    p: [x, 0, 11.6] as [number, number, number],
    s: 0.72,
    r: x,
  })),
  // 手前の歩道（車道がわ）
  { p: [10, 0, 2.95], s: 0.62, r: 1 },
  { p: [20, 0, 2.95], s: 0.62, r: 2 },
  // 交差する道
  ...[-12, -20, -28, 20, 28].map((z) => ({
    p: [26.3, 0, z] as [number, number, number],
    s: 0.7,
    r: z,
  })),
  ...[-12, -20, -28, 16, 24, 32].map((z) => ({
    p: [37.7, 0, z] as [number, number, number],
    s: 0.7,
    r: z,
  })),
  // 小さい 公園の 木
  { p: [PARK.x + 3.2, 0, PARK.z - 3.0], s: 0.75, r: 6 },
  { p: [PARK.x - 1.0, 0, PARK.z - 3.3], s: 0.7, r: 7 },
  // 神社の 森（社殿の まわり）
  { p: [SHRINE_X - 6.2, 0, 19.5], s: 0.85, r: 3 },
  { p: [SHRINE_X - 5.6, 0, 27.5], s: 0.95, r: 4 },
  { p: [SHRINE_X + 4.8, 0, 29.5], s: 0.9, r: 5 },
];

/** 落ち葉（木の下に散らす）。 */
const LITTER: Place[] = GINKGO.flatMap((g, i) =>
  [0, 1, 2, 3].map((k) => ({
    p: [
      g.p[0] + Math.cos(i * 2.1 + k * 1.7) * (0.6 + k * 0.45),
      WALK_Y + 0.005,
      g.p[2] + Math.sin(i * 1.3 + k * 2.3) * (0.5 + k * 0.3),
    ] as [number, number, number],
    r: i + k,
    s: 1.2,
  })),
);

/** 2本の桜（向かいの歩道）。 */
const CHERRY: Place[] = [
  { p: [16.6, 0, 12.4], s: 0.8, r: 0 },
  { p: [-7.2, 0, 12.6], s: 0.7, r: 0 },
];

/** 歩く 所から はなれた 木（かたまりを あらく する）。 */
const isFar = ([x, , z]: Place["p"]) => z > 13 || z < -6 || x > 26;

/** 木の 植えこみ（根もとの 花・店先の 鉢）。[x, y, z, はば, 高さ, おくゆき, 花の 色]。 */
const BEDS: [number, number, number, number, number, number, string][] = [
  [10, WALK_Y, 2.92, 1.5, 0.34, 0.34, "#ffc2d4"],
  [20, WALK_Y, 2.92, 1.5, 0.34, 0.34, "#ffe08a"],
  ...[-18, -10, -2, 6, 14].map((x, i): (typeof BEDS)[number] => [
    x,
    WALK_Y,
    11.5,
    1.7,
    0.36,
    0.5,
    ["#ffc2d4", "#fff1c9", "#c9c4ff"][i % 3]!,
  ]),
];
const POTS: [number, number, number, string][] = [
  // 路地の 角と 店先（朝に 水を やった ばかりの 鉢）
  [5.45, 0.0, 0.36, "#c9c4ff"],
  [5.85, 0.12, 0.5, "#ffc2d4"],
  [10.45, 0.0, 0.4, "#fff1c9"],
  [13.35, 0.0, 0.46, "#ffc2d4"],
  [-2.2, 0.1, 0.62, "#ffc2d4"],
  [2.2, 0.1, 0.62, "#ffc2d4"],
  [2.72, 0.02, 0.44, "#ffe08a"],
  [-2.72, 0.02, 0.44, "#ffe08a"],
];

/** 季節の木（並木・2本の 桜・植えこみ・店先の 鉢）。形は foliage.tsx で、何本でも 2回で 描く。 */
function seasonTrees(season: SceneSeason): TreeAt[] {
  const pink = season === "spring" || season === "hazakura";
  // 桜は イチョウより 低いので、大きめに 置く。冬は 葉の 落ちた 枝
  const row = pink || season === "winter" ? "sakura" : "ginkgo";
  return [
    ...GINKGO.map((g): TreeAt => ({
      kind: row,
      p: g.p,
      r: g.r,
      s: (g.s ?? 1) * (row === "sakura" ? 1.7 : 1),
      far: isFar(g.p),
    })),
    ...CHERRY.map((c): TreeAt => ({ kind: "sakura", p: c.p, r: c.r, s: (c.s ?? 1) * 1.3 })),
    ...BEDS.map(([x, y, z, w, h, d, bloom]): TreeAt => ({
      kind: "shrub",
      p: [x, y, z],
      r: 0,
      size: [w, h, d],
      bloom,
    })),
    ...POTS.map(([x, z, h, bloom]): TreeAt => ({
      kind: "shrub",
      p: [x, WALK_Y + h * 0.62, z],
      r: 0,
      size: [h * 1.15, h * 1.05, h * 1.15],
      bloom,
    })),
  ];
}

function SeasonTrees() {
  const season = useSceneSeason();
  const low = useSettings((st) => st.quality) === "low";
  const pink = season === "spring" || season === "hazakura";
  const trees = useMemo(() => seasonTrees(season), [season]);
  // 店先の 鉢と、地面に つもった 花びら（1まいの 小さい 四角。いっしょに 1回で 描く）
  const extra = useMemo(
    () =>
      merge([
        ...POTS.flatMap(([x, z, h]) => [
          cyl(h * 0.42, h * 0.62, "#e79a78", { pos: [x, WALK_Y + h * 0.31, z], surf: null }, 16),
          cyl(h * 0.46, h * 0.13, "#f0ab8a", { pos: [x, WALK_Y + h * 0.6, z], surf: null }, 16),
        ]),
        ...(pink ? petals(low ? 14 : 44) : []),
      ]),
    [pink, low],
  );
  useEffect(() => () => extra.dispose(), [extra]);
  return (
    <>
      <Foliage trees={trees} extra={extra} />
      {season === "autumn" && (
        <Many url="street/ginkgo-litter" at={LITTER} recolor={AUTUMN_GINKGO} />
      )}
      {season === "spring" && (
        <Falling kind="petal" center={[13, 0, 6.6]} box={[44, 5.6, 15]} count={420} />
      )}
    </>
  );
}

/** 地面に 散った 花びら（木の 下に 多く、車道の はしにも 少し）。 */
function petals(perTree: number) {
  const colors = ["#ffd3e0", "#ffe6ee", "#fbbfd1"];
  return GINKGO.filter((g) => !isFar(g.p) || g.p[0] > 26).flatMap((g, i) =>
    Array.from({ length: perTree }, (_, k) => {
      const a = k * 2.39996 + i;
      const r = 0.5 + ((k * 37 + i * 11) % 29) / 9;
      const x = g.p[0] + Math.cos(a) * r * 1.35;
      const z = g.p[2] + Math.sin(a) * r * 0.75;
      // 車道は 歩道より 低い
      const y = z > 3.3 && z < 10.65 && x < 27.5 ? 0.004 : 0.0485;
      return paint(new THREE.PlaneGeometry(0.075, 0.05), colors[k % 3]!)
        .rotateX(-Math.PI / 2)
        .rotateY(k * 1.7)
        .translate(x, y, z);
    }),
  );
}

export function Town() {
  const low = useSettings((st) => st.quality) === "low";
  return (
    <>
      <Ground />
      <StreetContactShadows />
      {/* 遠くのビル・駅前の大きな商業ビル（画質「軽い」では置かない） */}
      {!low && <JpMany url="town/office-far" at={FAR} />}
      {!low && <JpMany url="town/depart" at={[DEPART]} />}
      {BUILDING_GROUPS.map(([url, at]) => (
        <JpMany key={url} url={url} at={at} />
      ))}

      <SeasonTrees />

      {/* 電柱（7m くらい おき。家の 前は あけて、通りが よく 見える ように する。電線の 向きに 腕が 直角） */}
      <JpMany
        url="town/pole"
        at={[
          ...[-18, -11, -5, 13.2, 22].map((x) => ({
            p: [x, 0, 3.45] as [number, number, number],
            r: Math.PI / 2,
            s: 0.82,
          })),
          ...[-14, -6, 10, 18].map((x) => ({
            p: [x, 0, 10.95] as [number, number, number],
            r: Math.PI / 2,
            s: 0.82,
          })),
          ...[-34, -26, -18, -10].map((z) => ({
            p: [27.45, 0, z] as [number, number, number],
            r: 0,
            s: 0.82,
          })),
          ...[12, 20, 28].map((z) => ({
            p: [36.6, 0, z] as [number, number, number],
            r: 0,
            s: 0.82,
          })),
          ...[44, 52].map((x) => ({
            p: [x, 0, 3.3] as [number, number, number],
            r: Math.PI / 2,
            s: 0.82,
          })),
        ]}
      />
      <JpMany
        url="town/streetlight"
        at={[
          { p: [-7.6, 0, 3.3], r: Math.PI },
          { p: [16, 0, 3.3], r: Math.PI },
          { p: [-6, 0, 10.9], r: 0 },
          { p: [8, 0, 10.9], r: 0 },
          { p: [37.8, 0, 3.4], r: Math.PI },
        ]}
      />
      <JpMany
        url="town/guardrail"
        at={[4, 8, 12, 16, 20, 24].map((x) => ({
          p: [x, WALK_Y, 3.0] as [number, number, number],
        }))}
      />
      <Many
        url="street/bollard"
        at={[
          { p: [26.3, WALK_Y, 3.0] },
          { p: [27.1, WALK_Y, 3.0] },
          { p: [37.1, WALK_Y, 3.0] },
          { p: [37.9, WALK_Y, 3.0] },
        ]}
      />

      <Shrine />
      <BusStop />
      <Park low={low} />
      <KobanSign />
      {/* 銭湯の のれん（かなの「ゆ」。入口の 唐破風の 下） */}
      <Noren position={[SENTO_X + 0.96, 2.05, 13.75]} rotationY={Math.PI} text="town.yu" />

      {/* 店先の物（自動販売機・ポスト・自転車・のれん・看板など） */}
      <StoreFronts low={low} />

      {/* 道の上の物 */}
      <JpProp url="town/kei-car" position={[8, 0, 5.2]} rotationY={Math.PI / 2} />
      <JpProp url="town/taxi" position={[-9, 0, 8.8]} rotationY={-Math.PI / 2} />
      {!low && (
        <Many
          url="street/manhole"
          at={[{ p: [14, 0, 7.6] }, { p: [-4, 0, 5.4] }, { p: [32, 0, 18] }]}
        />
      )}

      {/* 町の 場所（寄り道。桃色の ピンの 印。docs/design/12_日本の3D素材.md §7） */}
      <WhySpot
        why="basho-jinja"
        tone="basho"
        position={[SHRINE_X, 2.1, 14.3]}
        size={[4.2, 4.2, 0.8]}
        markerUp={0.5}
      />
      <WhySpot
        why="basho-koban"
        tone="basho"
        position={[38.6, 2.0, -4.35]}
        size={[0.6, 4.0, 6]}
        markerUp={0.25}
      />
      <WhySpot
        why="basho-sento"
        tone="basho"
        position={[SENTO_X + 0.96, 1.6, 13.9]}
        size={[3.2, 3.2, 0.6]}
        markerUp={0.6}
      />
      <WhySpot
        why="basho-shotengai"
        tone="basho"
        position={[ARCADE_X, 2.2, 13.3]}
        size={[5.4, 4.4, 0.6]}
        markerUp={0.6}
      />
      <WhySpot
        why="basho-koen"
        tone="basho"
        position={[PARK.x - 3.0, 1.4, PARK.z - 11.0]}
        size={[2.4, 2.8, 0.6]}
        markerUp={0.4}
      />
    </>
  );
}

/** 町内の 神社（鳥居・狛犬・石灯籠・手水鉢・小さい 社殿）。正面は 道（-z）を 向く。 */
function Shrine() {
  const x = SHRINE_X;
  return (
    <>
      <JpProp url="shrine/torii" position={[x, WALK_Y, 14.3]} rotationY={RPI} />
      <JpMany
        url="shrine/lantern"
        at={[
          { p: [x - 2.7, 0.03, 15.4], r: RPI, s: 0.9 },
          { p: [x + 2.7, 0.03, 15.4], r: RPI, s: 0.9 },
        ]}
      />
      <JpProp url="shrine/komainu" position={[x, 0.03, 17.2]} rotationY={RPI} scale={0.9} />
      <JpProp url="shrine/chozubachi" position={[x - 2.6, 0.03, 18.6]} rotationY={RW} scale={0.9} />
      <JpProp
        url="shrine/hall"
        position={[x, 0.03, 19.6 + 6.17 * 0.9]}
        rotationY={RPI}
        scale={0.9}
      />
    </>
  );
}

/** 交番の ひさしの 板の 字（「交番」。こい 紺の 板に 白い 字・白い ふりがな）。交番の 素材と 同じ 置き方の 中に 貼る。 */
function KobanSign() {
  const at = place(BUILDINGS.find((b) => b[0] === "town/koban")!);
  const label = t("town.koban");
  return (
    <group position={at.p} rotation={[0, at.r ?? 0, 0]} scale={at.s ?? 1}>
      <CanvasPanel
        width={3.3}
        height={0.56}
        ppm={260}
        position={[0.37, 3.4, 3.63]}
        fontText={label + "KOBAN"}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#23395d";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, label, w * 0.36, h * 0.86, {
            size: h * 0.56,
            color: "#ffffff",
            rubyColor: AR_RUBY,
            align: "center",
          });
          ctx.font = `800 ${h * 0.3}px ${FONT_FAMILY}`;
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "alphabetic";
          ctx.fillText("KOBAN", w * 0.72, h * 0.8);
        }}
      />
    </group>
  );
}

/**
 * 小さい 公園（交差する道の 東の 列の 北。ぶらんこ・すべり台・砂場・ベンチ・時計の 柱）。
 * 道（x=38.8）に 向く。木は GINKGO（季節で 入れかわる）に ある。low のときは ベンチを 置かない。
 */
function Park({ low }: { low: boolean }) {
  const { x, z } = PARK;
  const ground = useMemo(
    () =>
      merge([
        box(8.2, 0.06, 7.8, "#e6d7b8", { pos: [x, 0.0, z] }),
        // 低い さく（道の がわは 入口を あける）
        box(0.08, 0.5, 2.6, "#9cb79a", { pos: [x - 4.05, 0.25, z - 2.6] }),
        box(0.08, 0.5, 2.6, "#9cb79a", { pos: [x - 4.05, 0.25, z + 2.6] }),
        // 角の 入口（メトロの 入口の 通りまで。tomy さん 2026-12-16 で 角の 店を のけて 広げた）
        box(3.85, 0.06, 8.8, "#e6d7b8", { pos: [x - 2.1, 0.0, z - 8.3] }),
        box(0.08, 0.5, 6.4, "#9cb79a", { pos: [x - 4.05, 0.25, z - 7.2] }),
        box(2.2, 0.5, 0.08, "#9cb79a", { pos: [x - 1.3, 0.25, z - 12.7] }),
      ]),
    [x, z],
  );
  return (
    <>
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <JpProp
        url="town/park-play"
        position={[x + 1.0, 0.03, z + 0.4]}
        rotationY={RE}
        scale={0.85}
      />
      {!low && (
        <>
          <JpMany
            url="town/park-bench"
            at={[
              { p: [x - 2.6, 0.03, z + 3.3], r: RPI, s: 0.85 },
              { p: [x + 1.6, 0.03, z + 3.3], r: RPI, s: 0.85 },
            ]}
          />
        </>
      )}
      {/* 時計の 柱は 角の 入口に（横断歩道を わたった 所から 見える。画質「軽い」でも 置く） */}
      <JpProp url="town/park-clock" position={[x - 3.4, 0.03, z - 11.6]} scale={0.8} />
    </>
  );
}

/** バス停（向かいの 歩道。標識は 車道の がわ、ベンチは 店の 前）。人の 通る 線（z=12.25）を ふさがない。 */
function BusStop() {
  return (
    <>
      <JpProp url="town/bus-stop" position={[-12.3, WALK_Y, 11.15]} rotationY={RPI} />
      {/* ベンチは 画質「軽い」でも 置く（標識だけ だと、ピンが 何の 印か 分かりにくい。tomy さん 2026-12-16） */}
      <JpProp url="town/bus-bench" position={[-14.4, WALK_Y, 13.3]} rotationY={RPI} />
    </>
  );
}

/** 店先の物（のれん・日よけ・たて看板・自動販売機・ポスト・自転車など）。low のときは 小物の 飾りを 置かない。 */
function StoreFronts({ low }: { low: boolean }) {
  return (
    <>
      {/* 自動販売機（2台ならび）と その 横の 箱・ポスト（日本の なぜ？の 印が ある 物は いつも 置く） */}
      <JpMany
        url="town/vending-red"
        at={[
          { p: [6.65, WALK_Y, 0.05] },
          { p: [7.8, WALK_Y, 0.05] },
          { p: [9.6, WALK_Y, 13.2], r: Math.PI },
          { p: [10.75, WALK_Y, 13.2], r: Math.PI },
          { p: [47.4, WALK_Y, -0.1] },
        ]}
      />
      <Prop url="street/bin" position={[8.75, WALK_Y, 0.1]} />
      <JpMany
        url="town/post-round"
        at={[{ p: [-7.0, WALK_Y, 0.2] }, { p: [13.9, WALK_Y, 0.25] }]}
      />

      {/* のれんと たての 看板（字は かなの 看板。town-parts） */}
      <Noren position={[9.0, 2.05, -0.3]} text="town.soba" />
      <VSign position={[9.95, 5.0, 0.05]} text="town.soba" />
      <VSign position={[14.35, 3.9, 0.05]} text="town.cafe" bg="#2f5d3a" fg="#ffffff" />
      <VSign
        position={[27.42, 3.9, -1.2]}
        rotationY={Math.PI / 2}
        text="town.kusuri"
        bg="#1f5fa8"
        fg="#ffffff"
        frame="#e8e8e8"
      />
      <Noren position={[18, 2.05, 13.6]} rotationY={Math.PI} text="town.sushi" />
      <VSign
        position={[-15.8, 3.9, 13.25]}
        rotationY={Math.PI}
        text="town.pan"
        bg="#f6e7c8"
        fg="#8a4b14"
      />
      <Noren position={[44.8, 2.05, 3.5]} rotationY={Math.PI} text="town.soba" />
      <VSign
        position={[48.6, 3.9, 3.15]}
        rotationY={Math.PI}
        text="town.cafe"
        bg="#2f5d3a"
        fg="#ffffff"
      />
      {/* 朝なので シャッターが 閉まって いる 店 */}
      <Prop url="street/shutter" position={[12, WALK_Y, -0.25]} />
      {/* 角の カーブミラー */}
      <Prop url="street/mirror" position={[25.4, WALK_Y, 3.0]} rotationY={Math.PI * 0.85} />

      {!low && (
        <>
          {/* 家（アパート）の前 */}
          <Prop url="street/meter" position={[-4.5, 1.0, -0.38]} />
          {/* 家とならびの路地（-8〜-6） */}
          <Prop url="street/block-wall" position={[-7, 0, -4.2]} />
          <Prop url="street/drum" position={[-7.5, WALK_Y, -1.2]} />
          <Prop url="street/crate" position={[-6.6, WALK_Y, -0.9]} />
          <Prop url="street/crate" position={[-6.6, 0.43, -0.9]} rotationY={0.3} />
          {/* 広い店（x=18）: 日よけ・たて看板・プランター・自転車 */}
          <Prop url="street/sandwich-board" position={[17.4, WALK_Y, 0.55]} rotationY={0.2} />
          <Many
            url="street/planter"
            at={[{ p: [14.9, WALK_Y, 0.0] }, { p: [21.2, WALK_Y, 0.0] }]}
          />
          <Prop url="street/bike-rack" position={[19.0, WALK_Y, 0.25]} />
          <Prop url="street/bike-rack" position={[16.4, WALK_Y, 13.0]} rotationY={Math.PI} />
          <Prop url="street/bike-rack" position={[52, WALK_Y, 0.3]} />
          <JpMany
            url="town/bicycle"
            at={[
              ...[18.2, 18.75, 19.3, 19.85].map((x, i) => ({
                p: [x, WALK_Y, 0.35] as [number, number, number],
                r: i % 2 ? 0.08 : -0.06,
              })),
              ...[15.6, 16.15, 16.7, 17.25].map((x, i) => ({
                p: [x, WALK_Y, 12.95] as [number, number, number],
                r: Math.PI + (i % 2 ? 0.08 : -0.06),
              })),
              ...[51.2, 51.75, 52.3].map((x) => ({
                p: [x, WALK_Y, 0.4] as [number, number, number],
              })),
            ]}
          />
          <Prop url="street/moped" position={[22.4, WALK_Y, 0.35]} rotationY={0.15} />
          {/* 店のすき間の路地（x=22） */}
          <Prop url="street/bin" position={[22.4, WALK_Y, -1.0]} />
          <Prop url="street/drum" position={[22.4, WALK_Y, -2.0]} />
          {/* メトロの入口のある通り */}
          <Prop url="street/bin" position={[48.4, WALK_Y, -0.05]} />
        </>
      )}
    </>
  );
}
