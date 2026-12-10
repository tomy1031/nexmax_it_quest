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
  layoutAreaPath,
  SEASON_TREE,
  type AreaTheme,
  type BuildingKind,
  type TownArea,
  type TownSpot,
} from "@/three/town-layout";

/**
 * ステージ選択の うしろの 3D「複数エリア・曲がり道マップ」（docs/design/10_ステージ選択と今後のステージ.md）。
 * 今 選んで いる エリアの 建物（3〜6けん）を、明るい パステル公園の 曲がり道に 大きく 見やすく 並べる。
 *
 * - 建物は Interactable（クリック = VR の 光線）。押すと「click:town-<id>」が 出て、その ステージの カードが 開く。
 * - 建物の 上の 看板は text-canvas で 描く（ふりがな つき。こい 色の 地に 白い 字・白い ふりがな）。
 * - まだ 開いて いない 建物も 暗く 灰色に せず、やさしい パステル ＋ 金の かぎで ワクワク感を 残す。
 * - クリアした 建物は 窓に 明かり・緑の 旗・ネクマックス。上級ありは 🔥、店は ことば数（D5）。
 * - 全部 クリアで 夜（空・窓・街灯）。木の 色は 季節。
 */

/** 建物の 大きさ（m。scale 1 の とき）。 */
const DIM: Record<BuildingKind, { w: number; d: number; h: number }> = {
  shop: { w: 1.56, d: 1.12, h: 1.04 },
  flat: { w: 1.64, d: 1.16, h: 1.16 },
  tall: { w: 1.5, d: 1.12, h: 1.72 },
};
const BASE_Y = 0.12;
const SIGN_W = 1.62;

const WINDOW_OFF = "#b4d9f7";
const litMat = new THREE.MeshBasicMaterial({ color: "#ffe787", toneMapped: false });
const flameOuter = new THREE.MeshBasicMaterial({ color: "#ff7a1a", toneMapped: false });
const flameInner = new THREE.MeshBasicMaterial({ color: "#ffe066", toneMapped: false });
const newStarMat = new THREE.MeshBasicMaterial({ color: "#ff6f9a", toneMapped: false });
const selectMat = new THREE.MeshBasicMaterial({
  color: "#6ef7c8",
  toneMapped: false,
  transparent: true,
  opacity: 0.9,
});
const selectOuterMat = new THREE.MeshBasicMaterial({
  color: "#ffe98a",
  toneMapped: false,
  transparent: true,
  opacity: 0.72,
});
const flameGeo = new THREE.ConeGeometry(0.11, 0.3, 6);
const flameInnerGeo = new THREE.ConeGeometry(0.06, 0.18, 6);
const starGeo = new THREE.OctahedronGeometry(0.1, 0);
const ringGeo = new THREE.RingGeometry(0.82, 0.98, 32);
const outerRingGeo = new THREE.RingGeometry(1.04, 1.13, 32);

/** まだ 開いて いない 建物の 色（灰色に 沈ませず、やさしい ミルク色に 少し 淡く する）。 */
function softLocked(color: string, locked: boolean): string {
  if (!locked) return color;
  return `#${new THREE.Color(color).lerp(new THREE.Color("#f7f1e6"), 0.42).getHexString()}`;
}

/** 屋根（四角い すい の 形。丸く やわらかい 印象）。 */
function hipRoof(w: number, d: number, h: number, y: number, color: string) {
  const g = paint(new THREE.ConeGeometry(1, h, 4), color);
  g.rotateY(Math.PI / 4);
  g.scale((w / 2 + 0.18) * Math.SQRT2, 1, (d / 2 + 0.18) * Math.SQRT2);
  g.translate(0, y + h / 2, 0);
  return g;
}

/** 建物の 体（土台・かべ・屋根・ドア・窓わく・花箱・日よけ）。1つの 形に まとめる。 */
function bodyGeo(kind: BuildingKind, wall: string, roof: string) {
  const { w, d, h } = DIM[kind];
  const top = BASE_Y + h;
  const fz = d / 2;
  const parts: THREE.BufferGeometry[] = [
    // あたたかい クリーム石の 土台
    box(w + 0.22, BASE_Y, d + 0.22, "#efe1c6", { pos: [0, BASE_Y / 2, 0] }),
    // 本体のかべ
    box(w, h, d, wall, { pos: [0, BASE_Y + h / 2, 0] }),
    // ドアわく＋ドア＋取っ手
    box(0.44, 0.64, 0.05, "#ffffff", { pos: [0, BASE_Y + 0.32, fz + 0.01] }),
    box(0.34, 0.57, 0.06, "#8a6248", { pos: [0, BASE_Y + 0.285, fz + 0.02] }),
    box(0.05, 0.05, 0.04, "#ffd45e", { pos: [0.1, BASE_Y + 0.29, fz + 0.06] }),
  ];

  // 窓わく＋下の 小さい 花箱（1階の 窓）
  for (const [x, y] of windowSpots(kind)) {
    parts.push(box(0.42, 0.38, 0.03, "#ffffff", { pos: [x, y, fz + 0.005] }));
    if (y < BASE_Y + 0.7) {
      parts.push(box(0.38, 0.07, 0.1, "#c9956b", { pos: [x, y - 0.21, fz + 0.05] }));
      parts.push(box(0.11, 0.06, 0.07, "#ff9ec4", { pos: [x - 0.09, y - 0.16, fz + 0.06] }));
      parts.push(box(0.11, 0.06, 0.07, "#ffe478", { pos: [x + 0.09, y - 0.16, fz + 0.06] }));
    }
  }

  if (kind === "shop") {
    parts.push(hipRoof(w, d, 0.64, top, roof));
    parts.push(box(0.18, 0.32, 0.18, shade(roof, 0.78), { pos: [w * 0.28, top + 0.42, -0.15] }));
  } else {
    parts.push(box(w + 0.2, 0.16, d + 0.2, roof, { pos: [0, top + 0.08, 0] }));
    parts.push(box(w + 0.22, 0.09, 0.06, shade(roof, 0.82), { pos: [0, top + 0.02, fz + 0.1] }));
  }

  if (kind !== "tall") {
    // しま もようの 日よけ（ドアの 上）
    const n = 5;
    const aw = 0.96;
    for (let i = 0; i < n; i += 1)
      parts.push(
        box(aw / n, 0.055, 0.36, i % 2 === 0 ? roof : "#fffcf4", {
          pos: [-aw / 2 + (aw / n) * (i + 0.5), BASE_Y + 0.75, fz + 0.18],
          rot: [0.36, 0, 0],
        }),
      );
  } else {
    parts.push(box(0.68, 0.06, 0.34, shade(roof, 0.9), { pos: [0, BASE_Y + 0.7, fz + 0.17] }));
  }
  return merge(parts);
}

/** 窓の 位置（建物の 中心から。前の 面）。 */
function windowSpots(kind: BuildingKind): [number, number][] {
  const { w, h } = DIM[kind];
  if (kind === "tall") {
    const rows = [BASE_Y + 0.98, BASE_Y + 1.42];
    const out: [number, number][] = [
      [-w / 2 + 0.31, BASE_Y + 0.45],
      [w / 2 - 0.31, BASE_Y + 0.45],
    ];
    for (const y of rows)
      for (const x of [-0.46, 0, 0.46]) if (y < BASE_Y + h - 0.1) out.push([x, y]);
    return out;
  }
  return [
    [-w / 2 + 0.34, BASE_Y + 0.5],
    [w / 2 - 0.34, BASE_Y + 0.5],
  ];
}

function windowsGeo(kind: BuildingKind) {
  const fz = DIM[kind].d / 2;
  return merge(
    windowSpots(kind).map(([x, y]) => box(0.34, 0.3, 0.03, WINDOW_OFF, { pos: [x, y, fz + 0.02] })),
  );
}

/** かぎ（まだ 開いて いない 建物）。 */
const lockGeo = merge([
  box(0.28, 0.23, 0.09, "#f0bd42", { pos: [0, 0, 0] }),
  box(0.055, 0.085, 0.02, "#7a5a2a", { pos: [0, -0.01, 0.05] }),
  ring(0.085, 0.024, "#b8c2cc", { pos: [0, 0.13, 0] }),
]);

/** 旗の ぼう（クリアした 建物）。 */
const poleGeo = merge([
  cyl(0.024, 0.66, "#8a6a52", { pos: [0, 0.33, 0] }),
  box(0.06, 0.06, 0.06, "#ffd45e", { pos: [0, 0.68, 0] }),
]);
const flagGeo = merge([
  box(0.35, 0.22, 0.02, "#24b878", { pos: [0.175, 0, 0] }),
  box(0.09, 0.09, 0.026, "#ffffff", { pos: [0.15, 0, 0] }),
]);

/** 屋上の 看板の 足。 */
const signLegsGeo = merge([
  box(0.06, 0.2, 0.06, "#8a7564", { pos: [-SIGN_W * 0.33, 0, 0] }),
  box(0.06, 0.2, 0.06, "#8a7564", { pos: [SIGN_W * 0.33, 0, 0] }),
]);

/** 提灯（居酒屋）。 */
const lanternGeo = merge([
  cyl(0.095, 0.21, "#e84c3d", {}, 10),
  box(0.125, 0.032, 0.125, "#3a2a22", { pos: [0, 0.115, 0] }),
  box(0.125, 0.032, 0.125, "#3a2a22", { pos: [0, -0.115, 0] }),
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
/** クリアした 店の 前に 立つ ネクマックス（academy と 同じ 絵を 板に はる）。 */
const NEXMAX_POSES = ["hello.webp", "cheer.webp", "guide.webp"] as const;

/** 看板（こい 色の まるい 札に 白い 字・白い ふりがな。番号つき）。 */
function drawSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string,
  order: number | undefined,
  bg: string,
  words: { found: number; total: number } | undefined,
  selected: boolean,
  cleared: boolean,
) {
  const pad = 10;
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, h * 0.28);
  ctx.fillStyle = bg;
  ctx.fill();
  // 選んで いる 建物は 明るい ミント＆ゴールドの ふち
  ctx.lineWidth = selected ? 14 : 7;
  ctx.strokeStyle = selected ? "#7cf2c0" : cleared ? "#ffe27a" : "#fffcf4";
  ctx.stroke();

  const top = words ? h * 0.62 : h;
  const fullLabel = order ? `${order}. ${label}` : label;
  const size = Math.min(top * 0.4, ((w - 44) / Math.max(5, [...fullLabel].length)) * 1.08);
  drawRuby(ctx, fullLabel, w / 2, top * 0.5 + size * 0.6, {
    size,
    color: "#ffffff",
    rubyColor: "#ffffff",
    align: "center",
  });

  if (words) {
    const done = words.total > 0 && words.found >= words.total;
    const text = t("town.words", { n: words.found, total: words.total });
    const s = h * 0.19;
    const y = top + (h - top) * 0.44;
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    roundRect(ctx, w * 0.12, top - 2, w * 0.76, h - top - pad - 6, 14);
    ctx.fill();
    drawRuby(ctx, done ? `★ ${text}` : text, w / 2, y + s * 0.36, {
      size: s,
      color: done ? "#ffe27a" : "#ffffff",
      align: "center",
      ruby: false,
    });
  }
}

/** 緑の 丸に 白い ✓（クリア・上級クリアの 印）。 */
function drawCheck(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, w * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = "#1f9b6c";
  ctx.fill();
  ctx.lineWidth = w * 0.07;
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
  areaId: AreaTheme;
  pos: [number, number, number];
  rotY: number;
  scale: number;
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
  const { spot, pos, rotY, scale, pose } = placed;
  const kind = spot.kind;
  const { w, d, h } = DIM[kind];
  const top = BASE_Y + h + (kind === "shop" ? 0.64 : 0.16);
  const wall = softLocked(spot.wall, spot.locked);
  const roof = softLocked(spot.roof, spot.locked);
  const body = useMemo(() => bodyGeo(kind, wall, roof), [kind, wall, roof]);
  const windows = useMemo(() => windowsGeo(kind), [kind]);
  const lit = spot.cleared || night || selected;
  const signH = spot.words ? 0.64 : 0.46;
  const signY =
    (kind === "shop" ? BASE_Y + h + 0.32 - signH / 2 : top + 0.08) + (signH / 2) * placed.signScale;
  const signZ = d / 2 + (kind === "shop" ? 0.26 : 0.04);
  const signBg = spot.locked ? "#6e6865" : shade(spot.roof, 0.62);
  const ss = placed.signScale;
  const markerY = signY + (signH / 2) * ss + 0.24;
  const reg = (list: THREE.Object3D[]) => (o: THREE.Object3D | null) => {
    if (o && !list.includes(o)) list.push(o);
  };

  return (
    <group position={pos} rotation={[0, rotY, 0]} scale={scale}>
      <Interactable id={`town-${String(spot.id)}`} marker={[0, markerY, signZ]}>
        <mesh geometry={body} material={FLAT} />
        <mesh geometry={windows} material={lit ? litMat : FLAT} />
        {/* 看板と その まわりの 印 */}
        <group position={[0, signY, signZ]} scale={ss}>
          <CanvasPanel
            width={SIGN_W}
            height={signH}
            ppm={230}
            emissive
            transparent
            fontText={spot.label}
            deps={[
              spot.label,
              spot.order,
              signBg,
              spot.words?.found,
              spot.words?.total,
              selected,
              spot.cleared,
            ]}
            draw={(ctx, cw, ch) =>
              drawSign(
                ctx,
                cw,
                ch,
                spot.label,
                spot.order,
                signBg,
                spot.words,
                selected,
                spot.cleared,
              )
            }
          />
          {spot.locked && (
            <mesh geometry={lockGeo} material={FLAT} position={[0, -signH / 2 - 0.16, 0.08]} />
          )}
          {spot.cleared && (
            <CanvasPanel
              width={0.3}
              height={0.3}
              ppm={300}
              transparent
              position={[SIGN_W / 2 - 0.02, signH / 2 + 0.02, 0.08]}
              draw={drawCheck}
            />
          )}
          {spot.adv && (
            <group position={[-SIGN_W / 2 - 0.05, signH / 2 - 0.05, 0.06]}>
              <group ref={reg(anim.flames)}>
                <mesh geometry={flameGeo} material={flameOuter} position={[0, 0.15, 0]} />
                <mesh geometry={flameInnerGeo} material={flameInner} position={[0, 0.1, 0.05]} />
              </group>
              {spot.adv.cleared && (
                <CanvasPanel
                  width={0.25}
                  height={0.25}
                  ppm={300}
                  transparent
                  position={[0.12, -0.04, 0.08]}
                  draw={drawCheck}
                />
              )}
            </group>
          )}
          {spot.isNew && !spot.cleared && (
            <mesh
              ref={reg(anim.stars)}
              geometry={starGeo}
              material={newStarMat}
              position={[SIGN_W / 2 - 0.04, signH / 2 + 0.06, 0.06]}
            />
          )}
        </group>
        {kind !== "shop" && (
          <mesh geometry={signLegsGeo} material={FLAT} position={[0, top + 0.06, signZ - 0.05]} />
        )}
        {spot.cleared && (
          <group position={[w / 2 - 0.22, top - (kind === "shop" ? 0.44 : 0), -0.1]}>
            <mesh geometry={poleGeo} material={FLAT} />
            <group ref={reg(anim.flags)} position={[0, 0.54, 0]}>
              <mesh geometry={flagGeo} material={FLAT} />
            </group>
          </group>
        )}
        {spot.lanterns &&
          [-1, 1].map((sx) => (
            <mesh
              key={sx}
              geometry={lanternGeo}
              material={night || spot.cleared || selected ? flameOuter : FLAT}
              position={[sx * 0.44, BASE_Y + 0.64, d / 2 + 0.36]}
            />
          ))}
        {pose && (
          <sprite position={[-w * 0.4, 0.42, d / 2 + 0.52]} scale={[0.66, 0.66, 1]}>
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
        <group ref={reg(anim.rings)} position={[0, 0.08, 0.14]} raycast={() => null}>
          <mesh geometry={ringGeo} material={selectMat} rotation={[-Math.PI / 2, 0, 0]} />
          <mesh geometry={outerRingGeo} material={selectOuterMat} rotation={[-Math.PI / 2, 0, 0]} />
        </group>
      )}
    </group>
  );
}

/** 季節の まるい 木（公園の 曲がり道を いろどる）。 */
function treesGeo(spots: [number, number, number, number][], season: Season) {
  const tree = SEASON_TREE[season];
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, y, z, s] of spots) {
    parts.push(cyl(0.08 * s, 0.68 * s, "#966d52", { pos: [x, y + 0.34 * s, z] }, 7));
    if (tree.crown) {
      const c = paint(new THREE.IcosahedronGeometry(0.48 * s, 1), tree.crown);
      c.translate(x, y + 0.92 * s, z);
      const c2 = paint(new THREE.IcosahedronGeometry(0.32 * s, 1), shade(tree.crown, 1.07));
      c2.translate(x + 0.28 * s, y + 0.78 * s, z + 0.14 * s);
      const c3 = paint(new THREE.IcosahedronGeometry(0.28 * s, 1), shade(tree.crown, 0.96));
      c3.translate(x - 0.26 * s, y + 0.8 * s, z - 0.08 * s);
      parts.push(c, c2, c3);
    } else {
      parts.push(
        box(0.54 * s, 0.045 * s, 0.045 * s, "#8a6a52", {
          pos: [x, y + 0.64 * s, z],
          rot: [0, 0, 0.6],
        }),
        box(0.54 * s, 0.045 * s, 0.045 * s, "#8a6a52", {
          pos: [x, y + 0.7 * s, z],
          rot: [0, 0, -0.6],
        }),
      );
      if (tree.snow) {
        const sn = paint(new THREE.IcosahedronGeometry(0.18 * s, 1), "#ffffff");
        sn.scale(1.4, 0.5, 1);
        sn.translate(x, y + 0.86 * s, z);
        parts.push(sn);
      }
    }
  }
  return merge(parts);
}

/** 曲がり道の 丘・飛び石・小川・木の 橋（すべて 1つの 形に まとめて 軽く 描く）。 */
function pathLandscapeGeo(placed: readonly { pos: [number, number, number]; scale: number }[]) {
  const parts: THREE.BufferGeometry[] = [];

  // 建物の 下に 鮮やかな 春の 緑の 丘パッドを 置く（奥ほど すこし 高くなる 段丘の 庭）
  for (const p of placed) {
    const [x, y, z] = p.pos;
    if (y > 0.04) {
      parts.push(cyl(1.45 * p.scale, y, "#78cb4c", { pos: [x, y / 2 - 0.02, z] }, 14));
      parts.push(cyl(1.52 * p.scale, 0.08, "#9de262", { pos: [x, y - 0.01, z] }, 14));
    } else {
      parts.push(cyl(1.22 * p.scale, 0.06, "#aee86f", { pos: [x, 0.01, z] }, 14));
    }
  }

  // 広場から 1つ目の 建物へ、そして 建物どうしを 結ぶ やさしい クリーム飛び石
  const anchors: [number, number, number][] = [
    [-2.4, 0.01, -1.2],
    ...placed.map((p): [number, number, number] => [p.pos[0], p.pos[1], p.pos[2] + 0.92 * p.scale]),
  ];
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i]!;
    const b = anchors[i + 1]!;
    const steps = 5;
    for (let k = 1; k < steps; k += 1) {
      const u = k / steps;
      // 少し ふくらむ カーブ
      const bend = Math.sin(u * Math.PI) * (i % 2 === 0 ? -0.32 : 0.32);
      const sx = a[0] + (b[0] - a[0]) * u + bend;
      const sy = a[1] + (b[1] - a[1]) * u;
      const sz = a[2] + (b[2] - a[2]) * u;
      parts.push(cyl(0.28, 0.07, "#fff0cc", { pos: [sx, sy + 0.02, sz] }, 10));
      if (k === Math.floor(steps / 2)) {
        // 道しるべの 明るい 黄色ドット
        parts.push(cyl(0.11, 0.085, "#ffd452", { pos: [sx, sy + 0.03, sz] }, 8));
      }
    }
  }

  // 背景に 広がる 鮮やかな 春の 丘（遠くの 景色に 立体感を 出す）
  const hills: [number, number, number, number, string][] = [
    [-8.5, -9.5, 4.2, 1.35, "#88d856"],
    [-3.6, -12.6, 5.4, 1.8, "#7bcc4e"],
    [1.8, -11.8, 4.4, 1.45, "#98e060"],
  ];
  for (const [hx, hz, hr, hh, col] of hills) {
    const dome = paint(new THREE.SphereGeometry(hr, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), col);
    dome.scale(1.25, hh / hr, 0.85);
    dome.translate(hx, -0.05, hz);
    parts.push(dome);
  }

  // 公園の 右寄り（手前〜中景）に 小さな きらきら小川と 木の 橋
  const streamPts: [number, number, number][] = [
    [0.5, -2.5, 0.72],
    [0.9, -3.5, 0.78],
    [1.1, -4.6, 0.74],
    [0.7, -5.8, 0.7],
    [0.3, -7.0, 0.66],
  ];
  for (const [sx, sz, sr] of streamPts) {
    parts.push(cyl(sr, 0.05, "#78daf7", { pos: [sx, 0.015, sz] }, 12));
    parts.push(cyl(sr * 0.65, 0.06, "#b4efff", { pos: [sx - 0.08, 0.02, sz - 0.05] }, 10));
  }
  // 木の アーチ橋（小川の 上）
  parts.push(box(1.5, 0.1, 0.82, "#d8a36c", { pos: [0.85, 0.16, -3.8], rot: [0, 0.25, 0] }));
  parts.push(box(1.5, 0.07, 0.07, "#b57c48", { pos: [0.85, 0.42, -3.44], rot: [0, 0.25, 0] }));
  parts.push(box(1.5, 0.07, 0.07, "#b57c48", { pos: [0.85, 0.42, -4.16], rot: [0, 0.25, 0] }));
  for (const bx of [-0.6, 0, 0.6]) {
    parts.push(box(0.08, 0.34, 0.08, "#b57c48", { pos: [0.85 + bx, 0.26, -3.44] }));
    parts.push(box(0.08, 0.34, 0.08, "#b57c48", { pos: [0.85 + bx, 0.26, -4.16] }));
  }

  return merge(parts);
}

/** 街灯（夜に 光る）。 */
const lampPostGeo = merge([
  cyl(0.04, 1.15, "#5c4a3e", { pos: [0, 0.575, 0] }, 6),
  box(0.22, 0.045, 0.22, "#5c4a3e", { pos: [0, 1.16, 0] }),
]);
const lampHeadGeo = new THREE.SphereGeometry(0.12, 10, 8);
const lampDayMat = new THREE.MeshStandardMaterial({ color: "#fff7df", roughness: 0.35 });

export function HubTown<Id extends string | number>({
  areas,
  activeArea,
  selected,
  onSelect,
  night,
  season,
  low,
}: {
  areas: readonly TownArea<Id>[];
  activeArea: AreaTheme;
  selected: Id;
  onSelect: (id: Id) => void;
  night: boolean;
  season: Season;
  low: boolean;
}) {
  const area = useMemo(
    () => areas.find((a) => a.id === activeArea) ?? areas[0]!,
    [areas, activeArea],
  );

  // いま 選んで いる エリアの 建物を、曲がり道に 大きく 並べる
  const placed = useMemo(() => {
    let poseIdx = 0;
    const lay = layoutAreaPath(area.spots.length);
    return area.spots.map((spot, i): Placed<Id> => {
      const p = lay[i]!;
      return {
        spot,
        areaId: area.id,
        pos: [p.x, p.y, p.z],
        rotY: p.rotY,
        scale: p.scale,
        signScale: p.signScale,
        pose: spot.cleared ? NEXMAX_POSES[poseIdx++ % NEXMAX_POSES.length]! : null,
      };
    });
  }, [area]);

  // 季節の 木（建物の まわりを やさしく 囲み、建物と 重ならない 所に 置く）
  const treeSpots = useMemo<[number, number, number, number][]>(
    () => [
      [-7.2, 0.02, -3.2, 1.25],
      [-7.5, 0.25, -6.5, 1.35],
      [-6.8, 0.65, -9.8, 1.3],
      [-3.4, 0.85, -11.4, 1.25],
      [0.2, 0.6, -9.8, 1.2],
      [1.3, 0.08, -6.4, 1.05],
      [-0.2, 0.02, -3.1, 0.92],
    ],
    [],
  );
  const trees = useMemo(() => treesGeo(treeSpots, season), [treeSpots, season]);
  const landscape = useMemo(() => pathLandscapeGeo(placed), [placed]);
  const lamps = useMemo<[number, number, number][]>(
    () => [
      [-6.4, 0, -2.5],
      [-1.0, 0.02, -3.6],
      [-6.1, 0.35, -6.0],
      [-0.7, 0.55, -8.2],
    ],
    [],
  );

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
    anim.rings.forEach((r) => r.scale.setScalar(1 + Math.sin(tt * 3) * 0.05));
  });

  return (
    <group>
      <mesh geometry={landscape} material={FLAT} raycast={() => null} />
      <mesh geometry={trees} material={FLAT} raycast={() => null} />
      {lamps.map((p, i) => (
        <group key={i} position={p}>
          <mesh geometry={lampPostGeo} material={FLAT} raycast={() => null} />
          <mesh
            geometry={lampHeadGeo}
            material={night ? litMat : lampDayMat}
            position={[0, 1.28, 0]}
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
      {isDevTools && <TownDevHook placed={placed} areas={areas} />}
    </group>
  );
}

/**
 * テストの ための 口（開発の ときだけ）:
 * - window.__town.spots(): いま 画面に 出ている エリアの 3D 建物の 画面座標（px）と 様子。
 * - window.__town.allSpots(): 全部の エリアの ステージ一覧（管理者解放チェックなどで 使う）。
 */
function TownDevHook<Id extends string | number>({
  placed,
  areas,
}: {
  placed: Placed<Id>[];
  areas: readonly TownArea<Id>[];
}) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const w = window as unknown as { __town?: unknown };
    w.__town = {
      spots: () => {
        const rect = gl.domElement.getBoundingClientRect();
        return placed.map((p) => {
          const { d, h } = DIM[p.spot.kind];
          const v = new THREE.Vector3(
            p.pos[0],
            p.pos[1] + (BASE_Y + h * 0.72) * p.scale,
            p.pos[2] + (d / 2) * p.scale,
          ).project(camera);
          return {
            id: String(p.spot.id),
            areaId: p.areaId,
            x: rect.left + ((v.x + 1) / 2) * rect.width,
            y: rect.top + ((1 - v.y) / 2) * rect.height,
            cleared: p.spot.cleared,
            locked: p.spot.locked,
            words: p.spot.words ?? null,
          };
        });
      },
      allSpots: () =>
        areas.flatMap((a) =>
          a.spots.map((s) => ({
            id: String(s.id),
            areaId: a.id,
            cleared: s.cleared,
            locked: s.locked,
            words: s.words ?? null,
          })),
        ),
    };
    return () => {
      delete w.__town;
    };
  }, [placed, areas, camera, gl]);
  return null;
}
