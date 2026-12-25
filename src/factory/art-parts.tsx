import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { artGeometry, artMaterial, type ArtItem, type ArtLook } from "@/factory/art";
import { merge } from "@/factory/kit";

/**
 * 工場の 形に、絵を まぜて 組み立てる 道具（docs/design/28_画面の見た目の底上げ.md §8）。
 * たなの 商品・ポスター・書類の 背表紙の ように、形と いっしょに 動かしたい 絵を artPart・artBand で 作り、
 * ほかの 部品と 同じ 列に 入れて mergeArt で まとめる。絵は 名前ごとに 1つに なり、PartsArt が 1回ずつ 描く。
 * 絵を 作る 道具と 割り付けは tools/textures/art_s4-mise.py。
 */

/** 絵の 名前と ます目（横の 数・たての 数）。 */
export const SHEETS = {
  "mise-goods": [8, 4],
  "mise-drinks": [8, 2],
  "mise-medicine": [6, 4],
  "mise-posters": [2, 4],
  "mise-civic": [4, 2],
  "mise-rooms": [3, 1],
  "mise-zakka": [8, 4],
  "health-posters": [3, 1],
  "izakaya-posters": [4, 2],
  "izakaya-night": [1, 1],
  "hanko-shelf": [1, 1],
  "shop-window": [1, 2],
  "flower-bunch": [4, 1],
  "notice-board": [1, 1],
  "atm-screen": [1, 1],
  "stamp-sheet": [1, 1],
  "binder-spines": [1, 2],
  cardboard: [2, 2],
  seigaiha: [1, 1],
} as const satisfies Record<string, readonly [number, number]>;
export type Sheet = keyof typeof SHEETS;

/** 1ますの 形（横 ÷ たて）。 */
const ASPECT: Partial<Record<Sheet, number>> = {
  "mise-goods": 128 / 172,
  "mise-drinks": 1,
  "mise-medicine": 1,
  "mise-posters": 2,
  "shop-window": 2,
  "flower-bunch": 1,
  "mise-civic": 0.75,
  "mise-rooms": 340 / 256,
  "mise-zakka": 1,
  "health-posters": 340 / 450,
  "izakaya-posters": 0.75,
};

/** ゆがまない ように、ますの まん中を 使う 所。 */
function fit(name: Sheet, w: number, h: number): ArtItem["crop"] {
  const k = w / h / (ASPECT[name] ?? w / h);
  const m = (1 - Math.min(1, k)) / 2;
  const n = (1 - Math.min(1, 1 / k)) / 2;
  return [m, n, 1 - m, 1 - n];
}

function tag(g: THREE.BufferGeometry, name: Sheet): THREE.BufferGeometry {
  g.userData.art = name;
  return g;
}

/** 絵の 板 1まい（crop を 書かなければ、ゆがまない ように まん中を 使う）。 */
export function artPart(name: Sheet, item: ArtItem): THREE.BufferGeometry {
  const crop = item.crop ?? fit(name, ...item.size);
  return tag(artGeometry([{ ...item, crop }], [...SHEETS[name]]), name);
}

/** つつの 前に まく ラベル（+z が まん中）。pos の y は 下の 面。top を 渡すと、上と 下の 太さが ちがう。 */
export function artBand(
  name: Sheet,
  cell: number,
  r: number,
  h: number,
  pos: [number, number, number],
  top = r,
  seg = 3,
): THREE.BufferGeometry {
  const arc = Math.PI * 0.9;
  const g = new THREE.CylinderGeometry(top, r, h, seg, 1, true, -arc / 2, arc).toNonIndexed();
  const [gc, gr] = SHEETS[name];
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i += 1)
    uv.setXY(
      i,
      ((cell % gc) + 0.004 + uv.getX(i) * 0.992) / gc,
      1 - (Math.floor(cell / gc) + 0.004 + (1 - uv.getY(i)) * 0.992) / gr,
    );
  g.translate(pos[0], pos[1] + h / 2, pos[2]);
  return tag(g, name);
}

/** 書類の ファイルが ならぶ 絵（横 w・高さ h。下の まん中が 原点。+z を 向く）。k で ならびと 場所が 変わる。 */
export function binders(w: number, h: number, k: number): THREE.BufferGeometry {
  const f = Math.min(1, w / h / 5.33);
  const o = ((k * 0.377) % 1) * (1 - f);
  return artPart("binder-spines", {
    at: [0, h / 2, 0],
    size: [w, h],
    cell: k % 2,
    crop: [o, 0, o + f, 1],
  });
}

/** 工場の 形と 絵の 板を まとめる。絵は できた 形の userData.arts に 入る（PartsArt が 描く）。 */
export function mergeArt(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const arts = new Map<Sheet, THREE.BufferGeometry[]>();
  const body = merge(
    parts.filter((g) => {
      const name = g.userData.art as Sheet | undefined;
      if (name) arts.set(name, [...(arts.get(name) ?? []), g]);
      return !name;
    }),
  );
  const made = [...arts].map(([name, list]) => {
    // PlaneGeometry は 番号つき、つつは 番号なし。まとめられる ように そろえる
    const g = mergeGeometries(
      list.map((p) => (p.index ? p.toNonIndexed() : p)),
      false,
    );
    if (!g) throw new Error("mergeArt failed");
    return { name, geo: g };
  });
  body.userData.arts = made;
  body.addEventListener("dispose", () => made.forEach((m) => m.geo.dispose()));
  return body;
}

/** mergeArt で まとめた 形の、絵の 所を 描く（FLAT の mesh の となりに 置く）。 */
export function PartsArt({ geo, ...look }: { geo: THREE.BufferGeometry } & ArtLook) {
  const arts = (geo.userData.arts ?? []) as { name: Sheet; geo: THREE.BufferGeometry }[];
  return arts.map((a) => (
    <mesh
      key={a.name}
      geometry={a.geo}
      material={artMaterial(
        a.name,
        a.name === "flower-bunch"
          ? { ...look, cutout: true, double: true }
          : a.name === "izakaya-night"
            ? {} // 夜景は 店の 暗さに 合わせない（窓が 光って 見える ように）
            : look,
      )}
      raycast={() => null}
    />
  ));
}

/** やわらかい 丸い 光・かげ（まん中が こく、はしは すける）。1つに まとめて 1回で 描く。 */
export function SoftDiscs({
  at,
  color,
  opacity,
}: {
  /** p = まん中・r = 半径・dir = 面の 向き（up は 上向き。x+ x- z+ z- は かべ）・sy = たての つぶし。 */
  at: readonly {
    p: readonly [number, number, number];
    r: number;
    dir?: "up" | "x+" | "x-" | "z+" | "z-";
    sy?: number;
  }[];
  color: string;
  opacity: number;
}) {
  const geo = useMemo(() => {
    const c = new THREE.Color(color);
    const g = mergeGeometries(
      at.map(({ p, r, dir = "up", sy = 1 }) => {
        const d = new THREE.CircleGeometry(r, 20).scale(1, sy, 1);
        const a: number[] = [];
        const n = d.getAttribute("position").count;
        for (let i = 0; i < n; i += 1) a.push(c.r, c.g, c.b, i === 0 ? opacity : 0);
        d.setAttribute("color", new THREE.Float32BufferAttribute(a, 4));
        if (dir === "up") d.rotateX(-Math.PI / 2);
        else d.rotateY({ "x+": Math.PI / 2, "x-": -Math.PI / 2, "z+": 0, "z-": Math.PI }[dir]);
        return d.translate(...p);
      }),
      false,
    );
    if (!g) throw new Error("SoftDiscs failed");
    return g;
  }, [at, color, opacity]);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <mesh geometry={geo} material={mat} raycast={() => null} renderOrder={1} />;
}
