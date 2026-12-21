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
      (v - 1) * (raised ? 1.095 : 1.36) - 0.536 - 0.046 * foot ** 2 + 0.01 * ridge,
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
  const wood = "#865339";
  const brass = "#c6914a";
  const oak = "#b98150";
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
    box(1.245, 1.81, 0.023, "#86bdbc", { pos: [2.575, 1.455, -2.785] }),
    box(0.023, 1.81, 1.774, "#8cbfbf", { pos: [3.185, 1.455, -1.9] }),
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
    ...["#e6ad5f", "#fff4df", "#3c847f"].flatMap((c, i) => [
      block(0.088, 0.19 - 0.021 * i, 0.104, c, { pos: [2.756 + i * 0.131, 1.176, -2.68] }),
      block(0.047, 0.043, 0.051, "#675047", { pos: [2.756 + i * 0.131, 1.366 - 0.021 * i, -2.68] }),
    ]),
  ];
  if (!low) {
    // 左壁の絵を隠さない高さに文庫本、窓の上端にカーテンリング。
    p.push(box(0.203, 0.047, 1.13, oak, { pos: [-3.09, 2.016, -1.546] }));
    ["#955840", "#dbb369", "#3e6976", "#eee2b2", "#ad6346", "#658676", "#45606f"].forEach(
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
