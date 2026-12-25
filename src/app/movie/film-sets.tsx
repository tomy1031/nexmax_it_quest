import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { box, cyl, FLAT, merge } from "@/factory/kit";
import { Prop } from "@/factory/props";
import {
  drawRuby,
  ensureFont,
  FONT_FAMILY,
  makeCanvas,
  measureRuby,
  roundRect,
  toTexture,
} from "@/factory/text-canvas";
import { Craft } from "@/three/planet/craft";
import { keep, office, shop, tower, wheel } from "@/three/planet/facades";
import { tableLamp } from "@/stages/stage1/bedside";
import { t } from "@/lib/t";
import { pop } from "@/app/movie/film-time";

/** 毎コマ 描き直す 板（画面・ふきだし・紙）。draw は 時間（秒）を 受けとる。 */
export function LivePanel({
  w,
  h,
  ppm = 500,
  draw,
  live = true,
  fonts = "",
  position,
  rotation,
  scaleAt,
  billboard = false,
}: {
  w: number;
  h: number;
  ppm?: number;
  draw: (ctx: CanvasRenderingContext2D, W: number, H: number, t: number) => void;
  live?: boolean;
  fonts?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scaleAt?: (t: number) => number;
  billboard?: boolean;
}) {
  const W = Math.round(w * ppm);
  const H = Math.round(h * ppm);
  const [canvas, ctx] = useMemo(() => makeCanvas(W, H), [W, H]);
  const tex = useMemo(() => toTexture(canvas), [canvas]);
  const ref = useRef<THREE.Mesh>(null);
  const painted = useRef(0);
  useEffect(() => {
    void ensureFont(fonts).then(() => (painted.current = 0));
    return () => tex.dispose();
  }, [fonts, tex]);
  useFrame(({ clock, camera }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.elapsedTime;
    if (scaleAt) {
      const s = scaleAt(t);
      m.visible = s > 0.001;
      m.scale.setScalar(Math.max(s, 0.001));
    }
    if (billboard) m.quaternion.copy(camera.quaternion);
    if (!live && painted.current > 3) return;
    painted.current += 1;
    ctx.clearRect(0, 0, W, H);
    draw(ctx, W, H, t);
    tex.needsUpdate = true;
  });
  return (
    <mesh ref={ref} position={position} rotation={rotation}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
      {/* 色は ぬらずに、深さだけ 書く（レンズが 字を 後ろの 景色と いっしょに ぼかさない ように） */}
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} alphaTest={0.5} colorWrite={false} />
      </mesh>
    </mesh>
  );
}

/** ふきだし。出る 時間と 消える 時間を 決めると、ぽんっと 出る。文の ふりがなは 読み方の データから 付く。 */
export function Bubble({
  text,
  at,
  until = 999,
  position,
  size = 0.17,
  color = "#3b2f2a",
  bg = "#fffdf6",
  tail = "left",
}: {
  text: string;
  at: number;
  until?: number;
  position: [number, number, number];
  size?: number;
  color?: string;
  bg?: string;
  tail?: "left" | "right";
}) {
  const w = Math.max(size * 2.2, size * (text.length + 1.6));
  const h = size * 3;
  return (
    <LivePanel
      w={w}
      h={h}
      ppm={620}
      fonts={text}
      billboard
      live={false}
      position={position}
      scaleAt={(t) => (t < until ? pop(t, at) : 1 - Math.min(1, (t - until) / 0.18))}
      draw={(ctx, W, H) => {
        const px = size * 620;
        const bh = px * 2.2;
        ctx.fillStyle = bg;
        ctx.strokeStyle = "#4a3a34";
        ctx.lineWidth = px * 0.07;
        roundRect(ctx, px * 0.1, px * 0.1, W - px * 0.2, bh, px * 0.75);
        ctx.fill();
        ctx.stroke();
        const x = tail === "left" ? W * 0.3 : W * 0.7;
        ctx.beginPath();
        ctx.moveTo(x - px * 0.3, bh + px * 0.05);
        ctx.lineTo(x + (tail === "left" ? -px * 0.35 : px * 0.35), H - px * 0.1);
        ctx.lineTo(x + px * 0.3, bh + px * 0.05);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(x - px * 0.33, bh - px * 0.1, px * 0.66, px * 0.18);
        const o = { size: px, color, align: "center" as const };
        const tw = measureRuby(ctx, text, o);
        const s = Math.min(1, (W - px * 0.9) / tw);
        ctx.save();
        ctx.translate(W / 2, bh * 0.78);
        ctx.scale(s, s);
        drawRuby(ctx, text, 0, 0, o);
        ctx.restore();
      }}
    />
  );
}

/** 絵の 紋（光の 丸）。 */
let halo: THREE.Texture | null = null;
export function haloTexture(): THREE.Texture {
  if (halo) return halo;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  halo = toTexture(c);
  return halo;
}
export function Halo({
  position,
  size,
  color,
  at,
}: {
  position: [number, number, number];
  size: number;
  color: string;
  at: (t: number) => number;
}) {
  const ref = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const o = at(clock.elapsedTime);
    ref.current.material.opacity = o;
    ref.current.visible = o > 0.003;
  });
  return (
    <sprite ref={ref} position={position} scale={size}>
      <spriteMaterial
        map={haloTexture()}
        color={color}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </sprite>
  );
}

/** 空（上から 下への 色）。 */
export function Sky({ stops }: { stops: [number, string][] }) {
  const tex = useMemo(() => {
    const [c, ctx] = makeCanvas(8, 512);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    stops.forEach(([p, col]) => g.addColorStop(p, col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 512);
    return toTexture(c);
  }, [stops]);
  return (
    <mesh frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[150, 32, 24]} />
      <meshBasicMaterial map={tex} side={THREE.BackSide} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}
export const NIGHT: [number, string][] = [
  [0, "#0e1540"],
  [0.38, "#1f2b6b"],
  [0.49, "#5a4f9c"],
  [0.55, "#d98fa0"],
  [1, "#2a2350"],
];
export const DAY: [number, string][] = [
  [0, "#3a9ff0"],
  [0.4, "#8fd3fb"],
  [0.55, "#e9f8ff"],
  [1, "#d5f0ff"],
];

export function Stars({ count = 260, spread = 60 }: { count?: number; spread?: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const r = (n: number) => {
        const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      p.set(
        [(r(1) - 0.5) * spread * 2, r(2) * spread - spread * 0.35, -spread * 0.8 - r(3) * 8],
        i * 3,
      );
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [count, spread]);
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial
        size={0.55}
        map={haloTexture()}
        color="#fff4d8"
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** 夜の 大阪（遠くに 見える 町）。建物は 地球儀と 同じ 形。 */
export function NightCity({ y = -3, z = -9 }: { y?: number; z?: number }) {
  const geo = useMemo(() => {
    const c = new Craft(true, false);
    const put = (x: number, d: number, s: number, yaw: number, draw: () => void) => {
      c.m = new THREE.Matrix4()
        .makeTranslation(x, 0, d)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .scale(new THREE.Vector3(s, s, s));
      draw();
    };
    for (let row = 0; row < 5; row += 1)
      for (let i = -9; i <= 9; i += 1) {
        const k = Math.abs(Math.sin(i * 12.3 + row * 5.7));
        const x = i * 2.7 + (row % 2) * 1.3;
        put(x, -row * 3.2, 2.4 + k * 0.5, (k - 0.5) * 0.5, () =>
          row === 0 && i % 2 === 0
            ? shop(c, ["#e53e24", "#ff9b28", "#1c9c93"][(i + 10) % 3]!, "#ffe2bb")
            : office(
                c,
                1 + row + Math.round(k * 3),
                ["#5783aa", "#9f5635", "#397875"][(i + 12) % 3]!,
                (i + row + 12) % 4,
              ),
        );
      }
    put(-6.5, -8.5, 6.4, 0.3, () => tower(c));
    put(8.5, -9.5, 7, -0.3, () => keep(c));
    put(1.2, -10, 7, 0.1, () => wheel(c));
    c.m = new THREE.Matrix4();
    c.box(0, -0.1, -8, 90, 0.2, 40, "#3a4a80");
    return c.build();
  }, []);
  return (
    <mesh geometry={geo} position={[0, y, z]}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/** 学生の 部屋（夜。カンボジア）。女の子は さんご色、男の子は 水色。 */
export function StudentRoom({ accent, wall }: { accent: string; wall: string }) {
  const geo = useMemo(
    () =>
      merge([
        box(4.4, 0.06, 4, "#b98a62", { pos: [0, -0.03, 0] }),
        box(4.4, 2.8, 0.08, wall, { pos: [0, 1.4, -1.5] }),
        box(0.08, 2.8, 4, wall, { pos: [-1.7, 1.4, 0] }),
        // 窓の わく
        box(1.16, 0.06, 0.1, "#fff6e6", { pos: [0.75, 2.02, -1.44] }),
        box(1.16, 0.06, 0.1, "#fff6e6", { pos: [0.75, 1.02, -1.44] }),
        box(0.06, 1.04, 0.1, "#fff6e6", { pos: [0.2, 1.52, -1.44] }),
        box(0.06, 1.04, 0.1, "#fff6e6", { pos: [1.3, 1.52, -1.44] }),
        box(0.04, 1.0, 0.06, "#fff6e6", { pos: [0.75, 1.52, -1.44] }),
        // つくえ
        box(1.7, 0.05, 0.75, "#d9a86c", { pos: [0, 0.56, 0.35] }),
        box(0.06, 0.54, 0.6, "#b98550", { pos: [-0.78, 0.27, 0.35] }),
        box(0.06, 0.54, 0.6, "#b98550", { pos: [0.78, 0.27, 0.35] }),
        // たな と 本
        box(0.95, 0.04, 0.24, "#c89258", { pos: [-0.85, 1.62, -1.32] }),
        ...["#ff8a6b", "#38b6d8", "#ffd166", "#7bc47f", "#b48be0", "#f4f0e4"].map((c, i) =>
          box(0.07, 0.24 + (i % 3) * 0.03, 0.17, c, {
            pos: [-1.2 + i * 0.09, 1.77, -1.32],
            rot: [0, 0, i === 5 ? -0.18 : 0],
          }),
        ),
        cyl(0.06, 0.12, accent, { pos: [-0.52, 1.7, -1.32] }),
        box(0.5, 0.05, 0.5, accent, { pos: [0, 0.3, -0.28] }),
      ]),
    [accent, wall],
  );
  const lamp = useMemo(() => tableLamp(), []);
  return (
    <>
      <mesh geometry={geo} material={FLAT} />
      <LivePanel
        w={1.1}
        h={1}
        live={false}
        position={[0.75, 1.52, -1.455]}
        draw={(ctx, W, H) => {
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, "#141c4e");
          g.addColorStop(1, "#6a5fae");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = "#fff3c9";
          ctx.beginPath();
          ctx.arc(W * 0.74, H * 0.26, H * 0.09, 0, 7);
          ctx.fill();
          for (let i = 0; i < 24; i += 1) ctx.fillRect((i * 137) % W, (i * 71) % (H * 0.6), 3, 3);
          // やしの 木の 影
          ctx.strokeStyle = "#0d1233";
          ctx.lineCap = "round";
          for (const [x, y] of [
            [0.2, 0.42],
            [0.4, 0.58],
          ] as const) {
            ctx.lineWidth = W * 0.022;
            ctx.beginPath();
            ctx.moveTo(W * (x + 0.02), H);
            ctx.lineTo(W * x, H * y);
            ctx.stroke();
            ctx.lineWidth = W * 0.02;
            for (let k = 0; k < 7; k += 1) {
              const a = Math.PI + (k / 6) * Math.PI;
              ctx.beginPath();
              ctx.moveTo(W * x, H * y);
              ctx.quadraticCurveTo(
                W * x + Math.cos(a) * W * 0.09,
                H * y + Math.sin(a) * H * 0.12,
                W * x + Math.cos(a) * W * 0.16,
                H * y + Math.sin(a) * H * 0.04 + H * 0.05,
              );
              ctx.stroke();
            }
          }
        }}
      />
      <mesh geometry={lamp} material={FLAT} position={[0.66, 0.585, 0.18]} />
      <Prop url="home/plant" position={[-1.35, 0, -1.05]} />
    </>
  );
}

/** 影の 色で ぬる（顔も 服も 分からない 形だけ）。amount 1 = 影、0 = ふつう。 */
export function Shade({ color, children }: { color: string; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color, toneMapped: false }), [color]);
  useFrame(() => {
    ref.current?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = mat;
    });
  });
  return <group ref={ref}>{children}</group>;
}

/** 手に 持つ ノート（表紙に「あなたへ」）。 */
export function GiftBook({
  position,
  rotation,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const geo = useMemo(
    () =>
      merge([
        box(0.34, 0.44, 0.014, "#d85a4a", { pos: [0, 0, 0.026] }),
        box(0.34, 0.44, 0.014, "#d85a4a", { pos: [0, 0, -0.026] }),
        box(0.31, 0.41, 0.04, "#fff6df", { pos: [0.006, 0, 0] }),
        box(0.02, 0.44, 0.066, "#b54438", { pos: [-0.165, 0, 0] }),
      ]),
    [],
  );
  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={geo} material={FLAT} />
      <LivePanel
        w={0.3}
        h={0.4}
        ppm={1400}
        live={false}
        fonts={t("movie.gift")}
        position={[0.012, 0, 0.034]}
        draw={(ctx, W, H) => {
          ctx.fillStyle = "#fff6df";
          roundRect(ctx, W * 0.1, H * 0.2, W * 0.8, H * 0.3, W * 0.05);
          ctx.fill();
          ctx.fillStyle = "#4a3a34";
          ctx.font = `800 ${W * 0.17}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(t("movie.gift"), W / 2, H * 0.39);
          ctx.fillStyle = "#ffd166";
          ctx.beginPath();
          ctx.arc(W / 2, H * 0.72, W * 0.13, 0, 7);
          ctx.fill();
        }}
      />
    </group>
  );
}
