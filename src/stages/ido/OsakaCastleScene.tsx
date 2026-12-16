import { Suspense, useMemo } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, FLAT, merge } from "@/factory/kit";
import { Prop, SkyDome } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { Board } from "@/stages/life/InariScene";
import { usePlay } from "@/stages/play-store";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * 大阪城の 入口（自社開発 IDO。docs/design/19_案件の構成.md §23）。門・立て札・石垣の 一部だけ（全体は 現地調査 ido-chosa）。
 * 本物の 城の 写真・ロゴは 使わない。形は 箱の くり返しで 軽く 作る（石垣は 1つの 形・1回の 描画）。
 * 遠くの 天守は 白い かべと 緑の 屋根の 箱（地球儀の 大阪城と 同じ 色）。進むのに 要る 字（大阪城・QR の 立て札）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: gate（門の 前の 広場。門の 方を 向く）
 *   押せる 物: ido-sign（門の 前の 立て札の QR）
 *   アップ: ido-sign
 */

/** 門（石垣の 切れ目）の z と、通り道の 半分の 幅。 */
const GATE_Z = -4;
const GATE_HALF = 1.7;
/** 石垣の 高さ・厚さ。 */
const WALL_H = 3.4;
const WALL_D = 2.2;
/** 立て札（QR）。広場の 右、門の 手前。+z（来る 人の 方）を 向く。 */
const SIGN: V3 = [2.7, 0, -1.2];
const SIGN_Y = 1.35;

const PLAZA: Rect = { minX: -9, maxX: 9, minZ: GATE_Z + WALL_D / 2 + 0.3, maxZ: 10 };

export function OsakaCastleScene() {
  useSceneLayout({
    anchors: {
      gate: { pos: [0, 0, 6.2], yaw: Math.PI },
    },
    walk: [PLAZA],
    blocks: [
      // 立て札の 柱
      { minX: SIGN[0] - 0.5, maxX: SIGN[0] + 0.5, minZ: SIGN[2] - 0.35, maxZ: SIGN[2] + 0.35 },
    ],
    shots: {
      // 札の 正面から 少し 上（QR と 字が 画面の 上の 方に 入る）
      "ido-sign": {
        pos: [SIGN[0] - 0.2, 1.75, SIGN[2] + 2.3],
        look: [SIGN[0], SIGN_Y + 0.05, SIGN[2]],
        fov: 46,
      },
    },
    camera: { mode: "follow", distance: 4.4, height: 2.1 },
    bounds: { minX: -10, maxX: 10, minZ: GATE_Z, maxZ: 11, maxY: 12 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const low = useSettings((st) => st.quality) === "low";
  const ground = useMemo(() => groundGeometry(), []);
  const walls = useMemo(() => wallGeometry(), []);
  const gate = useMemo(() => gateGeometry(), []);
  const tower = useMemo(() => towerGeometry(), []);

  return (
    <>
      <Lights preset="day" />
      <SkyDome />
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <WalkSurface size={[18, 14]} center={[0, 3.5]} />
      <mesh geometry={walls} material={FLAT} raycast={() => null} />
      <mesh geometry={gate} material={FLAT} raycast={() => null} />
      <mesh geometry={tower} material={FLAT} raycast={() => null} />

      {/* 門の 上の 名前の 札（大阪城） */}
      <Board
        position={[0, 4.15, GATE_Z + WALL_D / 2 + 0.12]}
        size={[1.9, 0.5]}
        text={t("ido.sign.castle")}
        bg="#2a2523"
        fg="#ffffff"
        en="Osaka Castle"
      />

      {/* IDO の 立て札（QR） */}
      <Interactable
        id="ido-sign"
        approach={[SIGN[0] - 0.2, SIGN[2] + 1.3]}
        marker={[SIGN[0], SIGN_Y + 0.85, SIGN[2]]}
        disabled={waiting !== "click:ido-sign"}
      >
        <QrSign />
      </Interactable>

      {/* 広場の 松（京都の ステージと 同じ 部品）。画質「軽い」では 半分 */}
      <Suspense fallback={null}>
        {(
          [
            [-7.2, 7.5],
            [7.6, 7.2],
            [-8.2, 1.2],
            [8.4, 2.0],
          ] as const
        )
          .slice(0, low ? 2 : 4)
          .map(([x, z]) => (
            <Prop key={`p${x}${z}`} url="kyoto/tall-pine" position={[x, 0, z]} />
          ))}
        {!low &&
          [-3.2, 3.2].map((x) => (
            <Prop key={`l${x}`} url="kyoto/stone-lantern" position={[x * 1.6, 0, 3.5]} />
          ))}
      </Suspense>

      {/* 観光客（スマホを 持つ 人・歩く 人） */}
      <Crowd
        people={[
          { pos: [3.6, 0, 0.2], yaw: 2.8, casual: true, holding: "phone" },
          { pos: [-4.2, 0, 1.6], yaw: 2.3, casual: true, holding: "phone" },
        ]}
      />
      <Walkers
        people={[
          { from: [-1.2, 9.4], to: [-0.8, GATE_Z + 2.0], speed: 0.9, at: 0.3, casual: true },
          { from: [0.9, GATE_Z + 2.0], to: [1.3, 9.4], speed: 0.85, at: 0.65, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

/** 立て札（柱と 板と QR）。QR は 決まった 形の 作り物（読んでも どこにも 行かない）。 */
function QrSign() {
  const frame = useMemo(
    () =>
      merge([
        box(1.0, 1.15, 0.06, "#6b5a4c", { pos: [0, 0, -0.035] }),
        box(0.08, SIGN_Y, 0.08, "#6b5a4c", { pos: [0, -SIGN_Y / 2, -0.07] }),
      ]),
    [],
  );
  const qr = useMemo(() => qrCells(), []);
  const title = t("ido.sign.title");
  const read = t("ido.sign.qr");
  return (
    <group position={[SIGN[0], SIGN_Y, SIGN[2]]} rotation={[0, -0.25, 0]}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={0.92}
        height={1.07}
        ppm={380}
        fontText={`${title}${read}`}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#1f4f7a";
          ctx.fillRect(0, 0, w, h * 0.17);
          drawRuby(ctx, title, w / 2, h * 0.135, {
            color: "#ffffff",
            rubyColor: "#ffffff",
            size: h * 0.085,
            align: "center",
          });
          // QR（21×21 の ます）
          const n = qr.length;
          const side = w * 0.62;
          const x0 = (w - side) / 2;
          const y0 = h * 0.22;
          const cell = side / n;
          ctx.fillStyle = "#1b1b1f";
          qr.forEach((row, y) =>
            row.forEach((on, x) => {
              if (on) ctx.fillRect(x0 + x * cell, y0 + y * cell, cell + 0.5, cell + 0.5);
            }),
          );
          drawRuby(ctx, read, w / 2, h * 0.95, {
            color: "#2a2523",
            rubyColor: "#0a6bd6",
            size: h * 0.07,
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** QR に 見える 21×21 の ます（3すみの 目印＋決まった もよう）。 */
function qrCells(): boolean[][] {
  const n = 21;
  const g = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  let s = 7;
  for (let y = 0; y < n; y += 1)
    for (let x = 0; x < n; x += 1) {
      s = (s * 1103515245 + 12345) % 2147483648;
      g[y]![x] = s % 7 < 3;
    }
  const finder = (ox: number, oy: number) => {
    for (let y = -1; y <= 7; y += 1)
      for (let x = -1; x <= 7; x += 1) {
        const px = ox + x;
        const py = oy + y;
        if (px < 0 || py < 0 || px >= n || py >= n) continue;
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
        g[py]![px] = ring !== 2 && ring <= 3;
      }
  };
  finder(0, 0);
  finder(n - 7, 0);
  finder(0, n - 7);
  return g;
}

/** 地面（草・石の 道・門の 前の 堀の 橋の 代わりの 石だたみ）。 */
function groundGeometry(): THREE.BufferGeometry {
  return merge([
    block(70, 0.04, 70, "#cfe6b6", { pos: [0, -0.06, -6] }),
    block(18.4, 0.03, 15, "#efe5d0", { pos: [0, -0.03, 3.4] }),
    // 門へ 向かう 石の 道（京都の ステージと 同じ 作り）
    ...Array.from({ length: 14 }, (_, i) =>
      block(3.2, 0.02, 0.88, i % 2 ? "#e3dccd" : "#ddd5c4", { pos: [0, -0.01, 9.6 - i * 0.92] }),
    ),
    // 石垣の 向こうの 広い 所（天守の まわり）
    block(40, 0.03, 16, "#e8dfcb", { pos: [0, -0.02, -16] }),
  ]);
}

/** 石垣（同じ 大きさの 石の くり返し。段ごとに 半分 ずらす）。門の 左右に 置く。 */
function wallGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stone = ["#b9b1a3", "#a9a194", "#c4bcae", "#b1a99b"];
  const rows = 6;
  const sh = WALL_H / rows;
  const sw = 1.1;
  for (const side of [-1, 1]) {
    const x0 = side * GATE_HALF;
    const x1 = side * 12;
    // 中の 土台（すきまから 見えない 濃い 色）
    parts.push(
      block(Math.abs(x1 - x0), WALL_H, WALL_D - 0.1, "#8f887c", {
        pos: [(x0 + x1) / 2, 0, GATE_Z],
      }),
    );
    for (let r = 0; r < rows; r += 1) {
      const off = r % 2 ? sw / 2 : 0;
      for (let k = 0; k < 11; k += 1) {
        const cx = x0 + side * (off + sw * (k + 0.5));
        if (Math.abs(cx) > 11.6) continue;
        const c = stone[(r * 3 + k) % stone.length]!;
        parts.push(
          box(sw - 0.06, sh - 0.05, 0.12, c, { pos: [cx, sh * (r + 0.5), GATE_Z + WALL_D / 2] }),
        );
      }
    }
    // 上の 白い 土塀（かわら屋根）
    parts.push(
      block(Math.abs(x1 - x0), 0.7, 0.4, "#f7f2e6", { pos: [(x0 + x1) / 2, WALL_H, GATE_Z + 0.6] }),
      box(Math.abs(x1 - x0), 0.12, 0.7, "#4c5a5e", {
        pos: [(x0 + x1) / 2, WALL_H + 0.76, GATE_Z + 0.6],
      }),
    );
  }
  return merge(parts);
}

/** 門（2本の 太い 柱・横の はり・かわら屋根・とびら）。 */
function gateGeometry(): THREE.BufferGeometry {
  const wood = "#3e3530";
  const z = GATE_Z + WALL_D / 2 - 0.25;
  return merge([
    ...[-1, 1].map((s) => block(0.42, 3.6, 0.42, wood, { pos: [s * (GATE_HALF - 0.2), 0, z] })),
    box(GATE_HALF * 2 + 0.4, 0.34, 0.5, wood, { pos: [0, 3.35, z] }),
    // 屋根（2段）
    box(GATE_HALF * 2 + 1.4, 0.18, 1.5, "#4c5a5e", { pos: [0, 3.86, z] }),
    box(GATE_HALF * 2 + 0.8, 0.22, 1.0, "#5d6b70", { pos: [0, 4.04, z] }),
    // 開いた とびら（左右の 石垣の 内がわ）
    ...[-1, 1].map((s) =>
      block(0.12, 3.0, 1.3, "#5a4636", { pos: [s * (GATE_HALF - 0.1), 0, z - 0.95] }),
    ),
  ]);
}

/** 遠くの 天守（白い かべ・緑の 屋根の 段。地球儀の 大阪城と 同じ 色）。 */
function towerGeometry(): THREE.BufferGeometry {
  const zc = -20;
  const parts: THREE.BufferGeometry[] = [
    // 天守台の 石垣
    block(9, 3.2, 9, "#b1a99b", { pos: [0, 0, zc] }),
  ];
  const tiers = [7.4, 6.2, 5.0, 3.9, 2.9];
  let y = 3.2;
  tiers.forEach((w, i) => {
    const h = i === 0 ? 2.4 : 1.8;
    parts.push(block(w, h, w, "#fffcf5", { pos: [0, y, zc] }));
    parts.push(box(w + 1.2, 0.35, w + 1.2, "#58bfa0", { pos: [0, y + h + 0.1, zc] }));
    y += h + 0.3;
  });
  parts.push(box(1.6, 0.9, 1.6, "#58bfa0", { pos: [0, y + 0.3, zc] }));
  parts.push(box(0.5, 0.5, 0.2, "#e8c04a", { pos: [0, y + 1.0, zc] }));
  return merge(parts);
}
