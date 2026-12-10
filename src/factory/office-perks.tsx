import { useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { t } from "@/lib/t";

/**
 * オフィスの 福利厚生（リフレッシュ コーナー）の 3D 部品。
 * - ウォーターサーバー（12L の 水ボトル・赤と青の レバー・紙コップ入れ）
 * - エスプレッソマシン（豆ホッパー・抽出ノズル・スチーム・カップ）
 * - オフィスグリコ（3段のお菓子引き出し・赤いヘッダー・カエル型 100円貯金箱）
 */

/** ウォーターサーバー（床置き。高さ 約 1.38m）。 */
export function WaterServer({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const body = useMemo(
    () =>
      merge([
        // 白い本体（すこし丸みのある スリムな 柱）
        block(0.36, 1.0, 0.36, "#f7f9fc"),
        // 正面パネルの 少し 明るい縁と 取り出し口の くぼみ
        box(0.32, 0.24, 0.05, "#e3eaf2", { pos: [0, 0.72, 0.165] }),
        box(0.28, 0.2, 0.04, "#cbd8e6", { pos: [0, 0.72, 0.17] }),
        // 水受け（ドリップトレイ）と 銀色の 格子
        box(0.28, 0.03, 0.1, "#9aa8b8", { pos: [0, 0.61, 0.19] }),
        // お湯（赤）と 冷水（青）の レバー
        box(0.045, 0.06, 0.04, "#e84a54", { pos: [-0.06, 0.79, 0.195] }),
        box(0.045, 0.06, 0.04, "#38a3f0", { pos: [0.06, 0.79, 0.195] }),
        // ステータスランプ（緑と 赤）
        box(0.025, 0.014, 0.01, "#38d68a", { pos: [0.09, 0.91, 0.183] }),
        box(0.025, 0.014, 0.01, "#ff6b6b", { pos: [0.04, 0.91, 0.183] }),
        // 側面の 紙コップディスペンサー（白い筒＋下の 紙コップ）
        cyl(0.045, 0.34, "#ffffff", { pos: [0.22, 0.8, 0.04] }, 12),
        cyl(0.048, 0.025, "#74c2f2", { pos: [0.22, 0.97, 0.04] }, 12),
        cyl(0.034, 0.07, "#fffaf0", { pos: [0.22, 0.61, 0.04] }, 10),
        // ボトル受けリング
        cyl(0.14, 0.05, "#dce8f4", { pos: [0, 1.02, 0] }, 16),
      ]),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={body} material={FLAT} />
      {/* 半透明パステルブルーの 12L ウォーターボトル */}
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.33, 18]} />
        <meshStandardMaterial
          color="#a8e2ff"
          transparent
          opacity={0.76}
          roughness={0.18}
          metalness={0.05}
        />
      </mesh>
      {/* 中の 水の 層（きらめく パステルアクア） */}
      <mesh position={[0, 1.16, 0]}>
        <cylinderGeometry args={[0.116, 0.116, 0.22, 16]} />
        <meshStandardMaterial
          color="#67ccf7"
          transparent
          opacity={0.55}
          roughness={0.12}
          metalness={0.05}
        />
      </mesh>
      {/* ボトルの 上の キャップ */}
      <mesh position={[0, 1.38, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 0.045, 12]} />
        <meshStandardMaterial color="#3c9ae8" roughness={0.35} />
      </mesh>
    </group>
  );
}

/** エスプレッソマシン（カウンターの上に 置く。幅 約 0.42m・高さ 約 0.46m）。 */
export function EspressoMachine({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const geo = useMemo(
    () =>
      merge([
        // 本体の 台座と 背面（モダンな チャコール×つや消しシルバー）
        block(0.4, 0.055, 0.34, "#4b525c"),
        block(0.4, 0.35, 0.16, "#3a404a", { pos: [0, 0.055, -0.09] }),
        // 上の 抽出ヘッド（シルバー×シャンパンアクセント）
        box(0.4, 0.11, 0.34, "#dde4ec", { pos: [0, 0.35, 0] }),
        box(0.36, 0.025, 0.3, "#c4ceda", { pos: [0, 0.415, -0.01] }),
        // 銀色の ドリップトレイ格子
        box(0.32, 0.012, 0.14, "#bcc6d2", { pos: [0, 0.06, 0.08] }),
        // 抽出ノズル（ダブルスパウト）
        cyl(0.032, 0.05, "#424954", { pos: [0, 0.275, 0.08] }, 10),
        cyl(0.01, 0.035, "#cfd6df", { pos: [-0.02, 0.245, 0.08] }, 8),
        cyl(0.01, 0.035, "#cfd6df", { pos: [0.02, 0.245, 0.08] }, 8),
        // ミルクスチームワンド
        cyl(0.008, 0.16, "#d7dfe8", { pos: [0.14, 0.22, 0.07], rot: [0.18, 0, -0.15] }, 8),
        // 操作ボタンと 準備完了ランプ（明るい ミントLED＋赤い抽出ランプ）
        box(0.035, 0.022, 0.015, "#46e09a", { pos: [-0.11, 0.355, 0.172] }),
        box(0.035, 0.022, 0.015, "#59c6ff", { pos: [-0.05, 0.355, 0.172] }),
        box(0.035, 0.022, 0.015, "#ffae4d", { pos: [0.01, 0.355, 0.172] }),
        // 圧力メーター（丸い クリーム盤面）
        cyl(0.028, 0.012, "#fffaf0", { pos: [0.11, 0.355, 0.172], rot: [Math.PI / 2, 0, 0] }, 12),
        // 抽出中の カップ 2つ（白い エスプレッソカップ＋コーヒーの 色）
        cyl(0.038, 0.075, "#ffffff", { pos: [-0.045, 0.105, 0.08] }, 10),
        cyl(0.032, 0.008, "#5c341d", { pos: [-0.045, 0.141, 0.08] }, 10),
        cyl(0.038, 0.075, "#fff2dc", { pos: [0.045, 0.105, 0.08] }, 10),
        cyl(0.032, 0.008, "#5c341d", { pos: [0.045, 0.141, 0.08] }, 10),
        // 上に 積んだ 予備の マグカップ
        cyl(0.036, 0.068, "#ffe0e8", { pos: [0.12, 0.455, -0.04] }, 10),
        cyl(0.036, 0.068, "#d4f2ff", { pos: [0.12, 0.525, -0.04] }, 10),
      ]),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      {/* コーヒー豆ホッパー（半透明スモーク＋中の 焙煎コーヒー豆） */}
      <mesh position={[-0.06, 0.49, -0.04]}>
        <cylinderGeometry args={[0.085, 0.052, 0.13, 14]} />
        <meshStandardMaterial color="#8f7c6b" transparent opacity={0.48} roughness={0.22} />
      </mesh>
      <mesh position={[-0.06, 0.465, -0.04]}>
        <cylinderGeometry args={[0.068, 0.045, 0.07, 12]} />
        <meshStandardMaterial color="#4c2d1b" roughness={0.88} />
      </mesh>
      <mesh position={[-0.06, 0.56, -0.04]}>
        <cylinderGeometry args={[0.088, 0.088, 0.018, 14]} />
        <meshStandardMaterial color="#3a404a" roughness={0.5} />
      </mesh>
    </group>
  );
}

/** オフィスグリコ（3段のお菓子引き出しボックス＋かわいい 100円カエル貯金箱）。 */
export function OfficeGlico({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const geo = useMemo(
    () =>
      merge([
        // 白い 3段ケース本体
        block(0.36, 0.42, 0.3, "#ffffff"),
        // 上部の 赤いロゴ帯
        box(0.37, 0.085, 0.31, "#e53946", { pos: [0, 0.455, 0] }),
        // 3段の 引き出し前板（ほんのり半透明風クリーム＋白い取っ手）
        ...[0.08, 0.21, 0.34].flatMap((y) => [
          box(0.31, 0.1, 0.02, "#fff5f5", { pos: [0, y, 0.15] }),
          box(0.1, 0.018, 0.025, "#e53946", { pos: [0, y + 0.025, 0.165] }),
        ]),
        // 引き出しの 中から のぞく カラフルな お菓子（ポッキー赤・ビスコ黄・抹茶緑・チョコ茶・いちご桃）
        box(0.065, 0.065, 0.022, "#f0444f", { pos: [-0.095, 0.33, 0.155] }),
        box(0.065, 0.065, 0.022, "#ffd147", { pos: [-0.02, 0.33, 0.155] }),
        box(0.065, 0.065, 0.022, "#59c97a", { pos: [0.055, 0.33, 0.155] }),
        box(0.055, 0.065, 0.022, "#ff9ac0", { pos: [0.115, 0.33, 0.155] }),
        box(0.07, 0.065, 0.022, "#6ec4ff", { pos: [-0.085, 0.2, 0.155] }),
        box(0.07, 0.065, 0.022, "#ff9947", { pos: [0.0, 0.2, 0.155] }),
        box(0.07, 0.065, 0.022, "#8c573c", { pos: [0.085, 0.2, 0.155] }),
        box(0.08, 0.065, 0.022, "#ffe066", { pos: [-0.075, 0.07, 0.155] }),
        box(0.08, 0.065, 0.022, "#f25c68", { pos: [0.035, 0.07, 0.155] }),
        // となりに 置く かわいい カエル型の 100円 貯金箱（赤と みどり）
        block(0.11, 0.13, 0.11, "#4cc97a", { pos: [0.25, 0, 0.04] }),
        box(0.09, 0.035, 0.02, "#e53946", { pos: [0.25, 0.035, 0.098] }),
        // カエルの おめめ 2つ＋コイン投入口
        cyl(0.02, 0.018, "#ffffff", { pos: [0.222, 0.138, 0.07], rot: [Math.PI / 2, 0, 0] }, 10),
        cyl(0.02, 0.018, "#ffffff", { pos: [0.278, 0.138, 0.07], rot: [Math.PI / 2, 0, 0] }, 10),
        cyl(0.01, 0.02, "#2a201b", { pos: [0.222, 0.138, 0.076], rot: [Math.PI / 2, 0, 0] }, 8),
        cyl(0.01, 0.02, "#2a201b", { pos: [0.278, 0.138, 0.076], rot: [Math.PI / 2, 0, 0] }, 8),
        box(0.045, 0.008, 0.012, "#2a201b", { pos: [0.25, 0.132, 0.04] }),
      ]),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      {/* 上部の「オフィスグリコ」ミニ看板（content/ui.json から取得） */}
      <CanvasPanel
        width={0.35}
        height={0.075}
        ppm={900}
        position={[0, 0.455, 0.158]}
        fontText={t("office.glico")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#e53946";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffffff";
          ctx.font = `900 ${Math.round(h * 0.56)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(t("office.glico"), w / 2, h * 0.52);
        }}
      />
    </group>
  );
}

/**
 * オフィスの リフレッシュ・福利厚生コーナー一式（カフェ風カウンター＋オフィスグリコ＋
 * エスプレッソマシン＋ウォーターサーバー）。
 * 正面は +z 方向。rotationY={Math.PI} にすると手前の壁から部屋側（-z）を向く。
 */
export function OfficeWelfareCorner({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const counterGeo = useMemo(
    () =>
      merge([
        // あたたかい木目の カフェ風カウンター（幅 1.32m・高さ 0.86m）
        block(1.32, 0.82, 0.46, "#fffaf0", { pos: [-0.22, 0, 0] }),
        box(1.36, 0.05, 0.5, "#e2b274", { pos: [-0.22, 0.845, 0] }),
        // 扉の すきまラインと 木の取っ手
        box(0.015, 0.72, 0.01, "#d9ccb8", { pos: [-0.22, 0.41, 0.233] }),
        box(0.015, 0.72, 0.01, "#d9ccb8", { pos: [-0.66, 0.41, 0.233] }),
        box(0.015, 0.72, 0.01, "#d9ccb8", { pos: [0.22, 0.41, 0.233] }),
        ...[-0.5, -0.06, 0.34].map((x) =>
          box(0.08, 0.02, 0.025, "#c4945a", { pos: [x, 0.68, 0.242] }),
        ),
        // トレーと 砂糖・マドラー入れ（カフェらしい ちょっとした小物）
        box(0.24, 0.018, 0.16, "#b8844c", { pos: [0.26, 0.88, 0.06] }),
        cyl(0.032, 0.06, "#ffffff", { pos: [0.22, 0.915, 0.06] }, 10),
        cyl(0.026, 0.075, "#ffd480", { pos: [0.3, 0.92, 0.06] }, 10),
      ]),
    [],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={counterGeo} material={FLAT} />
      {/* 左側：オフィスグリコ（お菓子引き出し＋100円カエル貯金箱） */}
      <OfficeGlico position={[-0.64, 0.87, -0.02]} />
      {/* 中央：エスプレッソマシン */}
      <EspressoMachine position={[-0.08, 0.87, -0.02]} />
      {/* 右横（床置き）：ウォーターサーバー */}
      <WaterServer position={[0.72, 0, -0.02]} />
    </group>
  );
}
