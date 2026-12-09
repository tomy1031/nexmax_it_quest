import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, cyl, FLAT, merge, paint, ring, shade } from "@/factory/kit";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { isDevTools } from "@/lib/env";
import type { Season } from "@/lib/season";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { Interactable } from "@/three/Interactable";
import {
  layoutStreet,
  SEASON_TREE,
  TOWN_STREETS,
  type BuildingKind,
  type Street,
  type TownRow,
  type TownSpot,
} from "@/three/town-layout";

/**
 * ステージ選択の うしろの 3D の 小さい 町（07 の E2・G7「どうぶつの森のような 楽しそうな 世界観」）。
 * 手前の 通り = 仕事（ステージ 1〜3・終電）／段の 上の 通り = 生活（店）。docs/design/00_全体設計.md §2.1。
 *
 * - 建物は Interactable（クリック = VR の 光線）。押すと「click:town-<id>」が 出て、その ステージの カードが 開く。
 * - 建物の 上の 看板は text-canvas で 描く（ふりがな つき。こい 色の 地に 白い 字・白い ふりがな）。選んだ 建物は あたたかい 黄色の ふちと 輪。
 * - まだ 開いて いない 建物は 色が うすく、かぎが かかる。クリアした 建物は 窓に 明かりと 旗、店の 前に ネクマックス。
 * - 上級の ある 店は 看板の 左に 火（上級を クリアすると 緑の ✓）。店の 看板の 下の 段に「ことば 3 / 5」（D5）。
 * - 全部 クリアで 夜（空・窓・街灯）。木の 色は 季節。
 * 動く 物は 1つの useFrame で まとめて 動かし、画質 low では 旗と 火を 止める（重く しない）。
 */

/** 建物の 大きさ（m。scale 1 の とき）。 */
const DIM: Record<BuildingKind, { w: number; d: number; h: number }> = {
  shop: { w: 1.5, d: 1.1, h: 1.0 },
  flat: { w: 1.6, d: 1.15, h: 1.15 },
  tall: { w: 1.45, d: 1.1, h: 1.75 },
};
const BASE_Y = 0.1;
const SIGN_W = 1.5;

const WINDOW_OFF = "#bfe3f5";
const litMat = new THREE.MeshBasicMaterial({ color: "#ffe27a", toneMapped: false });
const flameOuter = new THREE.MeshBasicMaterial({ color: "#ff7a1a", toneMapped: false });
const flameInner = new THREE.MeshBasicMaterial({ color: "#ffe066", toneMapped: false });
const newStarMat = new THREE.MeshBasicMaterial({ color: "#ff6f9a", toneMapped: false });
/** 選んだ 建物の 目印の 色（あたたかい 黄色。シアン・ミントの ネオンは 使わない。docs/design/10_見た目の決まり.md §6）。 */
const SELECT_COLOR = "#ffd465";
const selectMat = new THREE.MeshBasicMaterial({
  color: SELECT_COLOR,
  transparent: true,
  opacity: 0.9,
});
const flameGeo = new THREE.ConeGeometry(0.11, 0.3, 6);
const flameInnerGeo = new THREE.ConeGeometry(0.06, 0.18, 6);
const starGeo = new THREE.OctahedronGeometry(0.09, 0);
const ringGeo = new THREE.RingGeometry(0.5, 0.62, 28);

/** まだ 開いて いない 建物の 色（クリームに 寄せて うすく。灰色には しない）。 */
function pale(color: string, locked: boolean): string {
  if (!locked) return color;
  return `#${new THREE.Color(color).lerp(new THREE.Color("#fff3df"), 0.58).getHexString()}`;
}
/** まだ 開いて いない 建物の 看板の 地（HTML の 札の ロックと 同じ 灰茶。白い 字が 読める）。 */
const LOCK_SIGN = "#65554f";

/** 屋根（四角い すい の 形。どうぶつの森の 家のように 丸く 見える）。 */
function hipRoof(w: number, d: number, h: number, y: number, color: string) {
  const g = paint(new THREE.ConeGeometry(1, h, 4), color);
  g.rotateY(Math.PI / 4);
  g.scale((w / 2 + 0.16) * Math.SQRT2, 1, (d / 2 + 0.16) * Math.SQRT2);
  g.translate(0, y + h / 2, 0);
  return g;
}

/** 建物の 体（かべ・屋根・ドア・窓わく・日よけ）。1つの 形に まとめる（描く 回数を へらす）。 */
function bodyGeo(kind: BuildingKind, wall: string, roof: string) {
  const { w, d, h } = DIM[kind];
  const top = BASE_Y + h;
  const fz = d / 2;
  const parts: THREE.BufferGeometry[] = [
    box(w + 0.14, BASE_Y, d + 0.14, "#efdcbf", { pos: [0, BASE_Y / 2, 0] }),
    box(w, h, d, wall, { pos: [0, BASE_Y + h / 2, 0] }),
    box(0.4, 0.6, 0.05, "#ffffff", { pos: [0, BASE_Y + 0.3, fz + 0.01] }),
    box(0.32, 0.55, 0.06, "#a76c45", { pos: [0, BASE_Y + 0.275, fz + 0.02] }),
    box(0.04, 0.04, 0.04, "#f2c84b", { pos: [0.1, BASE_Y + 0.28, fz + 0.06] }),
  ];
  for (const [x, y] of windowSpots(kind))
    parts.push(box(0.4, 0.36, 0.03, "#ffffff", { pos: [x, y, fz + 0.005] }));
  if (kind === "shop") {
    parts.push(hipRoof(w, d, 0.62, top, roof));
    parts.push(box(0.16, 0.3, 0.16, shade(roof, 0.75), { pos: [w * 0.28, top + 0.4, -0.15] }));
  } else {
    parts.push(box(w + 0.16, 0.14, d + 0.16, roof, { pos: [0, top + 0.07, 0] }));
    parts.push(box(w + 0.18, 0.08, 0.05, shade(roof, 0.8), { pos: [0, top + 0.02, fz + 0.09] }));
  }
  if (kind !== "tall") {
    // しま もようの 日よけ（ドアの 上）
    const n = 5;
    const aw = 0.9;
    for (let i = 0; i < n; i += 1)
      parts.push(
        box(aw / n, 0.05, 0.34, i % 2 === 0 ? roof : "#fffaf0", {
          pos: [-aw / 2 + (aw / n) * (i + 0.5), BASE_Y + 0.72, fz + 0.17],
          rot: [0.38, 0, 0],
        }),
      );
  } else {
    parts.push(box(0.6, 0.05, 0.3, shade(roof, 0.9), { pos: [0, BASE_Y + 0.66, fz + 0.15] }));
  }
  return merge(parts);
}

/** 窓の 位置（建物の 中心から。前の 面）。 */
function windowSpots(kind: BuildingKind): [number, number][] {
  const { w, h } = DIM[kind];
  if (kind === "tall") {
    const rows = [BASE_Y + 1.0, BASE_Y + 1.45];
    const out: [number, number][] = [
      [-w / 2 + 0.3, BASE_Y + 0.45],
      [w / 2 - 0.3, BASE_Y + 0.45],
    ];
    for (const y of rows)
      for (const x of [-0.45, 0, 0.45]) if (y < BASE_Y + h - 0.1) out.push([x, y]);
    return out;
  }
  return [
    [-w / 2 + 0.33, BASE_Y + 0.5],
    [w / 2 - 0.33, BASE_Y + 0.5],
  ];
}

function windowsGeo(kind: BuildingKind) {
  const fz = DIM[kind].d / 2;
  return merge(
    windowSpots(kind).map(([x, y]) =>
      box(0.32, 0.28, 0.03, WINDOW_OFF, { pos: [x, y, fz + 0.02] }),
    ),
  );
}

/** かぎ（まだ 開いて いない 建物）。 */
const lockGeo = merge([
  box(0.26, 0.22, 0.08, "#e8b53a", { pos: [0, 0, 0] }),
  box(0.05, 0.08, 0.02, "#7a5a2a", { pos: [0, -0.01, 0.045] }),
  ring(0.08, 0.022, "#9aa3ad", { pos: [0, 0.12, 0] }),
]);

/** 旗の ぼう（クリアした 建物）。 */
const poleGeo = merge([
  cyl(0.022, 0.62, "#8a6a52", { pos: [0, 0.31, 0] }),
  box(0.05, 0.05, 0.05, "#f2c84b", { pos: [0, 0.64, 0] }),
]);
const flagGeo = merge([
  box(0.32, 0.2, 0.02, "#2fbf71", { pos: [0.16, 0, 0] }),
  box(0.08, 0.08, 0.025, "#ffffff", { pos: [0.14, 0, 0] }),
]);

/** 屋上の 看板の 足。 */
const signLegsGeo = merge([
  box(0.06, 0.2, 0.06, "#a98a6c", { pos: [-SIGN_W * 0.35, 0, 0] }),
  box(0.06, 0.2, 0.06, "#a98a6c", { pos: [SIGN_W * 0.35, 0, 0] }),
]);

/** 提灯（居酒屋）。 */
const lanternGeo = merge([
  cyl(0.09, 0.2, "#e2463a", {}, 10),
  box(0.12, 0.03, 0.12, "#3a2a22", { pos: [0, 0.11, 0] }),
  box(0.12, 0.03, 0.12, "#3a2a22", { pos: [0, -0.11, 0] }),
]);

const nexTex = new Map<string, THREE.Texture>();
function nexmaxTexture(pose: string): THREE.Texture {
  let tex = nexTex.get(pose);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}img/nexmax/${pose}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    nexTex.set(pose, tex);
  }
  return tex;
}
/** クリアした 店の 前に 立つ ネクマックス（academy と 同じ 絵を 板に はる。新しい 絵は 作らない）。 */
const NEXMAX_POSES = ["hello.webp", "cheer.webp", "guide.webp"] as const;

/** 看板（こい 色の 地に 白い 字。店は 下の 段に「ことば 3 / 5」）。 */
function drawSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string,
  bg: string,
  words: { found: number; total: number } | undefined,
  selected: boolean,
) {
  const pad = 8;
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, h * 0.18);
  ctx.fillStyle = bg;
  ctx.fill();
  // 選んで いる 建物は あたたかい 黄色の ふち（カードが 開いて いる 建物）
  ctx.lineWidth = selected ? 14 : 6;
  ctx.strokeStyle = selected ? SELECT_COLOR : "#fffaf0";
  ctx.stroke();
  const top = words ? h * 0.6 : h;
  const size = Math.min(top * 0.4, ((w - 40) / Math.max(4, [...label].length)) * 1.05);
  drawRuby(ctx, label, w / 2, top * 0.5 + size * 0.62, {
    size,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
  });
  if (words) {
    // 下の 段: ことば 見つけた 数（全部 見つけると 金色の 星）
    const done = words.total > 0 && words.found >= words.total;
    const text = t("town.words", { n: words.found, total: words.total });
    const s = h * 0.2;
    const y = top + (h - top) * 0.45;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    roundRect(ctx, w * 0.12, top - 2, w * 0.76, h - top - pad - 6, 12);
    ctx.fill();
    drawRuby(ctx, done ? `★ ${text}` : text, w / 2, y + s * 0.38, {
      size: s,
      color: done ? "#ffe27a" : "#ffffff",
      align: "center",
      ruby: false,
    });
  }
}

/** 上級を クリアした 印（緑の 丸に 白い ✓。字体に よらない ように 線で 描く）。 */
function drawCheck(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
  ctx.fillStyle = "#1f9b6c";
  ctx.fill();
  ctx.lineWidth = w * 0.06;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.27, h * 0.52);
  ctx.lineTo(w * 0.44, h * 0.69);
  ctx.lineTo(w * 0.74, h * 0.34);
  ctx.lineWidth = w * 0.12;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

type Placed<Id extends string | number> = {
  spot: TownSpot<Id>;
  pos: [number, number, number];
  scale: number;
  /** 看板の 大きさ（うしろの 通りは 遠いので 大きく）。 */
  signScale: number;
  pose: string | null;
};

/** 動く 部品（旗・火・NEW の 星・選んだ 輪）を 1つの useFrame で 動かす。 */
type Anim = {
  flags: THREE.Object3D[];
  flames: THREE.Object3D[];
  stars: THREE.Object3D[];
  rings: THREE.Object3D[];
};

function Building<Id extends string | number>({
  placed,
  selected,
  night,
  anim,
}: {
  placed: Placed<Id>;
  selected: boolean;
  night: boolean;
  anim: Anim;
}) {
  const { spot, pos, scale, pose } = placed;
  const kind = spot.kind;
  const { w, d, h } = DIM[kind];
  const top = BASE_Y + h + (kind === "shop" ? 0.62 : 0.14);
  const wall = pale(spot.wall, spot.locked);
  const roof = pale(spot.roof, spot.locked);
  const body = useMemo(() => bodyGeo(kind, wall, roof), [kind, wall, roof]);
  const windows = useMemo(() => windowsGeo(kind), [kind]);
  const lit = spot.cleared || night;
  const signH = spot.words ? 0.62 : 0.44;
  // 看板は 屋根の 前（店）か、屋上（平らな 屋根）。大きく する ときは 下の はしを そろえる
  const signY =
    (kind === "shop" ? BASE_Y + h + 0.3 - signH / 2 : top + 0.06) + (signH / 2) * placed.signScale;
  const signZ = d / 2 + (kind === "shop" ? 0.24 : 0.02);
  const signBg = spot.locked ? LOCK_SIGN : shade(spot.roof, 0.6);
  const ss = placed.signScale;
  const markerY = signY + (signH / 2) * ss + 0.24;
  const reg = (list: THREE.Object3D[]) => (o: THREE.Object3D | null) => {
    if (o && !list.includes(o)) list.push(o);
  };

  return (
    <group position={pos} scale={scale}>
      <Interactable id={`town-${String(spot.id)}`} marker={[0, markerY, signZ]}>
        <mesh geometry={body} material={FLAT} />
        <mesh geometry={windows} material={lit ? litMat : FLAT} />
        {/* 看板と その まわりの 印（うしろの 通りは 遠いので 大きく する） */}
        <group position={[0, signY, signZ]} scale={ss}>
          <CanvasPanel
            width={SIGN_W}
            height={signH}
            ppm={220}
            emissive
            fontText={spot.label}
            deps={[spot.label, signBg, spot.words?.found, spot.words?.total, selected]}
            draw={(ctx, cw, ch) => drawSign(ctx, cw, ch, spot.label, signBg, spot.words, selected)}
          />
          {spot.locked && (
            <mesh geometry={lockGeo} material={FLAT} position={[0, -signH / 2 - 0.16, 0.08]} />
          )}
          {spot.adv && (
            <group position={[-SIGN_W / 2 - 0.05, signH / 2 - 0.05, 0.06]}>
              <group ref={reg(anim.flames)}>
                <mesh geometry={flameGeo} material={flameOuter} position={[0, 0.15, 0]} />
                <mesh geometry={flameInnerGeo} material={flameInner} position={[0, 0.1, 0.05]} />
              </group>
              {spot.adv.cleared && (
                <CanvasPanel
                  width={0.24}
                  height={0.24}
                  ppm={300}
                  transparent
                  position={[0.12, -0.04, 0.08]}
                  draw={drawCheck}
                />
              )}
            </group>
          )}
          {spot.isNew && (
            <mesh
              ref={reg(anim.stars)}
              geometry={starGeo}
              material={newStarMat}
              position={[SIGN_W / 2 - 0.05, signH / 2 + 0.05, 0.05]}
            />
          )}
        </group>
        {kind !== "shop" && (
          // 屋上の 看板の 足
          <mesh geometry={signLegsGeo} material={FLAT} position={[0, top + 0.05, signZ - 0.05]} />
        )}
        {spot.cleared && (
          <group position={[w / 2 - 0.22, top - (kind === "shop" ? 0.45 : 0), -0.1]}>
            <mesh geometry={poleGeo} material={FLAT} />
            <group ref={reg(anim.flags)} position={[0, 0.5, 0]}>
              <mesh geometry={flagGeo} material={FLAT} />
            </group>
          </group>
        )}
        {spot.lanterns &&
          [-1, 1].map((sx) => (
            <mesh
              key={sx}
              geometry={lanternGeo}
              material={night || spot.cleared ? flameOuter : FLAT}
              position={[sx * 0.42, BASE_Y + 0.62, d / 2 + 0.36]}
            />
          ))}
        {pose && (
          <sprite position={[-w * 0.36, 0.36, d / 2 + 0.5]} scale={[0.62, 0.62, 1]}>
            <spriteMaterial
              map={nexmaxTexture(pose)}
              transparent
              alphaTest={0.1}
              toneMapped={false}
            />
          </sprite>
        )}
      </Interactable>
      {selected && (
        <mesh
          ref={reg(anim.rings)}
          geometry={ringGeo}
          material={selectMat}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.13, d / 2 + 0.55]}
          raycast={() => null}
        />
      )}
    </group>
  );
}

/** 季節の 木（通りの はしと、1けん おきの すきま）。全部を 1つの 形に まとめる。 */
function treesGeo(spots: [number, number, number, number][], season: Season) {
  const tree = SEASON_TREE[season];
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, y, z, s] of spots) {
    parts.push(cyl(0.07 * s, 0.6 * s, "#8a6a52", { pos: [x, y + 0.3 * s, z] }, 6));
    if (tree.crown) {
      const c = paint(new THREE.IcosahedronGeometry(0.42 * s, 0), tree.crown);
      c.translate(x, y + 0.82 * s, z);
      const c2 = paint(new THREE.IcosahedronGeometry(0.26 * s, 0), shade(tree.crown, 1.08));
      c2.translate(x + 0.22 * s, y + 0.7 * s, z + 0.12 * s);
      parts.push(c, c2);
    } else {
      parts.push(
        box(0.5 * s, 0.04 * s, 0.04 * s, "#8a6a52", { pos: [x, y + 0.6 * s, z], rot: [0, 0, 0.6] }),
        box(0.5 * s, 0.04 * s, 0.04 * s, "#8a6a52", {
          pos: [x, y + 0.66 * s, z],
          rot: [0, 0, -0.6],
        }),
      );
      if (tree.snow) {
        const sn = paint(new THREE.IcosahedronGeometry(0.16 * s, 0), "#ffffff");
        sn.scale(1.4, 0.5, 1);
        sn.translate(x, y + 0.82 * s, z);
        parts.push(sn);
      }
    }
  }
  return merge(parts);
}

/** 道の 色（あたたかい ベージュ。docs/design/10_見た目の決まり.md §6）。 */
const ROAD_COLOR = "#e9c9a9";

/** 町の 地面（手前の 道・段の 上の 生活の 通り・段の 階段）。段の 土は 明るい 砂色（くすんだ 茶色の 大きい 面を 作らない）。 */
function groundGeo() {
  const [front, back] = TOWN_STREETS as [Street, Street];
  const cliffFront = back.z + 1.75;
  const depth = 5.5;
  return merge([
    // 手前の 通りの 道
    box(front.x1 - front.x0 + 3, 0.04, 1.0, ROAD_COLOR, {
      pos: [(front.x0 + front.x1) / 2, 0.02, front.z + 1.15],
    }),
    // 段（がけ）: 上は 草、前は 土
    box(26, back.y, depth, "#f0d4ae", { pos: [-3, back.y / 2 - 0.02, cliffFront - depth / 2] }),
    box(26, 0.08, depth, "#c6e8a8", { pos: [-3, back.y, cliffFront - depth / 2] }),
    box(26, 0.1, 0.12, "#a9d98c", { pos: [-3, back.y + 0.02, cliffFront + 0.02] }),
    // 段の 上の 道
    box(back.x1 - back.x0 + 3, 0.04, 1.0, ROAD_COLOR, {
      pos: [(back.x0 + back.x1) / 2, back.y + 0.05, back.z + 1.15],
    }),
    // 段の 階段（手前の 通りの 左はし）
    ...Array.from({ length: 4 }, (_, i) =>
      box(0.9, (back.y / 4) * (i + 1), 0.3, "#f7e9d0", {
        pos: [front.x0 - 0.6, ((back.y / 4) * (i + 1)) / 2, cliffFront + 1.05 - i * 0.3],
      }),
    ),
  ]);
}

/** 街灯（夜に 光る）。 */
const lampPostGeo = merge([
  cyl(0.04, 1.1, "#8a6a52", { pos: [0, 0.55, 0] }, 6),
  box(0.2, 0.04, 0.2, "#8a6a52", { pos: [0, 1.12, 0] }),
]);
const lampHeadGeo = new THREE.SphereGeometry(0.11, 10, 8);
const lampDayMat = new THREE.MeshStandardMaterial({ color: "#fff6dc", roughness: 0.4 });

export function HubTown<Id extends string | number>({
  rows,
  selected,
  onSelect,
  night,
  season,
  low,
}: {
  rows: readonly TownRow<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
  night: boolean;
  season: Season;
  low: boolean;
}) {
  // 建物を 通りに 並べる（列 0 = 手前・列 1 = 段の 上。3つ目より あとの 列も 段の 上の うしろに 置く）
  const placed = useMemo(() => {
    let poseIdx = 0;
    const out: Placed<Id>[] = [];
    rows.forEach((row, r) => {
      const st = TOWN_STREETS[Math.min(r, TOWN_STREETS.length - 1)]!;
      const z = st.z - Math.max(0, r - (TOWN_STREETS.length - 1)) * 2.4;
      layoutStreet(row.spots.length, st).forEach(({ x, scale }, i) => {
        const spot = row.spots[i]!;
        out.push({
          spot,
          pos: [x, st.y, z],
          scale,
          signScale: r === 0 ? 1 : 1.2,
          pose: spot.cleared ? NEXMAX_POSES[poseIdx++ % NEXMAX_POSES.length]! : null,
        });
      });
    });
    return out;
  }, [rows]);

  const treeSpots = useMemo(() => {
    const out: [number, number, number, number][] = [];
    rows.forEach((row, r) => {
      const st = TOWN_STREETS[Math.min(r, TOWN_STREETS.length - 1)]!;
      const lay = layoutStreet(row.spots.length, st);
      if (lay.length === 0) return;
      const step = lay.length > 1 ? lay[1]!.x - lay[0]!.x : 2;
      const s = lay[0]!.scale;
      // 通りの 両はし
      out.push([lay[0]!.x - step * 0.62, st.y, st.z + 0.1, 1.1 * s]);
      out.push([lay[lay.length - 1]!.x + step * 0.62, st.y, st.z + 0.1, 1.1 * s]);
      // 1けん おきの すきま（建物の 少し うしろ）
      for (let i = 1; i < lay.length; i += 2)
        out.push([(lay[i - 1]!.x + lay[i]!.x) / 2, st.y, st.z - 0.45, 0.85 * s]);
    });
    return out;
  }, [rows]);
  const trees = useMemo(() => treesGeo(treeSpots, season), [treeSpots, season]);
  const ground = useMemo(() => groundGeo(), []);
  const lamps = useMemo(() => {
    const [front, back] = TOWN_STREETS as [Street, Street];
    return [
      [front.x0 - 0.2, 0, front.z + 1.75],
      [front.x1 + 0.3, 0, front.z + 1.75],
      [back.x0 - 0.2, back.y, back.z + 1.75],
      [back.x1 + 0.3, back.y, back.z + 1.75],
    ] as [number, number, number][];
  }, []);

  // 建物を 押した 合図 → カードを 開く
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  useEffect(() => {
    const byKey = new Map(placed.map((p) => [`click:town-${String(p.spot.id)}`, p.spot.id]));
    return questEvents.on((name) => {
      const id = byKey.get(name);
      if (id !== undefined) onSelectRef.current(id);
    });
  }, [placed]);

  const anim = useMemo<Anim>(() => ({ flags: [], flames: [], stars: [], rings: [] }), []);
  // 外れた 物を 落とす（建物が 作り直された とき）
  useEffect(() => {
    for (const k of Object.keys(anim) as (keyof Anim)[]) anim[k] = anim[k].filter((o) => o.parent);
  });
  useFrame((state) => {
    const tt = state.clock.elapsedTime;
    if (!low) {
      anim.flags.forEach((f, i) => (f.rotation.y = Math.sin(tt * 3 + i) * 0.35));
      anim.flames.forEach((f, i) => f.scale.set(1, 1 + Math.sin(tt * 9 + i * 2) * 0.12, 1));
    }
    anim.stars.forEach((s) => (s.rotation.y = tt * 2));
    anim.rings.forEach((r) => r.scale.setScalar(1 + Math.sin(tt * 3) * 0.06));
  });

  return (
    <group>
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <mesh geometry={trees} material={FLAT} raycast={() => null} />
      {lamps.map((p, i) => (
        <group key={i} position={p}>
          <mesh geometry={lampPostGeo} material={FLAT} raycast={() => null} />
          <mesh
            geometry={lampHeadGeo}
            material={night ? litMat : lampDayMat}
            position={[0, 1.24, 0]}
            raycast={() => null}
          />
        </group>
      ))}
      {placed.map((p) => (
        <Building
          key={String(p.spot.id)}
          placed={p}
          selected={p.spot.id === selected}
          night={night}
          anim={anim}
        />
      ))}
      {isDevTools && <TownDevHook placed={placed} />}
    </group>
  );
}

/**
 * テストの ための 口（開発の ときだけ）: window.__town.spots() で、建物の 看板の 画面の 位置（px）と 様子が 分かる。
 * e2e は その 位置を 本当に クリックして、カードが 開く ことを 確かめる。
 */
function TownDevHook<Id extends string | number>({ placed }: { placed: Placed<Id>[] }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const w = window as unknown as { __town?: unknown };
    w.__town = {
      spots: () => {
        const rect = gl.domElement.getBoundingClientRect();
        return placed.map((p) => {
          const { d, h } = DIM[p.spot.kind];
          // 建物の かべの まん中（ドアの 上）
          const v = new THREE.Vector3(
            p.pos[0],
            p.pos[1] + (BASE_Y + h * 0.75) * p.scale,
            p.pos[2] + (d / 2) * p.scale,
          ).project(camera);
          return {
            id: String(p.spot.id),
            x: rect.left + ((v.x + 1) / 2) * rect.width,
            y: rect.top + ((1 - v.y) / 2) * rect.height,
            cleared: p.spot.cleared,
            locked: p.spot.locked,
            words: p.spot.words ?? null,
          };
        });
      },
    };
    return () => {
      delete w.__town;
    };
  }, [placed, camera, gl]);
  return null;
}
