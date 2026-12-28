import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { artGeometry } from "@/factory/art";
import { Falling } from "@/factory/atmosphere";
import { block, box, cyl, FLAT, merge, paint, ring, shade } from "@/factory/kit";
import type { SurfaceName } from "@/factory/surface-atlas";
import { AR_RUBY } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board, Flash } from "@/stages/life/InariScene";
import { fitRuby } from "@/stages/life/weekend-draw";
import { PanelRows, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { HALO, pool, random, softArt, type Parts } from "@/stages/travel-art/drawing";
import { TreeRays } from "@/stages/travel-art/light";
import { type SunBeam } from "@/stages/travel-art/sun";
import { Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { Crowd } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 東大寺の 大仏殿の 中（週末の 奈良。docs/design/13_週ごとの並び.md §15）。
 * 受付の 板で 大人の お金と「現金だけ」を 読んで はらう → 大仏を 見上げる → 数字の 板で 高さと 年を 読む → 人を 9人 ならべて くらべる。
 * 大仏と 台の 高さ（14.98m・3.05m）は 本物と 同じ 大きさで 作る（docs/research/奈良.md。東大寺の 公式の 数字）。形は 作り物。
 *
 * 台本との 約束:
 *   地点: start  アップ: uketsuke・daibutsu・ita・kuraberu・photo
 *   押せる 物: uketsuke・pay-400・pay-800・pay-card・daibutsu・ita・su-daibutsu・su-dai・su-den・su-nen・photo
 *   演出（fx）: pay・kuraberu（人の 列が 出る）・photo
 */

const WALK: Rect = { minX: -7, maxX: 7, minZ: -4.6, maxZ: 9.2 };
/** 大仏の まん中と、台の 高さ・大仏の 高さ（m）。 */
const BUDDHA_Z = -17;
const BASE_H = 3.05;
const STATUE_H = 14.98;
/** くらべる 人の 数と 1人の 高さ（9人で 大仏と 同じ）。 */
const PEOPLE = 9;
const PERSON_H = STATUE_H / PEOPLE;
const LINE_X = 8.7;
const LINE_Z = -14.5;
/** 受付の 台と、うしろの 板。 */
const DESK: V3 = [-3.3, 0, 2.6];
const PRICE: V3 = [-5.5, 1.55, 2.3];
/** 数字の 板。 */
const ITA: V3 = [4.7, 1.62, -2.6];
const ITA_YAW = -0.42;
const ITA_SIZE: [number, number] = [2.5, 1.7];

const PAYS = [
  { id: "pay-400", yen: 400 },
  { id: "pay-800", yen: 800 },
  { id: "pay-card", yen: 0 },
] as const;

const DESK_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "jacket",
  figure: "m",
  hair: "#6f6c69",
  hairStyle: "shichisan",
  height: 168,
  eyes: "softDroopy",
  coat: "#4a5a78",
  pants: "#33363d",
  bag: false,
  eyebrow: "gentle",
  glassesStyle: "thin",
  glasses: true,
  cheek: "oval",
  wrinkle: true,
  bagStyle: "none",
} as AvatarConfig;

export function DaibutsuScene() {
  useSceneLayout({
    anchors: { start: { pos: [0, 0, 6.6], yaw: Math.PI } },
    walk: [WALK],
    blocks: [
      { minX: PRICE[0] - 1.1, maxX: DESK[0] + 1.2, minZ: DESK[2] - 1.4, maxZ: DESK[2] + 0.4 },
      { minX: ITA[0] - 1.3, maxX: ITA[0] + 1.3, minZ: ITA[2] - 0.7, maxZ: ITA[2] + 0.6 },
    ],
    shots: {
      uketsuke: { pos: [-4.1, 1.8, 5.7], look: [-4.3, 0.95, 2.4], fov: 52 },
      daibutsu: { pos: [0, 1.3, 4.6], look: [0, 9.3, BUDDHA_Z], fov: 62 },
      ita: {
        pos: [ITA[0] + Math.sin(ITA_YAW) * 2.7, 1.45, ITA[2] + Math.cos(ITA_YAW) * 2.7],
        look: [ITA[0], 1.19, ITA[2]],
        fov: 48,
      },
      kuraberu: { pos: [3.4, 6.4, 7.6], look: [3.6, 9.4, BUDDHA_Z], fov: 60 },
      // 自分の 前から。うしろに 大仏が 入る
      photo: { pos: [0.5, 0.3, 2.6], look: [0, 3.7, -12], fov: 74 },
    },
    camera: { mode: "follow", distance: 4.6, height: 1.7 },
    bounds: { minX: -9, maxX: 9, minZ: -8, maxZ: 11, maxY: 6 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const [line, setLine] = useState(false);
  // 写真には 人の 列を 入れない（大仏だけを うしろに 入れる）
  const photo = usePlay((p) => p.focus === "photo");

  useEffect(
    () =>
      onFx((id) => {
        if (id === "pay") playSfx("coin");
        if (id === "kuraberu") {
          playSfx("found");
          setLine(true);
        }
        if (id === "photo") {
          player.yaw = 0;
          playSfx("shutter");
        }
      }),
    [],
  );

  const hall = useMemo(() => hallGeometry(), []);
  const statue = useMemo(() => buddhaGeometry(), []);
  const halo = useMemo(() => haloGeometry(), []);
  const desk = useMemo(() => deskGeometry(), []);
  const people = useMemo(() => peopleGeometry(), []);
  const glow = useMemo(() => glowGeometry(), []);
  useEffect(
    () => () => {
      for (const g of [hall, statue, halo, desk, people, glow]) g.dispose();
    },
    [hall, statue, halo, desk, people, glow],
  );

  return (
    <>
      {/* しずかな 中に、右の 高い まどから 日が さす。日の 当たらない 所は すこし すずしい */}
      <hemisphereLight args={["#efe6f2", "#c2905f", 1.62]} />
      <directionalLight position={[3.5, 13, 2]} intensity={2.9} color="#ffdfa6" />
      <ambientLight intensity={0.34} color="#fff0e4" />
      {/* 台の 前の ろうそく */}
      <pointLight position={[0, 1.9, -6.0]} intensity={16} distance={13} color="#ffb765" />
      {/* 大仏の 顔と 胸を 下から やわらかく てらす */}
      <pointLight position={[3.4, 8, -4.6]} intensity={330} distance={36} color="#ffe0a6" />
      <pointLight position={[-7, 13, -8]} intensity={90} distance={26} color="#ffd9a0" />
      <color attach="background" args={["#4a3a30"]} />
      <fog attach="fog" args={["#e8c794", 18, 130]} />
      <mesh geometry={hall} material={FLAT} raycast={() => null} />
      <Surface draw={paintFloor} extent={[-14, -10, 14, 10.5]} y={0.01} gloss="wood" />
      <WalkSurface size={[15, 15]} center={[0, 2.2]} />
      {/* 高い まどから さす 光と、ろうそく・灯ろうの 丸い 明かり */}
      <TreeRays beams={BEAMS} sun={SUN} top={11.6} color="#ffe3a8" strength={1.3} window />
      <Falling kind="dust" center={[3.4, 0.4, -7]} box={[11, 8, 12]} count={90} opacity={0.9} />
      <mesh geometry={glow} material={softArt(true, 0.95)} raycast={() => null} renderOrder={96} />

      {/* 大仏 */}
      <mesh geometry={halo} material={FLAT} position={[0, BASE_H, BUDDHA_Z]} raycast={() => null} />
      <Interactable
        id="daibutsu"
        approach={[0, -3.4]}
        marker={[0, 3.4, -9.5]}
        disabled={!on("daibutsu")}
      >
        <mesh geometry={statue} material={FLAT} position={[0, BASE_H, BUDDHA_Z]} />
      </Interactable>

      {/* 受付（ねだんの 板・お金の 出し方 3つ） */}
      <Interactable
        id="uketsuke"
        approach={[DESK[0] - 0.4, DESK[2] + 1.4]}
        marker={[PRICE[0], 2.65, PRICE[2]]}
        disabled={!on("uketsuke")}
      >
        <mesh geometry={desk} material={FLAT} position={DESK} />
        <TextPanel
          position={PRICE}
          size={[2.0, 1.4]}
          bright
          bg="#f8ecd6"
          title={t("nara.ryokin.title")}
          titleH={0.23}
          head="#6b4a2f"
          lines={[
            { text: t("nara.ryokin.otona"), right: t("nara.yen800") },
            { text: t("nara.ryokin.kodomo"), right: t("nara.yen400") },
            { text: t("nara.ryokin.genkin"), color: "#b3372a", k: 0.85 },
          ]}
        />
      </Interactable>
      <Board
        position={[DESK[0], 0.42, DESK[2] + 0.42]}
        size={[1.3, 0.34]}
        text={t("nara.sign.uketsuke")}
        bg="#6b4a2f"
        fg="#ffffff"
      />
      <WordSpot
        word="genkin"
        position={[PRICE[0] - 0.55, 1.17, PRICE[2] + 0.03]}
        size={[0.55, 0.26]}
        marker={[PRICE[0] + 1.15, 1.17, PRICE[2]]}
      />
      <group position={[DESK[0], 0.55, DESK[2] - 0.72]}>
        <Chibi config={DESK_LOOK} motion={on("uketsuke") ? "wave" : "idle"} />
      </group>
      {PAYS.map((p, i) => (
        <PayCard key={p.id} {...p} x={DESK[0] - 0.68 + i * 0.68} enabled={on("pay-800")} />
      ))}

      {/* 数字の 板 */}
      <Interactable
        id="ita"
        approach={[ITA[0] + Math.sin(ITA_YAW) * 1.7, ITA[2] + Math.cos(ITA_YAW) * 1.7]}
        marker={[ITA[0], 2.75, ITA[2]]}
        disabled={!on("ita")}
      >
        <TextPanel
          position={ITA}
          rotationY={ITA_YAW}
          size={ITA_SIZE}
          bright
          bg="#f8ecd6"
          title={t("nara.ita.title")}
          titleH={0.2}
          head="#6b4a2f"
          lines={[
            { text: t("nara.ita.dai"), right: "3.05m" },
            { text: t("nara.ita.daibutsu"), right: "14.98m" },
            { text: t("nara.ita.den"), right: "48.742m" },
            { text: t("nara.ita.nen"), right: t("nara.y752") },
          ]}
        />
      </Interactable>
      <PanelRows
        ids={["su-dai", "su-daibutsu", "su-den", "su-nen"]}
        enabled={on("su-daibutsu") || on("su-nen")}
        position={ITA}
        rotationY={ITA_YAW}
        size={ITA_SIZE}
        titleH={0.2}
      />
      <WordSpot
        word="takasa"
        position={[ITA[0] - 0.4, ITA[1] + 0.68, ITA[2] + 0.2]}
        size={[0.9, 0.28]}
        rotationY={ITA_YAW}
      />

      {/* 人の 列（9人で 大仏と 同じ 高さ） */}
      {line && !photo && (
        <>
          <mesh
            geometry={people}
            material={FLAT}
            position={[LINE_X, 0, LINE_Z]}
            raycast={() => null}
          />
          <TextPanel
            position={[LINE_X - 1.6, BASE_H + STATUE_H + 1.3, LINE_Z]}
            size={[7.4, 1.9]}
            lines={[{ text: `${t("nara.kuraberu")} ＝ 14.98m`, k: 4 }]}
            post={false}
            center
            bg="#22405c"
            ink="#ffffff"
          />
        </>
      )}

      {/* 写真を 撮る 所 */}
      {on("photo") && (
        <Interactable id="photo" approach={[0, -1.6]} marker={[0, 1.2, -1.6]}>
          <mesh position={[0, 0.03, -1.6]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.5, 24]} />
            <meshBasicMaterial color="#9ad8ff" transparent opacity={0.75} />
          </mesh>
        </Interactable>
      )}

      <Crowd
        people={[
          { pos: [-3.2, 0, -3.6], yaw: Math.PI, casual: true, holding: null },
          { pos: [6.2, 0, 1.4], yaw: 3.7, casual: true, holding: null },
          { pos: [-4.0, 0, -3.9], yaw: Math.PI, casual: true, holding: "phone" },
        ]}
      />
      <Flash />
      <Ready />
    </>
  );
}

/** 受付の 台の 上の お金（400円・800円）と カード。 */
function PayCard({
  id,
  yen,
  x,
  enabled,
}: {
  id: string;
  yen: number;
  x: number;
  enabled: boolean;
}) {
  const label = yen
    ? `${t("nara.pay.cash")} ${t(yen === 800 ? "nara.yen800" : "nara.yen400")}`
    : t("nara.pay.card");
  const pos: V3 = [x, 0.98, DESK[2] + 0.1];
  return (
    <Interactable id={id} marker={[x, 1.42, pos[2]]} disabled={!enabled}>
      <group position={pos} rotation={[-0.72, 0, 0]}>
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[0.6, 0.44, 0.03]} />
          <meshStandardMaterial color={yen ? "#8a6a4c" : "#39465e"} />
        </mesh>
        <CanvasPanel
          width={0.56}
          height={0.4}
          ppm={800}
          fontText={label}
          draw={(ctx, w, h) => {
            ctx.fillStyle = yen ? "#fff8ea" : "#2f5f9e";
            ctx.fillRect(0, 0, w, h);
            const ink = yen ? "#2a2523" : "#ffffff";
            fitRuby(ctx, label, w / 2, h * 0.42, w * 0.9, {
              size: h * 0.24,
              color: ink,
              rubyColor: yen ? "#0a6bd6" : AR_RUBY,
              align: "center",
            });
            if (!yen) {
              ctx.fillStyle = "#e6c35a";
              ctx.fillRect(w * 0.12, h * 0.58, w * 0.16, h * 0.2);
              ctx.fillStyle = "rgba(255,255,255,0.7)";
              ctx.fillRect(w * 0.36, h * 0.66, w * 0.5, h * 0.06);
              return;
            }
            // 500円は 金色、100円は 銀色
            const coins = yen === 800 ? [500, 100, 100, 100] : [100, 100, 100, 100];
            coins.forEach((c, i) => {
              const cx = w * (0.17 + i * 0.22);
              const r = c === 500 ? h * 0.17 : h * 0.14;
              ctx.fillStyle = c === 500 ? "#d9b65a" : "#c3c9d2";
              ctx.beginPath();
              ctx.arc(cx, h * 0.73, r, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = "#3a3a3a";
              ctx.font = `800 ${h * 0.11}px sans-serif`;
              ctx.textAlign = "center";
              ctx.fillText(String(c), cx, h * 0.77);
              ctx.textAlign = "left";
            });
          }}
        />
      </group>
    </Interactable>
  );
}

// ── 形 ─────────────────────────────

const WOOD = "#8a5836";
const WOOD_DARK = "#66402a";
/** 青銅（少し 緑。古い 銅の 色）。 */
const BRONZE = "#a39f6e";
const BRONZE_LIGHT = "#c2b988";
const BRONZE_DARK = "#6b6a4e";
const HAIR = "#4f6063";
const GOLD = "#f2c552";
/** 色ごとの 模様（青銅と 金は 金属の むら）。 */
const SKIN: Record<string, SurfaceName> = {
  [BRONZE]: "metal",
  [BRONZE_LIGHT]: "metal",
  [GOLD]: "metal",
};

/** まるい かたまり（なめらかな だ円）。 */
function ball(
  pos: V3,
  size: V3,
  color: string,
  rot: V3 = [0, 0, 0],
  seg: [number, number] = [28, 18],
): THREE.BufferGeometry {
  return paint(new THREE.SphereGeometry(1, seg[0], seg[1]), color, SKIN[color], "y")
    .scale(...size)
    .rotateX(rot[0])
    .rotateY(rot[1])
    .rotateZ(rot[2])
    .translate(...pos);
}

/** 2つの 点を つなぐ 太い 腕。 */
function limb(a: V3, z: V3, r0: number, r1: number, color: string): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...z);
  const dir = to.clone().sub(from);
  const g = paint(new THREE.CylinderGeometry(r1, r0, dir.length(), 18), color, SKIN[color], "y");
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
  const mid = from.add(to).multiplyScalar(0.5);
  return g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
}

/** はすの 花びら（下は 丸く、上は とがる。先は 少し 外へ そる）。大きさは 1。 */
function petal(color: string): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 12, 10);
  const at = g.getAttribute("position");
  for (let i = 0; i < at.count; i += 1) {
    const y = at.getY(i);
    if (y <= 0) continue;
    const k = Math.sqrt(1 - Math.min(1, y) * 0.999);
    at.setXYZ(i, at.getX(i) * k, y * 1.12, at.getZ(i) * k + y * y * 0.5);
  }
  g.computeVertexNormals();
  return paint(g, color, "metal", "y");
}

/** 大仏（すわった 形。高さ 14.98m。原点は 台の 上の まん中）と 台（下へ 3.05m）。 */
function buddhaGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    // 台: 石の 段と、はすの 花びら（2だん）
    block(18.4, 0.7, 14.4, "#b3aa9a", { pos: [0, -BASE_H, 0.4], surf: "stone" }),
    cyl(7.5, 1.0, "#5d6751", { pos: [0, -BASE_H + 1.2, 0] }, 36),
    cyl(6.4, 1.4, "#6a755d", { pos: [0, -0.7, 0] }, 36),
  ];
  for (let row = 0; row < 2; row += 1)
    for (let i = 0; i < 20; i += 1) {
      const a = ((i + row * 0.5) / 20) * Math.PI * 2;
      const r = row ? 6.5 : 7.1;
      // 外がわの 花びらと、その 上に かさねる 小さい もり上がり（ふちが 線に 見える）
      for (const k of [1, 0.76])
        p.push(
          petal(k === 1 ? (row ? "#747b60" : "#676c54") : row ? BRONZE_LIGHT : BRONZE)
            .scale(1.12 * k, 1.02 * k, 0.34)
            .rotateX(row ? 0.35 : 0.6)
            .rotateY(a)
            .translate(
              Math.sin(a) * (r + (1 - k) * 0.55),
              row ? -0.62 : -1.55,
              Math.cos(a) * (r + (1 - k) * 0.55),
            ),
        );
    }
  // 足（組んだ ひざ）と 衣の ひだ
  p.push(ball([-3.5, 1.35, 1.3], [3.0, 1.3, 2.7], BRONZE, [0, 0.35, 0.06]));
  p.push(ball([3.5, 1.35, 1.3], [3.0, 1.3, 2.7], BRONZE, [0, -0.35, -0.06]));
  p.push(ball([0, 1.1, 2.4], [3.9, 1.0, 2.1], BRONZE_LIGHT));
  p.push(ball([-1.2, 1.9, 3.1], [1.9, 0.5, 0.9], BRONZE_LIGHT, [0, 0.3, 0]));
  for (let i = 0; i < 5; i += 1)
    p.push(
      ring(
        2.0 + i * 0.36,
        0.09,
        BRONZE_DARK,
        { pos: [0, 2.5 - i * 0.28, 2.0 + i * 0.44], rot: [1.15, 0, 0] },
        36,
      ),
    );
  // 体・肩・胸
  p.push(ball([0, 4.9, -0.2], [3.35, 4.3, 2.35], BRONZE));
  p.push(ball([0, 7.75, -0.3], [4.25, 1.75, 2.0], BRONZE));
  p.push(ball([0.25, 7.0, 0.95], [1.9, 2.1, 1.25], BRONZE_LIGHT, [0.05, 0, 0.12]));
  // 衣の えり（左の 肩から ななめ）
  for (let i = 0; i < 4; i += 1)
    p.push(
      ring(
        2.75 + i * 0.3,
        0.12,
        BRONZE_DARK,
        { pos: [0.55 + i * 0.13, 6.15 - i * 0.34, 0.62], rot: [-0.18, 0, -0.42] },
        40,
      ),
    );
  // 右の 腕（手の ひらを 前へ 向ける）
  p.push(limb([-3.7, 7.7, -0.2], [-4.55, 4.5, 1.0], 1.15, 1.02, BRONZE));
  p.push(ball([-4.55, 4.45, 1.0], [1.08, 1.05, 1.08], BRONZE));
  p.push(limb([-4.55, 4.5, 1.1], [-3.35, 5.7, 3.7], 0.95, 0.6, BRONZE));
  p.push(ball([-3.25, 6.35, 3.95], [0.72, 0.8, 0.26], BRONZE_LIGHT, [-0.12, 0, 0]));
  for (let i = 0; i < 4; i += 1)
    p.push(
      limb(
        [-3.7 + i * 0.3, 6.9, 3.88],
        [-3.76 + i * 0.32, 8.0 - Math.abs(i - 1.4) * 0.16, 3.72],
        0.17,
        0.13,
        BRONZE_LIGHT,
      ),
    );
  p.push(limb([-2.72, 6.2, 4.0], [-2.3, 7.0, 4.05], 0.2, 0.14, BRONZE_LIGHT));
  // 左の 腕（ひざの 上で 手の ひらを 上へ 向ける）
  p.push(limb([3.7, 7.7, -0.2], [4.75, 4.4, 0.8], 1.15, 1.02, BRONZE));
  p.push(ball([4.75, 4.35, 0.8], [1.08, 1.05, 1.08], BRONZE));
  p.push(limb([4.75, 4.4, 0.9], [3.75, 3.1, 3.3], 0.95, 0.6, BRONZE));
  p.push(ball([3.45, 2.85, 4.1], [0.8, 0.26, 0.95], BRONZE_LIGHT, [0.1, 0, 0]));
  for (let i = 0; i < 4; i += 1)
    p.push(
      limb(
        [2.98 + i * 0.3, 2.86, 4.8],
        [2.95 + i * 0.32, 2.98, 5.9 - Math.abs(i - 1.4) * 0.14],
        0.16,
        0.12,
        BRONZE_LIGHT,
      ),
    );
  // 首（3本の 線）
  p.push(cyl(1.22, 1.7, BRONZE_LIGHT, { pos: [0, 9.6, 0] }, 24));
  for (let i = 0; i < 3; i += 1)
    p.push(
      ring(1.24, 0.06, BRONZE_DARK, { pos: [0, 9.2 + i * 0.32, 0], rot: [Math.PI / 2, 0, 0] }, 28),
    );
  // 顔・耳
  p.push(ball([0, 11.75, 0.12], [1.92, 2.1, 1.92], BRONZE_LIGHT, [0, 0, 0], [36, 26]));
  for (const s of [-1, 1]) {
    p.push(ball([s * 1.98, 11.45, -0.05], [0.24, 1.05, 0.48], BRONZE));
    // 半分 とじた 目・まゆ
    p.push(ball([s * 0.74, 11.86, 1.76], [0.5, 0.2, 0.26], "#a5b092", [0, s * 0.36, 0]));
    p.push(ball([s * 0.74, 11.73, 1.93], [0.45, 0.045, 0.12], "#3f3a31", [0, s * 0.36, s * 0.05]));
    p.push(ball([s * 0.76, 12.3, 1.77], [0.58, 0.05, 0.14], "#5c6650", [0, s * 0.38, s * -0.16]));
  }
  p.push(ball([0, 11.45, 2.02], [0.22, 0.52, 0.24], BRONZE_LIGHT));
  p.push(ball([0, 11.08, 2.06], [0.33, 0.16, 0.2], BRONZE_LIGHT));
  p.push(ball([0, 10.62, 1.86], [0.47, 0.08, 0.16], "#6d6f58"));
  p.push(ball([0, 10.48, 1.82], [0.38, 0.09, 0.16], "#828b6e"));
  p.push(ball([0, 12.52, 2.0], [0.13, 0.13, 0.1], GOLD));
  // 頭の 小さい まるい かみ（らほつ）
  p.push(ball([0, 12.65, -0.3], [2.08, 1.62, 1.98], HAIR, [-0.12, 0, 0]));
  p.push(ball([0, 14.1, -0.35], [1.1, 0.86, 1.1], HAIR));
  const curl = (x: number, y: number, z: number, r: number) =>
    p.push(paint(new THREE.IcosahedronGeometry(r, 0), "#5e7174").translate(x, y, z));
  for (let row = 0; row < 8; row += 1) {
    const phi = 0.42 + row * 0.155;
    const n = Math.round(9 + row * 3.4);
    for (let i = 0; i < n; i += 1) {
      const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
      const x = Math.sin(phi) * Math.sin(a) * 2.08;
      const y = 12.65 + Math.cos(phi) * 1.62;
      const z = -0.3 + Math.sin(phi) * Math.cos(a) * 1.98;
      if (z > 0.9 && y < 12.95) continue;
      curl(x, y, z, 0.2);
    }
  }
  for (let row = 0; row < 4; row += 1)
    for (let i = 0; i < 5 + row * 4; i += 1) {
      const phi = 0.2 + row * 0.36;
      const a = (i / (5 + row * 4)) * Math.PI * 2;
      curl(
        Math.sin(phi) * Math.sin(a) * 1.08,
        14.1 + Math.cos(phi) * 0.8,
        -0.35 + Math.sin(phi) * Math.cos(a) * 1.08,
        0.15,
      );
    }
  return merge(p);
}

/** うしろの 金色の 光の 輪（小さい 仏の 形は まるい かざりに した）。 */
function haloGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    paint(new THREE.CylinderGeometry(7.6, 7.6, 0.3, 48), "#dca640", "metal")
      .rotateX(Math.PI / 2)
      .translate(0, 8.4, -3.4),
    ring(7.6, 0.42, GOLD, { pos: [0, 8.4, -3.2] }, 56),
    ring(5.2, 0.2, "#eccd7c", { pos: [0, 8.4, -3.15] }, 48),
  ];
  for (let i = 0; i < 32; i += 1) {
    const a = (i / 32) * Math.PI * 2;
    p.push(
      box(0.12, 2.2, 0.1, "#eccd7c", {
        pos: [Math.sin(a) * 6.4, 8.4 + Math.cos(a) * 6.4, -3.12],
        rot: [0, 0, -a],
      }),
    );
  }
  for (let i = -5; i <= 5; i += 1) {
    const a = i * 0.37;
    p.push(
      ball(
        [Math.sin(a) * 7.7, 8.4 + Math.cos(a) * 7.7, -2.9],
        [0.62, 0.62, 0.3],
        "#f0d58a",
        [0, 0, 0],
        [16, 10],
      ),
    );
  }
  return merge(p);
}

/** 格子の まどの まん中（z）・ろうそくの x・つり灯ろうの 場所。 */
const WINDOWS = [-15.2, -6.6, 1.9];
const CANDLES = [-1.3, -0.95, 0.95, 1.3];
const LANTERNS: V3[] = [
  [-7.4, 6.4, -6.2],
  [7.4, 6.4, -6.2],
];

/** 五つの 色の 布（たてに 5本。すそは 少し ゆれた 形）。 */
function banner(x: number, y: number, z: number): Parts {
  const p: Parts = [cyl(0.05, 2.2, GOLD, { pos: [x, y, z], rot: [0, 0, Math.PI / 2] }, 8)];
  ["#3f9a6b", "#f2c04a", "#d94f3d", "#fff8ea", "#7a62ac"].forEach((c, i) => {
    const g = new THREE.PlaneGeometry(0.4, 5.6, 2, 14);
    const at = g.getAttribute("position");
    for (let k = 0; k < at.count; k += 1) {
      const [u, v] = [at.getX(k), at.getY(k)];
      at.setZ(k, 0.05 * Math.sin(v * 1.6 + i * 0.7) + 0.04 * Math.sin((u + i * 0.4) * 7));
    }
    g.computeVertexNormals();
    p.push(paint(g, c, "fabric").translate(x + (i - 2) * 0.4, y - 2.8, z));
  });
  return p;
}

/** 右の 高い まどから さす 光の 向きと、床に 当たる 所 [x, z, はば]（数字の 板と 受付の 前には かけない）。 */
const SUN = [12.8, 11.6, -1] as const;
const BEAMS: readonly SunBeam[] = [
  [2.5, 3.5, 2.3],
  [1.7, -4.6, 2.3],
  [2.7, -6.2, 3.0],
  [0.5, -6.9, 1.8],
  [2.9, -10.4, 3.4],
  [1.4, -13.6, 3.4],
];

/** ろうそくと つり灯ろうの まわりの 丸い 明かり。 */
function glowGeometry(): THREE.BufferGeometry {
  return artGeometry(
    [
      ...CANDLES.map((x) => ({
        at: [x, 1.44, -6.9] as V3,
        size: [0.8, 0.8] as [number, number],
        cell: HALO,
      })),
      ...LANTERNS.map(([x, y, z]) => ({
        at: [x, y + 0.05, z + 0.5] as V3,
        size: [3, 3] as [number, number],
        cell: HALO,
      })),
    ],
    [4, 2],
  );
}

/** 大仏殿の 中（木の 床・太い 柱・はり・かべ・入口の 明るい 戸）。 */
function hallGeometry(): THREE.BufferGeometry {
  const wall = "#eaddc3";
  const p: Parts = [
    box(30, 0.1, 40, "#8a6040", { pos: [0, -0.06, -8] }),
    // おくと 横の かべ（しっくいと 木の 線）
    box(30, 24, 0.2, wall, { pos: [0, 12, -27] }),
    box(0.2, 24, 40, wall, { pos: [-15, 12, -8] }),
    box(0.2, 24, 40, wall, { pos: [15, 12, -8] }),
    box(30, 24, 0.2, wall, { pos: [0, 12, 11.4] }),
    box(30, 0.3, 40, "#7a4e34", { pos: [0, 23.6, -8] }),
  ];
  for (const x of [-12, -6, 0, 6, 12])
    p.push(box(0.5, 24, 0.3, WOOD_DARK, { pos: [x, 12, -26.8] }));
  for (const y of [0.3, 4.4, 9, 14, 19]) {
    p.push(box(30, 0.6, 0.3, WOOD_DARK, { pos: [0, y, -26.75] }));
    for (const s of [-1, 1]) p.push(box(0.3, 0.5, 40, WOOD_DARK, { pos: [s * 14.8, y, -8] }));
  }
  // 横の かべの たての 木と、木の 格子の まど（むこうは 明るい）
  for (const s of [-1, 1]) {
    for (const z of [-22, -17.5, -13, -8.7, -4.5, -0.2, 4, 8])
      p.push(box(0.3, 23, 0.42, WOOD_DARK, { pos: [s * 14.8, 11.5, z] }));
    for (const z of WINDOWS)
      for (const [y, h] of [
        [6.7, 3.3],
        [11.5, 3.5],
      ] as const) {
        p.push(
          box(0.06, h, 3.3, "#fff3cf", { pos: [s * 14.86, y, z], round: 0, surf: null }),
          box(0.2, 0.2, 3.7, WOOD, { pos: [s * 14.75, y + h / 2, z], round: 0 }),
          box(0.2, 0.2, 3.7, WOOD, { pos: [s * 14.75, y - h / 2, z], round: 0 }),
        );
        for (let k = -5; k <= 5; k += 1)
          p.push(box(0.12, h, 0.13, WOOD, { pos: [s * 14.76, y, z + k * 0.32], round: 0 }));
      }
  }
  // 太い 柱（細い 木を よせて、鉄の 輪で しめて ある）と、上の 組み木
  for (const x of [-11.4, 11.4])
    for (const z of [-22, -13, -4.5, 4]) {
      p.push(paint(new THREE.CylinderGeometry(0.82, 0.88, 23.6, 24), WOOD).translate(x, 11.8, z));
      for (let k = 0; k < 14; k += 1) {
        const a = (k / 14) * Math.PI * 2;
        p.push(
          paint(new THREE.PlaneGeometry(0.035, 21), shade(WOOD, 0.72))
            .rotateY(a)
            .translate(x + Math.sin(a) * 0.885, 10.5, z + Math.cos(a) * 0.885),
        );
      }
      p.push(cyl(1.2, 0.36, "#b3aa9a", { pos: [x, 0.18, z], surf: "stone" }, 20));
      p.push(cyl(1.05, 0.2, "#c2b9a9", { pos: [x, 0.44, z], surf: "stone" }, 20));
      for (const y of [2.2, 5.6, 9, 12.4])
        p.push(cyl(0.92, 0.2, "#5a5450", { pos: [x, y, z], surf: "metal" }, 20));
      for (let k = 0; k < 3; k += 1) {
        const [y, l] = [18.9 + k * 1.15, 2.6 + k * 1.3];
        p.push(
          box(l, 0.5, 0.5, WOOD, { pos: [x, y, z] }),
          box(0.5, 0.5, l, WOOD, { pos: [x, y, z] }),
        );
        for (const e of [-1, 1])
          p.push(
            box(0.72, 0.46, 0.72, "#a87046", { pos: [x + (e * (l - 0.6)) / 2, y + 0.5, z] }),
            box(0.72, 0.46, 0.72, "#a87046", { pos: [x, y + 0.5, z + (e * (l - 0.6)) / 2] }),
          );
      }
    }
  // はり と 格子の 天井
  for (let z = -25; z <= 11; z += 3) p.push(box(30, 0.5, 0.45, WOOD_DARK, { pos: [0, 23.1, z] }));
  for (let x = -12; x <= 12; x += 3) p.push(box(0.4, 0.4, 40, WOOD_DARK, { pos: [x, 23.0, -8] }));
  // 柱の 前に さがる 五つの 色の 布
  for (const s of [-1, 1]) for (const z of [-4.5, -13]) p.push(...banner(s * 11.4, 10.4, z + 1.12));
  // 前の 低い さく（大仏の 前へ 入らない）
  for (let x = -9.5; x <= 9.5; x += 1.9)
    p.push(cyl(0.09, 1.0, WOOD_DARK, { pos: [x, 0.5, -5.6] }, 10));
  p.push(box(19.2, 0.1, 0.12, WOOD, { pos: [0, 0.95, -5.6] }));
  p.push(box(19.2, 0.08, 0.1, WOOD, { pos: [0, 0.5, -5.6] }));
  // 花と あかり（台の 前）
  for (const s of [-1, 1]) {
    p.push(cyl(0.5, 1.5, "#a8863f", { pos: [s * 4.2, 0.75, -7.3] }, 14));
    // 金色の はすの 花（花びら 2だん）
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 7) * Math.PI * 2 + (i > 6 ? 0.45 : 0);
      const inner = i > 6;
      p.push(
        ball([0, 0.62, 0], [0.2, 0.62, 0.07], inner ? "#e6c566" : "#cfa94c", [0, 0, 0], [10, 8])
          .rotateX(inner ? 0.3 : 0.72)
          .rotateY(a)
          .translate(s * 4.2, 1.45, -7.3),
      );
    }
  }
  p.push(block(3.2, 0.95, 0.9, "#7d2f24", { pos: [0, 0, -7.2] }));
  p.push(block(3.36, 0.09, 1.02, GOLD, { pos: [0, 0.93, -7.2], surf: "metal" }));
  // 台の 前に かける 布の 金の もよう
  for (let i = -3; i <= 3; i += 1)
    p.push(
      cyl(0.13, 0.03, GOLD, { pos: [i * 0.44, 0.5, -6.74], rot: [Math.PI / 2, 0, 0] }, 14),
      cyl(0.06, 0.04, "#7d2f24", { pos: [i * 0.44, 0.5, -6.735], rot: [Math.PI / 2, 0, 0] }, 10),
    );
  // ろうそく
  for (const x of CANDLES) {
    p.push(cyl(0.13, 0.05, GOLD, { pos: [x, 1.05, -6.98] }, 14));
    p.push(cyl(0.05, 0.3, "#fff6e4", { pos: [x, 1.22, -6.98] }, 10));
    p.push(ball([x, 1.44, -6.98], [0.035, 0.075, 0.035], "#ffb648", [0, 0, 0], [8, 6]));
  }
  // つり灯ろう（金色の 六角の 形・中が 明るい）
  for (const [x, y, z] of LANTERNS) {
    p.push(cyl(0.025, 23 - y, "#5a5450", { pos: [x, (23 + y) / 2, z] }, 6));
    p.push(
      paint(new THREE.CylinderGeometry(0.1, 0.62, 0.36, 6), GOLD, "metal").translate(x, y + 0.6, z),
    );
    p.push(cyl(0.36, 0.72, "#ffe6a6", { pos: [x, y + 0.06, z] }, 6));
    p.push(cyl(0.46, 0.1, GOLD, { pos: [x, y - 0.34, z] }, 6));
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      p.push(
        box(0.05, 0.78, 0.05, "#b98a34", {
          pos: [x + Math.sin(a) * 0.38, y + 0.06, z + Math.cos(a) * 0.38],
          round: 0,
        }),
      );
    }
  }
  p.push(cyl(0.48, 0.6, "#a8863f", { pos: [0, 1.25, -7.2] }, 18));
  // 入口（うしろ。外の 光）
  p.push(box(6.4, 5.4, 0.1, "#fff6da", { pos: [0, 2.7, 11.25] }));
  for (const x of [-3.4, 3.4]) p.push(cyl(0.5, 7, WOOD, { pos: [x, 3.5, 11.1] }, 16));
  p.push(box(8, 0.7, 0.6, WOOD_DARK, { pos: [0, 5.8, 11.1] }));
  return merge(p);
}

/** 受付の 台。原点は 台の 中心の 地面。 */
function deskGeometry(): THREE.BufferGeometry {
  return merge([
    block(2.2, 0.72, 0.8, WOOD, { pos: [0, 0, 0] }),
    box(2.34, 0.07, 0.92, "#9a7250", { pos: [0, 0.75, 0] }),
    // 受付の 人が 立つ 台（ちびキャラの 顔が 台の 上に 出る）
    block(1.2, 0.55, 0.7, WOOD_DARK, { pos: [0, 0, -0.75] }),
  ]);
}

/** 9人の 人の 列（下から 上へ。1人 = 大仏の 高さの 9分の1）。原点は 地面。 */
function peopleGeometry(): THREE.BufferGeometry {
  const colors = ["#e8765c", "#f0b44c", "#6fb56a", "#4f9ad0", "#a07fd0"];
  const p: Parts = [block(2.0, BASE_H, 1.6, "#a49c8d", { pos: [0, 0, 0] })];
  for (let i = 0; i < PEOPLE; i += 1) {
    const y = BASE_H + i * PERSON_H;
    const k = PERSON_H / 1.66;
    const c = colors[i % colors.length]!;
    const skin = i % 2 ? "#e6b894" : "#f3cfb2";
    for (const s of [-1, 1]) {
      p.push(cyl(0.1 * k, 0.72 * k, "#4b5a78", { pos: [s * 0.13 * k, y + 0.36 * k, 0] }, 10));
      p.push(
        cyl(
          0.075 * k,
          0.6 * k,
          c,
          { pos: [s * 0.34 * k, y + 1.0 * k, 0], rot: [0, 0, s * 0.18] },
          10,
        ),
      );
    }
    p.push(cyl(0.27 * k, 0.6 * k, c, { pos: [0, y + 1.0 * k, 0] }, 14));
    p.push(ball([0, y + 1.45 * k, 0], [0.2 * k, 0.21 * k, 0.2 * k], skin, [0, 0, 0], [14, 10]));
    p.push(
      ball(
        [0, y + 1.5 * k, -0.03],
        [0.215 * k, 0.16 * k, 0.21 * k],
        "#3a2a22",
        [0, 0, 0],
        [14, 10],
      ),
    );
  }
  // 高さの 線（はじめと おわり）
  for (const y of [BASE_H, BASE_H + STATUE_H])
    p.push(box(9.5, 0.09, 0.09, "#ff7a59", { pos: [-3.6, y, 0.9] }));
  return merge(p);
}

/** 木の 床の 板（はば 30cm・継ぎ目は ずらす）・柱と 台の かげ・まどと 入口からの 光。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  const rnd = random(752);
  const tones = ["#bb7c4c", "#b07243", "#c58957", "#a86a3e", "#b87f50"];
  ctx.fillStyle = "#7c5234";
  ctx.fillRect(-14, -10, 28, 20.5);
  for (let x = -14, i = 0; x < 14; x += 0.32, i += 1)
    for (let z = -10 - rnd() * 3; z < 10.5;) {
      const l = 2.6 + rnd() * 1.8;
      ctx.fillStyle = tones[Math.floor(rnd() * 5)]!;
      ctx.fillRect(x + 0.012, z + 0.012, 0.296, l - 0.024);
      // 木目
      ctx.strokeStyle = "#8c5d3a50";
      ctx.lineWidth = 0.014;
      for (let k = 0; k < 3; k += 1) {
        const u = x + 0.05 + rnd() * 0.22;
        ctx.beginPath();
        ctx.moveTo(u, z + 0.1);
        ctx.quadraticCurveTo(u + (rnd() - 0.5) * 0.07, z + l / 2, u, z + l - 0.1);
        ctx.stroke();
      }
      z += l;
    }
  // 人が 歩いて つやが 出た 所と、まどからの 光
  pool(ctx, 0, 2, 3.4, 9, "#ffdca030");
  // 入口の 戸から まっすぐ のびる 外の 光（大仏への 道に なる。ふちは やわらかい）
  for (let i = 0; i < 7; i += 1) {
    const g = ctx.createLinearGradient(0, 10.5, 0, -1.5 + i * 0.35);
    g.addColorStop(0, "rgba(255,234,190,0.13)");
    g.addColorStop(1, "rgba(255,232,180,0)");
    ctx.fillStyle = g;
    const e = i * 0.17;
    ctx.beginPath();
    ctx.moveTo(-3.6 + e, 10.5);
    ctx.lineTo(3.6 - e, 10.5);
    ctx.lineTo(2.7 - e, -1.5);
    ctx.lineTo(-2.7 + e, -1.5);
    ctx.fill();
  }
  // みがいた 床に うつる、台の 金色と ろうそくの 明かり
  pool(ctx, 0, -4.6, 3.6, 2.6, "#ffc76a80");
  pool(ctx, 0, -1.2, 1.7, 5.4, "#ffd28a48");
  for (const s of [-1, 1]) pool(ctx, s * 11, 3, 5, 9, "#5a301c48");
  // つり灯ろうの 明かりが 床に 細長く うつる
  for (const s of [-1, 1]) pool(ctx, s * 6.4, 0.6, 0.9, 5, "#ffd68c66");
  // まどの 格子の 形の 日だまり（ななめに のびる）
  for (const [x, z, w] of BEAMS.slice(0, 2)) {
    pool(ctx, x, z, w * 1.7, w * 1.1, "#ffd07870");
    ctx.save();
    ctx.transform(1, -0.13, 0.28, 1, x, z);
    for (let i = -3; i <= 3; i += 1)
      for (const [y, h] of [
        [-0.5, 0.44],
        [0.02, 0.44],
      ] as const) {
        ctx.fillStyle = `rgba(255,228,176,${0.72 - Math.abs(i) * 0.1})`;
        ctx.fillRect(i * w * 0.26 - w * 0.1, y * w, w * 0.19, h * w);
      }
    ctx.restore();
  }
  pool(ctx, 0, -8.5, 11, 3.4, "#2e1a1080");
  for (const x of [-11.4, 11.4]) for (const z of [-4.5, 4]) pool(ctx, x, z, 1.9, 1.7, "#2e1a1080");
  pool(ctx, DESK[0], DESK[2], 1.6, 0.9, "#2e1a1070");
  pool(ctx, PRICE[0], PRICE[2], 1.2, 0.5, "#2e1a1070");
  pool(ctx, ITA[0], ITA[2], 1.5, 0.8, "#2e1a1070");
}
paintFloor.surf = null;
