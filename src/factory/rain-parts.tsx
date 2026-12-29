import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, cyl, FLAT, merge, paint, shade } from "@/factory/kit";
import { look } from "@/factory/look";
import { LINE } from "@/factory/signs";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { player } from "@/three/player";

/**
 * 雨の 朝（ステージ「雨の 朝：電車が おくれる」。docs/design/01_ステージ1.md の「雨の 朝」）の 部品。
 * 雨つぶ・ぬれた 地面・さした 傘・家の 傘立て・電光掲示板の 下の 遅延の 字・遅延証明書の ポスターと スマホの 画面。
 * low の 画質では 雨つぶを 減らす（重く しない）。
 */

type V3 = [number, number, number];

/** 形を 動かす（回して から 動かす）。 */
function at(g: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0]): THREE.BufferGeometry {
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  return g;
}

// ── 雨つぶ ─────────────────────────────────────

/** 雨つぶの 範囲（カメラの まわり。はば・高さ・おく行き）。 */
const RAIN_BOX: V3 = [16, 9, 16];

/**
 * 降る 雨（細い 線を たくさん。カメラの まわりだけに 降らせて、カメラに ついて いく）。
 * 1つの 線の かたまり（1回の 描画）。low の 画質では 数を 半分に する。
 */
export function Rain({ count = 1300 }: { count?: number }) {
  // 地面が ぬれて、まわりの 景色が うつる（look.ts）
  useEffect(() => {
    look.lookFloor.value.y = 1;
    return () => {
      look.lookFloor.value.y = 0;
    };
  }, []);
  const low = useSettings((s) => s.quality) === "low";
  const n = low ? Math.round(count / 2) : count;
  const camera = useThree((s) => s.camera);
  const { geo, drops } = useMemo(() => {
    const drops = Array.from({ length: n }, (_, i) => ({
      x: (((i * 7919) % 1000) / 1000 - 0.5) * RAIN_BOX[0],
      y: (((i * 104729) % 1000) / 1000) * RAIN_BOX[1],
      z: (((i * 1299709) % 1000) / 1000 - 0.5) * RAIN_BOX[2],
      v: 13 + ((i * 31) % 7),
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    return { geo: g, drops };
  }, [n]);
  useEffect(() => () => geo.dispose(), [geo]);
  const lines = useRef<THREE.LineSegments>(null);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const attr = geo.getAttribute("position") as THREE.BufferAttribute;
    const a = attr.array as Float32Array;
    const c = camera.position;
    drops.forEach((d, i) => {
      d.y -= d.v * dt;
      if (d.y < 0) d.y += RAIN_BOX[1];
      // カメラの まわりの 箱の 中に くり返す
      const x =
        c.x +
        ((((d.x - c.x + RAIN_BOX[0] / 2) % RAIN_BOX[0]) + RAIN_BOX[0]) % RAIN_BOX[0]) -
        RAIN_BOX[0] / 2;
      const z =
        c.z +
        ((((d.z - c.z + RAIN_BOX[2] / 2) % RAIN_BOX[2]) + RAIN_BOX[2]) % RAIN_BOX[2]) -
        RAIN_BOX[2] / 2;
      const o = i * 6;
      a[o] = x;
      a[o + 1] = d.y;
      a[o + 2] = z;
      a[o + 3] = x + 0.02;
      a[o + 4] = d.y + 0.34;
      a[o + 5] = z;
    });
    attr.needsUpdate = true;
  });
  return (
    <lineSegments ref={lines} geometry={geo} frustumCulled={false} raycast={() => null}>
      <lineBasicMaterial color="#f2f8ff" transparent opacity={0.5} depthWrite={false} />
    </lineSegments>
  );
}

/** 水たまりの 絵（ふちは やわらかく、中に 空と 雲が うつる）。1回だけ かく。 */
let puddleMat: THREE.MeshBasicMaterial | null = null;
function puddleMaterial(): THREE.MeshBasicMaterial {
  if (puddleMat) return puddleMat;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(128, 80);
  const blob = (k: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 48; i += 1) {
      const a = (i / 48) * Math.PI * 2;
      const r = k * (0.86 + 0.08 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(5 * a + 2));
      ctx.lineTo(Math.cos(a) * 122 * r, Math.sin(a) * 74 * r);
    }
    ctx.closePath();
  };
  ctx.filter = "blur(3px)";
  blob(1);
  ctx.fillStyle = "rgba(118,130,148,0.4)";
  ctx.fill();
  const sky = ctx.createLinearGradient(0, -70, 0, 70);
  sky.addColorStop(0, "rgba(176,196,214,0.62)");
  sky.addColorStop(1, "rgba(224,233,241,0.62)");
  blob(0.94);
  ctx.fillStyle = sky;
  ctx.fill();
  // うつった 雲
  ctx.filter = "blur(5px)";
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  for (const [x, y, w] of [
    [-40, -12, 34],
    [-14, -20, 26],
    [44, 14, 36],
    [16, 24, 24],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 雨つぶの 輪
  ctx.filter = "none";
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 2;
  for (const [x, y, w] of [
    [-62, 14, 15],
    [30, -22, 19],
    [30, -22, 10],
    [72, 10, 11],
    [-8, 34, 13],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  puddleMat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  return puddleMat;
}

/**
 * ぬれた 地面（うすい 水の 色の 板を 上に 重ねる）と、空が うつる 水たまり。歩く 所の 当たりには しない。
 * 水たまりは まとめて 1回で 描く。
 */
export function WetGround({
  size,
  center = [0, 0],
  puddles = [],
}: {
  size: [number, number];
  center?: [number, number];
  puddles?: [number, number, number][];
}) {
  const pools = useMemo(
    () =>
      puddles.length
        ? mergeGeometries(
            puddles.map(([x, z, r], i) =>
              new THREE.PlaneGeometry(r * 2.3, r * 1.4)
                .rotateX(-Math.PI / 2)
                .rotateY(((i * 37) % 9) * 0.06 - 0.24 + (i % 2) * Math.PI)
                .translate(x, 0, z),
            ),
          )
        : null,
    [puddles],
  );
  useEffect(() => () => pools?.dispose(), [pools]);
  return (
    <group raycast={() => null}>
      <mesh
        position={[center[0], 0.025, center[1]]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <planeGeometry args={size} />
        <meshStandardMaterial
          color="#7f97b4"
          transparent
          opacity={0.2}
          roughness={0.15}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      {pools && (
        <mesh
          geometry={pools}
          material={puddleMaterial()}
          position={[0, 0.035, 0]}
          renderOrder={1}
          raycast={() => null}
        />
      )}
    </group>
  );
}

// ── 傘 ──────────────────────────────────────

/** 開いた 傘の 高さ（ちびキャラの 頭の すぐ 上）。 */
const CANOPY_Y = 1.72;
/** 自分の 傘の 色（家の 傘立ての 傘と 同じ、明るい 青）。 */
const MY_UMBRELLA = "#5aa3dd";

/** 傘の 布（8まいの 布を つないだ、ふくらんだ 形。ふちは 骨と 骨の 間が 少し 上がる）。 */
function canopy(color: string): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 32, 6, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const p = g.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    const out = Math.hypot(v.x, v.z);
    const fold = Math.abs(Math.sin(a * 4));
    const k = 1 - 0.07 * fold * out;
    p.setXYZ(i, v.x * 0.66 * k, (v.y - 1) * 0.5 + 0.045 * fold * out * out, v.z * 0.66 * k);
  }
  g.computeVertexNormals();
  return paint(g, color);
}

function openUmbrellaGeo(color: string): THREE.BufferGeometry {
  // 布（表と、少し こい うら）・白い ふち・まん中の 先・柄・まがった 持つ 所
  const inside = canopy(shade(color, 0.86)).scale(0.985, 0.985, 0.985);
  const idx = inside.getAttribute("position");
  // うらの 面は 三角の 向きを ひっくり返す
  for (let i = 0; i < idx.count; i += 3) {
    const v = [idx.getX(i + 1), idx.getY(i + 1), idx.getZ(i + 1)] as const;
    idx.setXYZ(i + 1, idx.getX(i + 2), idx.getY(i + 2), idx.getZ(i + 2));
    idx.setXYZ(i + 2, ...v);
  }
  const top = CANOPY_Y + 0.2;
  const parts: THREE.BufferGeometry[] = [
    at(canopy(color), [0, top, 0]),
    at(inside, [0, top - 0.004, 0]),
    cyl(0.016, 0.1, "#f7f3ea", { pos: [0, top + 0.04, 0] }, 8),
    cyl(0.016, top - 0.9, "#f1ece0", { pos: [0, (top + 0.9) / 2, 0] }, 8),
  ];
  parts.push(
    at(
      paint(new THREE.TorusGeometry(0.045, 0.02, 6, 10, Math.PI), "#c98f5a"),
      [0.045, 0.9, 0],
      [0, 0, Math.PI],
    ),
  );
  return merge(parts);
}

/** 手に 持って 動く 物。屋根と まちがえない・床の かげと うつりこみの 絵に 写さない（SceneLook）。 */
const HELD = { moves: true, person: true };

/** 開いた 傘（原点は 地面。柄は 体の 前の 少し 右）。 */
export function OpenUmbrella({ color, position }: { color: string; position?: V3 }) {
  const geo = useMemo(() => openUmbrellaGeo(color), [color]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} material={FLAT} position={position} userData={HELD} raycast={() => null} />
  );
}

/** 自分が さして いる 傘（自分の 位置に ついて いく）。 */
export function PlayerUmbrella({ color = MY_UMBRELLA }: { color?: string }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.position.set(player.pos.x, 0, player.pos.z);
    g.rotation.y = player.yaw;
  });
  return (
    <group ref={group}>
      <OpenUmbrella color={color} position={[0.08, 0, 0.12]} />
    </group>
  );
}

/**
 * 家の 玄関の 傘立て（自分の 青い 傘と、とうめいな ビニール傘）。
 * taken に なると、青い 傘が 無く なる（持って 出た）。
 */
export function HomeUmbrellaStand({ position, taken }: { position: V3; taken: boolean }) {
  const stand = useMemo(
    () =>
      merge([
        cyl(0.13, 0.42, "#f1e3c9", { pos: [0, 0.21, 0] }, 12),
        cyl(0.135, 0.04, "#d9ab78", { pos: [0, 0.41, 0] }, 12),
        // とうめいな ビニール傘（白っぽい）
        at(
          paint(new THREE.CylinderGeometry(0.04, 0.01, 0.6, 8), "#e8eef2"),
          [0.05, 0.52, 0.03],
          [-0.08, 0, -0.1],
        ),
        at(
          paint(new THREE.TorusGeometry(0.03, 0.01, 6, 10, Math.PI), "#f2f2f2"),
          [0.09, 0.92, 0.0],
        ),
      ]),
    [],
  );
  const mine = useMemo(
    () =>
      merge([
        at(
          paint(new THREE.CylinderGeometry(0.048, 0.012, 0.66, 8), MY_UMBRELLA),
          [-0.04, 0.56, -0.02],
          [0.1, 0, 0.12],
        ),
        at(
          paint(new THREE.TorusGeometry(0.035, 0.012, 6, 10, Math.PI), "#c98f5a"),
          [-0.06, 0.98, -0.06],
        ),
      ]),
    [],
  );
  return (
    <group position={position}>
      <mesh geometry={stand} material={FLAT} />
      {!taken && <mesh geometry={mine} material={FLAT} />}
    </group>
  );
}

// ── 遅延の 字（電光掲示板の 下） ──────────────────────

/** 遅延の 字の 色（本物の 電光掲示板が 色の 光で 出す 字。白い 字の ルールの 例外）。 */
const LED_DELAY = "#ffa23a";

/**
 * 電光掲示板の 下の 細い 板。左に「遅延」の 札、右に 理由と 時間（白い 字）。
 * 「遅延」は だいだい色の 光の 字（本物が 色の 光で 出す 字）。
 */
export function DelayTicker({
  position,
  width,
  text,
}: {
  position: V3;
  width: number;
  text: string;
}) {
  const label = t("sign.delay");
  return (
    <group position={position}>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[width + 0.1, 0.34, 0.06]} />
        <meshStandardMaterial color="#1a1a1e" />
      </mesh>
      {/* 後ろの 板の 面から 少し 前に 出す（同じ 面だと ちらついて 字が 欠ける） */}
      <CanvasPanel
        position={[0, 0, 0.012]}
        width={width}
        height={0.28}
        ppm={520}
        emissive
        fontText={label + text}
        deps={[text, label]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#0b0b0d";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "rgba(255,255,255,0.03)";
          for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
          // 「遅延」の 札（だいだいの わく）
          ctx.strokeStyle = LED_DELAY;
          ctx.lineWidth = h * 0.05;
          roundRect(ctx, h * 0.12, h * 0.12, h * 1.7, h * 0.76, h * 0.08);
          ctx.stroke();
          drawRuby(ctx, label, h * 0.97, h * 0.8, {
            size: h * 0.4,
            color: LED_DELAY,
            rubyColor: LED_DELAY,
            align: "center",
          });
          ctx.font = `800 ${h * 0.4}px ${FONT_FAMILY}`;
          const room = w - h * 2.2;
          const fit = Math.min(1, room / Math.max(1, ctx.measureText(text).width));
          drawRuby(ctx, text, h * 2.05, h * 0.8, {
            size: h * 0.4 * fit,
            color: "#ffffff",
            rubyColor: "#ffffff",
          });
        }}
      />
    </group>
  );
}

// ── 遅延証明書 ───────────────────────────────────

/** QR の ような 四角の もよう（飾り。読みとれない）。 */
function drawFakeCode(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, s, s);
  const n = 11;
  const c = s / n;
  ctx.fillStyle = "#1d2433";
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < n; j += 1)
      if ((i * 7 + j * 13 + i * j) % 3 === 0) ctx.fillRect(x + i * c, y + j * c, c, c);
  for (const [i, j] of [
    [0, 0],
    [n - 3, 0],
    [0, n - 3],
  ] as const) {
    ctx.fillStyle = "#1d2433";
    ctx.fillRect(x + i * c, y + j * c, c * 3, c * 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + (i + 0.7) * c, y + (j + 0.7) * c, c * 1.6, c * 1.6);
    ctx.fillStyle = "#1d2433";
    ctx.fillRect(x + (i + 1.1) * c, y + (j + 1.1) * c, c * 0.8, c * 0.8);
  }
}

/** かべの ポスター「遅延証明書は ホームページで 見られます」（紺の 地に 白い 字。ふりがなも 白）。 */
export function ChienPoster({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const title = t("sign.chienTitle");
  const body1 = t("sign.chienPoster1");
  const body2 = t("sign.chienPoster2");
  const sub = t("sign.chienSub");
  const frame = useMemo(() => block(0.98, 1.36, 0.04, "#c9ccd2", { pos: [0, -0.68, -0.02] }), []);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={0.9}
        height={1.28}
        ppm={520}
        position={[0, 0, 0.005]}
        emissive
        fontText={title + body1 + body2 + sub}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1d3a6e";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffd23f";
          ctx.fillRect(0, h * 0.02, w, h * 0.015);
          drawRuby(ctx, title, w / 2, h * 0.17, {
            size: w * 0.13,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
          // 本文は 2行
          drawRuby(ctx, body1, w / 2, h * 0.31, {
            size: w * 0.075,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
          drawRuby(ctx, body2, w / 2, h * 0.41, {
            size: w * 0.075,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
          drawFakeCode(ctx, w * 0.27, h * 0.47, w * 0.46);
          // スマホの 絵
          ctx.fillStyle = "#ffffff";
          roundRect(ctx, w * 0.12, h * 0.86, w * 0.09, h * 0.1, w * 0.015);
          ctx.fill();
          drawRuby(ctx, sub, w * 0.25, h * 0.94, {
            size: w * 0.055,
            color: "#ffffff",
            rubyColor: "#ffffff",
          });
        }}
      />
    </group>
  );
}

/**
 * スマホに 出した 遅延証明書（ポスターを 押すと 出る。カメラで アップに する）。
 * ホームページの 遅延証明書の 中身: 線・日・時間の はば・いちばん 長い おくれ（10分 ずつ）。
 * 数字と 日は 作り物（docs/design/01_ステージ1.md の「雨の 朝」）。
 */
export function ChienPhone({
  position,
  rotationY = 0,
  date,
}: {
  position: V3;
  rotationY?: number;
  date: string;
}) {
  const line = LINE.M;
  const title = t("sign.chienTitle");
  const band = t("sign.chienBand");
  const max = t("sign.chienMax");
  const note = t("sign.chienNote");
  const minutes = t("sign.chienMin");
  const body = useMemo(
    () =>
      merge([
        block(0.46, 0.86, 0.04, "#2b2f38", { pos: [0, -0.43, -0.02] }),
        block(0.08, 0.012, 0.01, "#555b66", { pos: [0, 0.38, 0.002] }),
      ]),
    [],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={body} material={FLAT} />
      <CanvasPanel
        width={0.42}
        height={0.76}
        ppm={1100}
        position={[0, 0, 0.003]}
        emissive
        fontText={title + band + max + note + minutes + (line?.name ?? "")}
        deps={[date]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf7";
          ctx.fillRect(0, 0, w, h);
          // 上の 帯（濃い 地なので 字は 白）
          ctx.fillStyle = "#1d3a6e";
          ctx.fillRect(0, 0, w, h * 0.14);
          drawRuby(ctx, title, w / 2, h * 0.11, {
            size: w * 0.11,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
          ctx.fillStyle = "#2a2d35";
          ctx.font = `800 ${w * 0.075}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(date, w / 2, h * 0.22);
          // 線（マークの 色と 名前）
          if (line) {
            ctx.fillStyle = line.color;
            roundRect(ctx, w * 0.08, h * 0.26, w * 0.84, h * 0.1, w * 0.03);
            ctx.fill();
            drawRuby(ctx, line.name, w / 2, h * 0.335, {
              size: w * 0.085,
              color: "#ffffff",
              rubyColor: "#ffffff",
              align: "center",
            });
          }
          drawRuby(ctx, band, w / 2, h * 0.47, {
            size: w * 0.08,
            color: "#2a2d35",
            align: "center",
          });
          drawRuby(ctx, max, w / 2, h * 0.58, {
            size: w * 0.065,
            color: "#5a5f6b",
            align: "center",
          });
          // いちばん 大きく: 20分（作り物の 数字。約15分 → 10分 ずつで 20分）
          drawRuby(ctx, minutes, w / 2, h * 0.75, {
            size: w * 0.22,
            color: "#c8323c",
            align: "center",
          });
          ctx.fillStyle = "#e8e2d4";
          ctx.fillRect(w * 0.08, h * 0.81, w * 0.84, 2);
          drawRuby(ctx, note, w / 2, h * 0.9, {
            size: w * 0.055,
            color: "#5a5f6b",
            align: "center",
          });
          ctx.textAlign = "left";
        }}
      />
    </group>
  );
}
