import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { look } from "@/factory/look";
import { floorLook } from "@/factory/surface-atlas";

/**
 * 軽量な手続き生成（CanvasTexture・追加ダウンロード 0KB）の木目フローリングと
 * やわらかい接地影（コンタクトシャドウ）・窓からの日だまり（サンビーム）。
 * リアルタイムシャドウマップに頼らず、低スペック端末や「かるい」設定でも
 * なめらかであたたかい立体感・陰影を出せる。
 */

export type WoodVariant = "maple" | "birch" | "oak";

interface WoodPalette {
  base: string[];
  grain: string;
  highlight: string;
  seam: string;
}

const WOOD_PALETTES: Record<WoodVariant, WoodPalette> = {
  // 自宅（ハニーメープル）: あたたかく立体感のあるはちみつ色の木目
  maple: {
    base: ["#ecc38c", "#e6ba80", "#f1cd9a", "#e1b276", "#e9be86", "#efc793"],
    grain: "rgba(160, 104, 52, 0.2)",
    highlight: "rgba(255, 242, 214, 0.22)",
    seam: "rgba(150, 98, 52, 0.4)",
  },
  // オフィス（ゴールデンバーチ）: 明るく上品な黄金色の木目
  birch: {
    base: ["#ecbe7c", "#e4b36e", "#f2c98c", "#dea963", "#e8b874", "#efc383"],
    grain: "rgba(156, 96, 38, 0.19)",
    highlight: "rgba(255, 245, 222, 0.24)",
    seam: "rgba(148, 92, 40, 0.42)",
  },
  // 食堂（ハニーオーク）: ぬくもりのあるやや深めのはちみつオーク
  oak: {
    base: ["#e2ac64", "#d89f56", "#e9b874", "#cf944a", "#dea65d", "#e6b36d"],
    grain: "rgba(132, 76, 26, 0.22)",
    highlight: "rgba(255, 236, 204, 0.2)",
    seam: "rgba(120, 68, 28, 0.48)",
  },
};

const woodTexCache = new Map<WoodVariant, THREE.CanvasTexture>();
let shadowTexCache: THREE.CanvasTexture | null = null;
let wallAoTexCache: THREE.CanvasTexture | null = null;
let sunbeamTexCache: THREE.CanvasTexture | null = null;

function makeWoodTexture(variant: WoodVariant): THREE.CanvasTexture {
  const cached = woodTexCache.get(variant);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const pal = WOOD_PALETTES[variant];

  // 8列のフローリング板（縦方向に木目が流れ、板の継ぎ目を互い違いに配置）
  const cols = 8;
  const colW = size / cols;
  ctx.fillStyle = pal.base[0]!;
  ctx.fillRect(0, 0, size, size);

  for (let c = 0; c < cols; c += 1) {
    const x = c * colW;
    // 1列を2〜3枚の板に分割（互い違いのオフセット）
    const offset = (c * 173 + 59) % size;
    const cuts = [offset, (offset + Math.floor(size * 0.52)) % size].sort((a, b) => a - b);
    const segs: [number, number][] = [
      [0, cuts[0]!],
      [cuts[0]!, cuts[1]!],
      [cuts[1]!, size],
    ];

    segs.forEach(([y0, y1], sIdx) => {
      if (y1 <= y0) return;
      const colorIdx = (c * 3 + sIdx * 2) % pal.base.length;
      ctx.fillStyle = pal.base[colorIdx]!;
      ctx.fillRect(x, y0, colW, y1 - y0);

      // やわらかな木目の繊維（sin波をずらして自然な揺らぎを出す）
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y0, colW, y1 - y0);
      ctx.clip();

      const seed = c * 17 + sIdx * 31;
      for (let g = 0; g < 11; g += 1) {
        const gx = x + ((g + 0.5) / 11) * colW;
        const amp = 1.6 + ((seed + g * 7) % 5) * 0.45;
        const freq = 0.014 + ((seed + g * 3) % 4) * 0.004;
        const phase = (seed + g * 11) * 0.7;
        ctx.strokeStyle = g % 4 === 0 ? pal.highlight : pal.grain;
        ctx.lineWidth = g % 3 === 0 ? 1.8 : 1.0;
        ctx.beginPath();
        for (let py = y0; py <= y1; py += 16) {
          const dx = Math.sin(py * freq + phase) * amp;
          if (py === y0) ctx.moveTo(gx + dx, py);
          else ctx.lineTo(gx + dx, py);
        }
        ctx.stroke();
      }

      // ときどき小さな木の節を控えめに描く
      if ((c + sIdx) % 5 === 1 && y1 - y0 > 90) {
        const kx = x + colW * (0.3 + (seed % 5) * 0.08);
        const ky = y0 + (y1 - y0) * 0.48;
        ctx.strokeStyle = pal.grain;
        ctx.lineWidth = 1.1;
        for (let r = 1; r <= 3; r += 1) {
          ctx.beginPath();
          ctx.ellipse(kx, ky, r * 2.3, r * 6.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 板の左端にうっすらハイライト（面取りの立体感）
      ctx.fillStyle = pal.highlight;
      ctx.fillRect(x + 1.5, y0, 2, y1 - y0);
      ctx.restore();

      // 横の継ぎ目
      if (y0 > 0) {
        ctx.fillStyle = pal.seam;
        ctx.fillRect(x, y0 - 1, colW, 2);
      }
    });

    // 縦の板の目
    ctx.fillStyle = pal.seam;
    ctx.fillRect(x, 0, 1.8, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  woodTexCache.set(variant, tex);
  return tex;
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (shadowTexCache) return shadowTexCache;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, size * 0.08, half, half, half);
  g.addColorStop(0, "rgba(74, 44, 22, 0.92)");
  g.addColorStop(0.58, "rgba(74, 44, 22, 0.52)");
  g.addColorStop(0.84, "rgba(74, 44, 22, 0.16)");
  g.addColorStop(1, "rgba(74, 44, 22, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  shadowTexCache = tex;
  return tex;
}

function getWallAoTexture(): THREE.CanvasTexture {
  if (wallAoTexCache) return wallAoTexCache;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "rgba(88, 56, 30, 0.42)");
  g.addColorStop(0.35, "rgba(88, 56, 30, 0.16)");
  g.addColorStop(1, "rgba(88, 56, 30, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  wallAoTexCache = tex;
  return tex;
}

function getSunbeamTexture(): THREE.CanvasTexture {
  if (sunbeamTexCache) return sunbeamTexCache;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // 窓から差し込むやわらかな日だまり（外周ぼかし＋薄い窓枠の影ライン）
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, "rgba(255, 250, 225, 0.95)");
  g.addColorStop(0.6, "rgba(255, 245, 206, 0.62)");
  g.addColorStop(1, "rgba(255, 240, 195, 0)");
  ctx.fillStyle = g;
  ctx.filter = "blur(10px)";
  ctx.fillRect(18, 12, size - 36, size - 28);

  // 窓の桟（さん）の淡い影の筋
  ctx.filter = "blur(2px)";
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.fillRect(size * 0.475, 0, size * 0.05, size);
  ctx.fillRect(0, size * 0.44, size, size * 0.045);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sunbeamTexCache = tex;
  return tex;
}

/**
 * 木目フローリングの床。raycast を無効化しているため WalkSurface のクリック移動を妨げない。
 */
export function WoodFloor({
  variant,
  size,
  position,
  repeat,
  rotatePlanks = false,
}: {
  variant: WoodVariant;
  size: [number, number];
  position: [number, number, number];
  repeat?: [number, number];
  /** true にすると板目を 90度 回転（X軸方向に板が流れる） */
  rotatePlanks?: boolean;
}) {
  const rx = repeat ? repeat[0] : Math.max(1, size[0] / 2.2);
  const ry = repeat ? repeat[1] : Math.max(1, size[1] / 2.2);
  const map = useMemo(() => {
    const base = makeWoodTexture(variant);
    const cloned = base.clone();
    cloned.repeat.set(rotatePlanks ? ry : rx, rotatePlanks ? rx : ry);
    if (rotatePlanks) {
      cloned.center.set(0.5, 0.5);
      cloned.rotation = Math.PI / 2;
    }
    cloned.needsUpdate = true;
    return cloned;
  }, [variant, rx, ry, rotatePlanks]);
  const mat = useMemo(
    () =>
      floorLook(
        new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.02 }),
        null,
        "wood",
      ),
    [map],
  );
  useEffect(
    () => () => {
      map.dispose();
      mat.dispose();
    },
    [map, mat],
  );

  return (
    <mesh
      position={[position[0], position[1], position[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={mat}
      raycast={() => null}
    >
      <planeGeometry args={size} />
    </mesh>
  );
}

/** 家具や人物の下に敷くやわらかい接地影（コンタクトシャドウ）。 */
export function ContactShadow({
  position,
  size,
  opacity = 0.28,
  y = 0.005,
}: {
  position: [number, number];
  size: [number, number];
  opacity?: number;
  y?: number;
}) {
  const map = useMemo(() => getContactShadowTexture(), []);
  return (
    <mesh
      position={[position[0], y, position[1]]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={() => null}
    >
      <planeGeometry args={size} />
      <meshBasicMaterial map={map} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/** 壁と床の境目に添えるやわらかな環境遮蔽（AO）帯。 */
export function WallAoStrip({
  position,
  length,
  depth = 0.42,
  rotationY = 0,
  opacity = 0.45,
  y = 0.004,
}: {
  position: [number, number];
  length: number;
  depth?: number;
  /** 0 = -z側の壁から +z 方向へ影が伸びる */
  rotationY?: number;
  opacity?: number;
  y?: number;
}) {
  const map = useMemo(() => getWallAoTexture(), []);
  return (
    <group position={[position[0], y, position[1]]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0, depth / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[length, depth]} />
        <meshBasicMaterial map={map} transparent opacity={opacity} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** 窓から床へ落ちる明るい日だまり（サンビーム）。 */
export function SunbeamPatch({
  position,
  size,
  rotationY = 0,
  color = "#fff4cc",
  opacity = 0.34,
}: {
  position: [number, number];
  size: [number, number];
  rotationY?: number;
  color?: string;
  opacity?: number;
}) {
  const map = useMemo(() => getSunbeamTexture(), []);
  return (
    <mesh
      position={[position[0], 0.008, position[1]]}
      rotation={[-Math.PI / 2, 0, rotationY]}
      raycast={() => null}
    >
      <planeGeometry args={size} />
      <meshBasicMaterial
        map={map}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

/** 床の 上の 四角を いくつでも 1つの 形に まとめる（こさは 頂点の 色の 4つ目）。 */
function quads(
  list: readonly { at: [number, number]; size: [number, number]; turn?: number; a: number }[],
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  list.forEach(({ at, size, turn = 0, a }, i) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const x = (u - 0.5) * size[0];
      const z = (0.5 - v) * size[1];
      pos.push(at[0] + x * c + z * s, 0, at[1] - x * s + z * c);
      uv.push(u, v);
      col.push(1, 1, 1, a);
    }
    const b = i * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  return g;
}

/** 接地影 1つ: [x, z, はば, おくゆき, こさ（書かなければ 0.38）]。 */
export type ContactAt = readonly [number, number, number, number, number?];

/** たくさんの ContactShadow を 1回で 描く（部屋の 家具など）。 */
export function ContactShadows({ at, y = 0.005 }: { at: readonly ContactAt[]; y?: number }) {
  const map = useMemo(() => getContactShadowTexture(), []);
  const geo = useMemo(
    () => quads(at.map(([x, z, w, d, a = 0.38]) => ({ at: [x, z], size: [w, d], a }))),
    [at],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[0, y, 0]} raycast={() => null}>
      <meshBasicMaterial map={map} vertexColors transparent depthWrite={false} />
    </mesh>
  );
}

/** かべぎわの かげ 1本: [x, z, 長さ, はば, 向き（WallAoStrip の rotationY）, こさ]。 */
export type AoStripAt = readonly [number, number, number, number, number, number];

/** たくさんの WallAoStrip を 1回で 描く。 */
export function WallAoStrips({ at, y = 0.004 }: { at: readonly AoStripAt[]; y?: number }) {
  const map = useMemo(() => getWallAoTexture(), []);
  const geo = useMemo(
    () =>
      quads(
        at.map(([x, z, length, depth, turn, a]) => ({
          at: [x + (Math.sin(turn) * depth) / 2, z + (Math.cos(turn) * depth) / 2],
          size: [length, depth],
          turn,
          a,
        })),
      ),
    [at],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} position={[0, y, 0]} raycast={() => null}>
      <meshBasicMaterial map={map} vertexColors transparent depthWrite={false} />
    </mesh>
  );
}

/** 床に 落ちた 光 1つ。 */
export type FloorLight =
  | {
      /** 窓の 光（窓の さんの かげ つき）。 */
      kind: "pane";
      /** 床の 四すみ [x, z]: 窓に 近い 左・右、窓から 遠い 右・左。 */
      corners: readonly [
        readonly [number, number],
        readonly [number, number],
        readonly [number, number],
        readonly [number, number],
      ];
      /** 窓の たて・横の ますの 数。 */
      panes?: readonly [number, number];
      color: string;
      strength: number;
    }
  | {
      /** 明かりの 下の 丸い 光。 */
      kind: "round";
      at: readonly [number, number];
      r: readonly [number, number];
      color: string;
      strength: number;
    };

/**
 * 床に 落ちた 光（窓の 日だまり・月明かり・電気スタンドの 下の 丸い 光）。いくつでも 1回で 描く。
 * 床の 色を 光の 分だけ 明るく する（木目や 目地が 消えない）。
 * 窓の 光は、窓から 遠い ほど ふちが ぼけて、木の 葉の かげが ゆっくり ゆれる。
 */
export function FloorLights({ at, y = 0.009 }: { at: readonly FloorLight[]; y?: number }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const kind: number[] = [];
    const col: number[] = [];
    const index: number[] = [];
    const c = new THREE.Color();
    at.forEach((l, i) => {
      c.set(l.color).multiplyScalar(l.strength);
      const p =
        l.kind === "pane"
          ? l.corners
          : ([
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([u, v]) => [l.at[0] + u! * l.r[0], l.at[1] + v! * l.r[1]]) as [
              number,
              number,
            ][]);
      p.forEach(([x, z], k) => {
        pos.push(x, 0, z);
        uv.push(k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0);
        const [cols, rows] = l.kind === "pane" ? (l.panes ?? [2, 1]) : [0, 0];
        kind.push(cols, rows);
        col.push(c.r, c.g, c.b);
      });
      const b = i * 4;
      index.push(b, b + 2, b + 1, b, b + 3, b + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 2));
    g.setAttribute("tint", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    return g;
  }, [at]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        // 床の 色 ＋ 光 ×（1 − 床の 色）。明るい 床でも 黄色く つぶれない
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneMinusDstColorFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        uniforms: { lookTime: look.lookTime },
        vertexShader: `
          attribute vec2 kind;
          attribute vec3 tint;
          varying vec2 vUv;
          varying vec2 vKind;
          varying vec3 vTint;
          void main() {
            vUv = uv;
            vKind = kind;
            vTint = tint;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float lookTime;
          varying vec2 vUv;
          varying vec2 vKind;
          varying vec3 vTint;
          float bar(float x, float n, float e) {
            float d = abs(fract(x * n + 0.5) - 0.5) / n;
            return n < 1.5 ? 1.0 : smoothstep(0.012, 0.012 + e, d);
          }
          void main() {
            float a;
            if (vKind.x < 0.5) {
              float r = 1.0 - min(length(vUv * 2.0 - 1.0), 1.0);
              a = r * r * (3.0 - 2.0 * r);
            } else {
              vec2 p = vUv;
              float e = mix(0.02, 0.09, p.y);
              float in01 = smoothstep(0.0, e, p.x) * smoothstep(0.0, e, 1.0 - p.x)
                * smoothstep(0.0, 0.04, p.y) * smoothstep(0.0, 0.14, 1.0 - p.y);
              float t = lookTime * 0.5;
              float leaf = sin(p.x * 19.0 + p.y * 7.0 + sin(t)) * sin(p.y * 17.0 - p.x * 8.0 + sin(t * 0.7 + 1.0))
                + 0.6 * sin(p.x * 31.0 - p.y * 23.0 + sin(t * 1.3));
              float corner = smoothstep(0.35, 1.1, length((p - vec2(0.0, 1.0)) * vec2(0.9, 1.0)));
              a = in01 * bar(p.x, vKind.x, e * 0.55) * bar(p.y, vKind.y, e * 0.5);
              a *= mix(0.62 + 0.38 * smoothstep(-0.5, 0.55, leaf), 1.0, corner);
              a *= 1.0 - 0.28 * p.y;
            }
            if (a < 0.004) discard;
            gl_FragColor = vec4(vTint * a, 1.0);
          }`,
      }),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh
      geometry={geo}
      material={mat}
      position={[0, y, 0]}
      raycast={() => null}
      renderOrder={3}
      frustumCulled={false}
    />
  );
}
