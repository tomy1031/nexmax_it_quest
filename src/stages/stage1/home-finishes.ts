import {
  BufferAttribute,
  Color,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  RepeatWrapping,
  TextureLoader,
} from "three";
import { block, box, cyl, pastelize } from "@/factory/kit";

let quiltMatCache: MeshStandardMaterial | null = null;
/** 掛け布団用の やわらかい ニット織り 素材（img/fabric/knit.png を 頂点色に 掛ける）。 */
export function quiltMaterial(): MeshStandardMaterial {
  if (quiltMatCache) return quiltMatCache;
  const tex = new TextureLoader().load(`${import.meta.env.BASE_URL}img/fabric/knit.png`);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.colorSpace = NoColorSpace;
  tex.anisotropy = 4;
  quiltMatCache = pastelize(
    new MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.9,
      metalness: 0.0,
      map: tex,
    }),
  );
  return quiltMatCache;
}

/** 市松の織りを面の頂点色で付け、左右と足元だけを丸く垂らす。UV は knit 模様用に保持。 */
export function quilt(raised: boolean) {
  const cols = 22;
  const rows = raised ? 16 : 20;
  const cloth = new PlaneGeometry(1, 1, cols, rows).toNonIndexed();
  const vertices = cloth.getAttribute("position");
  const uvs = cloth.getAttribute("uv") as BufferAttribute;
  for (let i = 0; i < uvs.count; i++) {
    uvs.setXY(i, uvs.getX(i) * 2.2, uvs.getY(i) * 2.8);
  }
  const palette = ["#f9ecd0", "#c5d4a1", "#88a377", "#f5ddb1", "#698b72"].map((hex) =>
    new Color(hex).convertSRGBToLinear(),
  );
  const yarn = new BufferAttribute(new Float32Array(3 * vertices.count), 3);
  for (let i = 0; i < vertices.count; i++) {
    const face = Math.floor(i / 6);
    const row = Math.floor(face / cols);
    const col = face % cols;
    const u = vertices.getX(i) * 2;
    const v = 0.5 - vertices.getY(i);
    const edge = Math.max(0, (Math.abs(u) - 0.83) / 0.17);
    const foot = Math.max(0, (v - 0.84) / 0.16);
    const ridge = Math.cos(u * Math.PI * 5.5) * Math.sin(v * Math.PI * 4);
    const lift = raised ? 0.153 * (1 - u * u) * (1 - 0.24 * v) : 0;
    vertices.setXYZ(
      i,
      u * (0.754 - 0.035 * edge ** 2 - 0.015 * foot ** 2),
      0.653 +
        lift +
        0.006 * ridge +
        0.023 * Math.cos(9 * v) ** 8 -
        0.143 * edge ** 2 -
        0.135 * foot ** 2,
      (v - 1) * (raised ? 0.84 : 1.36) - 0.536 - 0.046 * foot ** 2 + 0.01 * ridge,
    );
    const weave = (Math.floor(row / 2) % 2) + (Math.floor(col / 2) % 2);
    const c = palette[row === 0 ? 3 : row === 1 ? 4 : weave]!;
    const value = 1 - edge * 0.22 - foot * 0.18;
    yarn.setXYZ(i, c.r * value, c.g * value, c.b * value);
  }
  cloth.setAttribute("color", yarn);
  cloth.deleteAttribute("normal");
  return cloth;
}

/** 机まわりの真鍮とオーク、洗面台まわりの釉薬タイル。同じ室内メッシュで描画。 */
export function homeFinishes(low: boolean) {
  const wood = "#b98358";
  const brass = "#c6914a";
  const oak = "#dbb184";
  const trim = "#ecd5ae";
  const p = [
    box(6.4, 0.065, 0.04, trim, { pos: [0, 2.44, -2.78] }),
    box(0.05, 0.065, 5, trim, { pos: [-3.18, 2.44, -0.3] }),
    box(0.05, 0.065, 5, trim, { pos: [3.18, 2.44, -0.3] }),
    box(1.8, 0.06, 0.18, oak, { pos: [-0.3, 0.939, -2.71] }),
    box(0.46, 0.035, 0.44, wood, { pos: [-1.45, 0.482, -2.56] }),
    ...[0.14, 0.352].flatMap((y) => [
      box(0.404, 0.19, 0.026, oak, { pos: [-1.45, y, -2.345] }),
      box(0.11, 0.017, 0.035, brass, { pos: [-1.45, y + 0.036, -2.32] }),
    ]),
    // 洗濯機の上の壁付け本棚。タオルの積層と収納箱の引き手。
    box(0.77, 0.06, 0.31, wood, { pos: [1.545, 1.48, -2.64] }),
    box(0.78, 0.04, 0.31, oak, { pos: [1.545, 2.04, -2.64] }),
    ...[1.18, 1.91].map((x) => box(0.045, 0.54, 0.294, oak, { pos: [x, 1.77, -2.65] })),
    box(0.29, 0.2, 0.245, "#d2a26b", { pos: [1.736, 1.61, -2.624] }),
    box(0.088, 0.032, 0.018, wood, { pos: [1.736, 1.637, -2.493] }),
    ...["#568e8b", "#f7e9ce", "#bd7958"].map((c, i) =>
      box(0.32, 0.065, 0.225, c, { pos: [1.402, 1.545 + i * 0.068, -2.64] }),
    ),
    // 土間の下駄箱に同じ木を使う。
    ...[2.335, 2.765].flatMap((x, i) => [
      box(0.415, 0.722, 0.028, oak, { pos: [x, 0.392, 0.85] }),
      box(0.027, 0.155, 0.03, brass, { pos: [x + (i ? -0.16 : 0.16), 0.54, 0.875] }),
    ]),
    // 目地は下地の色。細かなタイルも多くの箱にせず、横目地と縦目地を重ねる。
    box(1.245, 1.81, 0.023, "#a9d5d2", { pos: [2.575, 1.455, -2.785] }),
    box(0.023, 1.81, 1.774, "#aed7d4", { pos: [3.185, 1.455, -1.9] }),
    ...Array.from({ length: 8 }, (_, i) => [
      box(1.24, 0.012, 0.007, "#d6e3d7", { pos: [2.575, 0.61 + i * 0.25, -2.773] }),
      box(0.007, 0.012, 1.768, "#d6e3d7", { pos: [3.173, 0.61 + i * 0.25, -1.9] }),
    ]).flat(),
    ...Array.from({ length: 6 }, (_, i) =>
      box(0.009, 1.8, 0.006, "#d6e3d7", { pos: [1.96 + 0.245 * i, 1.455, -2.77] }),
    ),
    ...Array.from({ length: 7 }, (_, i) =>
      box(0.006, 1.8, 0.01, "#d6e3d7", { pos: [3.17, 1.455, -2.762 + 0.25 * i] }),
    ),
    box(1.26, 0.054, 0.05, trim, { pos: [2.57, 2.365, -2.762] }),
    box(0.053, 0.054, 1.796, trim, { pos: [3.16, 2.365, -1.895] }),
    box(1.078, 0.014, 0.585, "#71bdcb", { pos: [2.57, 0.551, -2.42] }),
    box(0.96, 0.005, 0.485, "#9edce0", { pos: [2.57, 0.561, -2.42] }),
    box(1.19, 0.43, 0.015, "#a8cdca", { pos: [2.57, 0.27, -2.055] }),
    box(0.132, 0.038, 0.185, "#75959e", { pos: [2.18, 0.825, -2.696] }),
    ...[2.077, 2.283].map((x) =>
      cyl(0.042, 0.072, brass, { pos: [x, 0.822, -2.742], rot: [Math.PI / 2, 0, 0] }),
    ),
    box(0.47, 0.032, 0.167, wood, { pos: [2.89, 1.16, -2.686] }),
    ...["#e6ad5f", "#fff4df", "#6fb0a8"].flatMap((c, i) => [
      block(0.088, 0.19 - 0.021 * i, 0.104, c, { pos: [2.756 + i * 0.131, 1.176, -2.68] }),
      block(0.047, 0.043, 0.051, "#675047", { pos: [2.756 + i * 0.131, 1.366 - 0.021 * i, -2.68] }),
    ]),
  ];
  if (!low) {
    // 左壁の絵を隠さない高さに文庫本、窓の上端にカーテンリング。
    p.push(box(0.203, 0.047, 1.13, oak, { pos: [-3.09, 2.016, -1.546] }));
    ["#e39a85", "#f2cb7c", "#7fa9b8", "#f6ecc8", "#d98f73", "#93b59c", "#8c9cc0"].forEach(
      (c, i) => {
        const h = [0.235, 0.195, 0.262][i % 3]!;
        const z = -1.968 + i * 0.091;
        p.push(
          block(0.157, h, 0.085, c, { pos: [-3.088, 2.04, z] }),
          box(0.013, 0.012, 0.068, trim, { pos: [-3.009, 2.089, z] }),
        );
      },
    );
    for (const x of [-1.05, 0.45]) {
      for (let i = -2; i <= 2; i++)
        p.push(cyl(0.026, 0.07, brass, { pos: [x + i * 0.063, 2.194, -2.697] }, 6));
    }
  }
  return p;
}

/** くつ（1足ずつ そろえる）[x, z, 色]。丸い つま先・うすい 底・ひも。 */
export function shoes(list: (readonly [number, number, string])[]) {
  return list.flatMap(([x, z, color]) => [
    block(0.115, 0.03, 0.265, "#f3eee4", { pos: [x, -0.05, z], round: 0.013 }),
    block(0.108, 0.06, 0.25, color, { pos: [x, -0.024, z], round: 0.027 }),
    block(0.1, 0.05, 0.15, color, { pos: [x, 0.018, z - 0.045], round: 0.022 }),
    block(0.066, 0.004, 0.08, "#8a7262", { pos: [x, 0.066, z - 0.07], round: 0 }),
    ...[0.0, 0.024].map((d) => box(0.07, 0.006, 0.01, "#fffdf6", { pos: [x, 0.068, z + d] })),
  ]);
}

/** 玄関の ドア（木目・2つの 板・のぞき穴・郵便受け・レバー）。 */
export function frontDoor() {
  const x = 3.14;
  const z = 1.4;
  return [
    box(0.05, 2.14, 1.08, "#fbf3e4", { pos: [3.185, 1.02, z], surf: null }),
    box(0.06, 2.03, 0.94, "#c99c70", { pos: [x + 0.02, 1.0, z], surf: "wood" }),
    ...[1.5, 0.52].map((y, i) =>
      box(0.02, i ? 0.72 : 0.76, 0.68, "#dbb184", { pos: [x - 0.015, y, z], round: 0.009 }),
    ),
    cyl(0.018, 0.02, "#e6c45c", { pos: [x - 0.03, 1.72, z], rot: [0, 0, Math.PI / 2] }, 12),
    box(0.02, 0.07, 0.3, "#d9dee2", { pos: [x - 0.026, 0.98, z + 0.1], round: 0.009 }),
    box(0.04, 0.16, 0.05, "#f0d58a", { pos: [x - 0.02, 1.0, z - 0.36], round: 0.015 }),
    box(0.03, 0.03, 0.15, "#f0d58a", { pos: [x - 0.05, 1.03, z - 0.3], round: 0.012 }),
  ];
}

/** たんすの とびら 2まい（木の わく・明るい 板・取っ手）。front は とびらの 面の x。 */
export function tansuDoors(front: number) {
  return [-1, 1].flatMap((s) => [
    box(0.024, 1.92, 0.47, "#e9c79c", { pos: [front, 1.04, s * 0.242], surf: "wood" }),
    box(0.016, 1.66, 0.33, "#f3dcb8", { pos: [front + 0.014, 1.06, s * 0.242], round: 0.007 }),
    box(0.03, 0.2, 0.022, "#c6914a", { pos: [front + 0.028, 1.05, s * 0.035], round: 0.01 }),
  ]);
}

/**
 * くらしの 小物（窓ぎわの 鉢・つくえの 本と ペン立て・台所の やかんと まな板・写真の かざり・スリッパ など）。
 * どれも 家具の 上か かべに 置く（歩く 所と 押せる 物は 変えない）。sonae の ときは たんすが 倒れるので、たんすの 分は 出さない。
 */
export function kurashiGoods(low: boolean, sonae: boolean) {
  const p: ReturnType<typeof box>[] = [];
  const pot = (x: number, y: number, z: number, s: number, c: string, leaf: string) => {
    p.push(
      cyl(0.05 * s, 0.08 * s, c, { pos: [x, y + 0.04 * s, z] }, 12),
      cyl(0.043 * s, 0.01, "#8a6a52", { pos: [x, y + 0.081 * s, z] }, 10),
    );
    for (let i = 0; i < (low ? 4 : 8); i += 1) {
      const a = i * 2.4;
      p.push(
        block(0.026 * s, (0.09 + (i % 3) * 0.02) * s, 0.012 * s, i % 2 ? leaf : "#a5cf86", {
          pos: [x + Math.cos(a) * 0.022 * s, y + 0.075 * s, z + Math.sin(a) * 0.022 * s],
          rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5],
          surf: null,
        }),
      );
    }
  };
  // 窓ぎわ
  pot(-0.86, 0.97, -2.68, 1, "#f6efe2", "#7fb56c");
  pot(0.24, 0.97, -2.68, 0.85, "#f0a58d", "#8cc07a");
  // つくえ: 立てた 本・ペン立て・敷き物
  [
    ["#f0a996", 0.2],
    ["#8cbfd0", 0.23],
    ["#f4d38a", 0.18],
    ["#a9c99a", 0.215],
  ].forEach(([c, h], i) =>
    p.push(
      block(0.032, h as number, 0.15, c as string, {
        pos: [0.3 + i * 0.036, 0.72, -2.64],
        surf: null,
      }),
    ),
  );
  p.push(
    cyl(0.032, 0.09, "#fff6e6", { pos: [0.18, 0.765, -2.62] }, 12),
    ...[
      ["#e8806a", -0.2],
      ["#5f9ec0", 0.05],
      ["#f2c35a", 0.24],
    ].map(([c, r], i) =>
      cyl(0.005, 0.13, c as string, {
        pos: [0.17 + i * 0.012, 0.82, -2.62],
        rot: [0, 0, r as number],
      }),
    ),
    block(0.62, 0.006, 0.34, "#a9c9b4", { pos: [-0.3, 0.722, -2.32], round: 0, surf: "fabric" }),
  );
  // ベッドの 足もとの ひざかけ・スリッパ
  for (const [x, c] of [
    [-1.42, "#f2b8a6"],
    [-1.29, "#f2b8a6"],
  ] as const)
    p.push(
      block(0.1, 0.022, 0.24, "#fbf0de", { pos: [x, 0, -0.78], round: 0.01 }),
      block(0.106, 0.05, 0.12, c, { pos: [x, 0.018, -0.84], round: 0.022, surf: "fabric" }),
    );
  // 台所: まな板・やかん・調味料・ふきん
  p.push(
    box(0.02, 0.24, 0.34, "#e2ba86", { pos: [0.69, 0.93, 1.4], rot: [0, 0, 0.12], surf: "wood" }),
    cyl(0.085, 0.11, "#f28f7d", { pos: [0.86, 0.85, 1.42] }, 16),
    cyl(0.05, 0.03, "#f6ab9b", { pos: [0.86, 0.918, 1.42] }, 14),
    cyl(0.014, 0.026, "#fff6e6", { pos: [0.86, 0.945, 1.42] }, 8),
    box(0.02, 0.02, 0.14, "#8a6a52", { pos: [0.86, 1.0, 1.42], round: 0.008 }),
    ...[-0.06, 0.06].map((d) =>
      box(0.012, 0.09, 0.012, "#8a6a52", { pos: [0.86, 0.955, 1.42 + d] }),
    ),
    ...["#f4d38a", "#a9c99a", "#f0a996"].map((c, i) =>
      cyl(0.026, 0.1, c, { pos: [0.7, 0.84, 1.13 + i * 0.065] }, 10),
    ),
    box(0.014, 0.26, 0.2, "#fffaf0", { pos: [1.128, 0.6, 1.36], surf: "fabric" }),
    box(0.016, 0.03, 0.2, "#e8806a", { pos: [1.129, 0.52, 1.36], surf: null }),
  );
  // おふろの タオルかけ・トイレの マット・玄関の マットと かぎ
  p.push(
    cyl(0.01, 0.5, "#cfd8dc", { pos: [2.5, 1.02, -0.985], rot: [0, 0, Math.PI / 2] }),
    box(0.3, 0.4, 0.02, "#f7c9b8", { pos: [2.5, 0.84, -0.99], round: 0.009, surf: "fabric" }),
    block(0.5, 0.012, 0.4, "#c9dfc4", { pos: [2.42, 0.002, -0.2], round: 0, surf: "fabric" }),
    block(0.42, 0.014, 0.56, "#d99f7e", { pos: [1.62, 0.002, 1.35], round: 0, surf: "fabric" }),
    block(0.34, 0.016, 0.48, "#f0cba8", { pos: [1.62, 0.002, 1.35], round: 0, surf: "fabric" }),
  );
  // 奥の かべ: 写真の かざり（ひもに 小さい 写真）
  if (!low) {
    const cs = ["#a9d3e6", "#f7c4b4", "#c5dfa8", "#f8dd9c", "#d3c4ea"];
    for (let i = 0; i < 5; i += 1) {
      const z = -1.02 + i * 0.2;
      const y = 1.98 - Math.sin(((i + 0.5) / 5) * Math.PI) * 0.05;
      p.push(
        box(0.008, 0.008, 0.215, "#c9a57c", { pos: [-3.185, y + 0.09, z] }),
        box(0.01, 0.15, 0.125, "#fffdf6", {
          pos: [-3.18, y, z],
          rot: [(i % 2 ? 1 : -1) * 0.05, 0, 0],
        }),
        box(0.012, 0.095, 0.1, cs[i]!, { pos: [-3.179, y + 0.016, z], surf: null }),
      );
    }
  }
  if (!sonae) {
    // たんすの とびら（木目・取っ手）と、上の かご・たたんだ 毛布
    p.push(
      ...tansuDoors(-2.588),
      box(0.66, 0.05, 1.06, "#e2ba86", { pos: [-2.9, 2.115, 0], surf: "wood" }),
      block(0.4, 0.2, 0.36, "#d8ab74", { pos: [-2.92, 2.14, 0.27], round: 0.05, surf: "moquette" }),
      block(0.36, 0.05, 0.32, "#fff6e6", { pos: [-2.92, 2.33, 0.27], round: 0.022 }),
      ...["#a9c9b4", "#fbf0de", "#f2b8a6"].map((c, i) =>
        block(0.44, 0.07, 0.36, c, {
          pos: [-2.9, 2.14 + i * 0.066, -0.24],
          round: 0.028,
          surf: "fabric",
        }),
      ),
    );
  }
  return p;
}
