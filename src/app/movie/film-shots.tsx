import { useTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FILM_CLIENT, GROWN, HEROES, type Hero } from "@/app/movie/film-cast";
import { FilmPlanet } from "@/app/movie/film-planet";
import {
  Bubble,
  DAY,
  GiftBook,
  Halo,
  haloTexture,
  LivePanel,
  NIGHT,
  NightCity,
  Shade,
  Sky,
  Stars,
  StudentRoom,
} from "@/app/movie/film-sets";
import { clamp01, FilmCamera, mix, pop, ramp, useAt } from "@/app/movie/film-time";
import { box, FLAT, merge } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby, ensureFont, FONT_FAMILY, makeCanvas, roundRect } from "@/factory/text-canvas";
import { t as ui } from "@/lib/t";
import { RestaurantScene } from "@/stages/life/RestaurantScene";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { Lights } from "@/three/helpers";
import { NexmaxModel, type NexmaxMotion } from "@/three/Nexmax";

const OTHER: Record<Hero, Hero> = { f: "m", m: "f" };

/** 電話が 来た しるし: 緑の 丸と 受話器。まわりに 輪が ひろがる（far の 分まで）。 */
function callMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  far: number,
  t: number,
) {
  const power = ctx.globalAlpha;
  const r = size * (1 + 0.08 * Math.sin(t * 10));
  ctx.lineWidth = size * 0.056;
  ctx.strokeStyle = "#7ff0b0";
  for (let k = 0; k < 3; k += 1) {
    const q = (((t * 0.9 + k / 3) % 1) + 1) % 1;
    ctx.globalAlpha = power * (1 - q) * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, r + q * far, 0, 7);
    ctx.stroke();
  }
  ctx.globalAlpha = power;
  ctx.fillStyle = "#30c26b";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  // 受話器
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.75 + Math.sin(t * 40) * 0.08);
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.lineWidth = r * 0.24;
  ctx.beginPath();
  ctx.arc(0, -r * 0.42, r * 0.62, 0.35, Math.PI - 0.35);
  ctx.stroke();
  ctx.lineWidth = r * 0.42;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.52, -r * 0.2);
    ctx.lineTo(s * r * 0.6, -r * 0.06);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ 1. 夜の 部屋で 電話が 鳴る（0〜6秒） */
function Room({ who }: { who: Hero }) {
  const h = HEROES[who];
  const motion = useAt<ChibiMotion>((t) => (t < 2.5 ? "sitting" : t < 3.7 ? "surprised" : "phone"));
  const face = useAt<Expression>((t) => (t < 2.5 || t > 4.6 ? "normal" : "surprised"));
  // 電話が 鳴る まで、真面目な 顔で パソコンを 見て いる
  const busy = useAt((t) => t < 2.5);
  const body = useRef<THREE.Group>(null);
  const phone = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const look = 1 - ramp(t, 2.3, 2.7);
    body.current?.rotation.set(0.1 * look, -0.36 * look, 0, "YXZ");
    const g = phone.current;
    if (!g) return;
    const ring = t > 2.2 && t < 4.3 ? 1 : 0;
    const up = ramp(t, 4.0, 5.0);
    g.position.set(
      0.38 + 0.04 * up + ring * Math.sin(t * 95) * 0.006,
      0.6 + up * 0.2,
      0.55 + up * 0.12,
    );
    g.rotation.set(-Math.PI / 2 + up * 1.3, 0, 0.25 - up * 0.25);
  });
  return (
    <>
      <color attach="background" args={["#151a3c"]} />
      <hemisphereLight args={["#9aa8f0", "#6a4d55", 0.95]} />
      <directionalLight position={[2.5, 3, -1]} intensity={0.5} color="#b9c8ff" />
      <pointLight position={[0.62, 1.05, 0.4]} intensity={2.2} distance={4} color="#ffc98a" />
      <pointLight position={[0, 0.9, 0.75]} intensity={1.0} distance={2} color="#a8d8ff" />
      <Ring />
      <StudentRoom accent={h.accent} wall={who === "f" ? "#e9b9a4" : "#a9cfdc"} />
      <group ref={body} position={[0, 0.02, -0.22]}>
        <Chibi
          detail="close"
          shadow={false}
          config={{ ...h.now, bag: false, bagStyle: "none", mouth: busy ? "flat" : h.now.mouth }}
          motion={motion}
          expression={face}
          seated
        />
      </group>
      <Prop url="home/laptop" position={[-0.36, 0.585, 0.42]} rotationY={Math.PI - 0.3} />
      <group ref={phone}>
        <LivePanel
          w={0.13}
          h={0.26}
          ppm={1500}
          position={[0, 0, 0.006]}
          draw={(ctx, W, H, t) => {
            const on = t > 2.2;
            ctx.fillStyle = "#1b1f2c";
            roundRect(ctx, 0, 0, W, H, W * 0.16);
            ctx.fill();
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, on ? "#fff3c4" : "#262c44");
            g.addColorStop(1, on ? h.accent : "#262c44");
            ctx.fillStyle = g;
            roundRect(ctx, W * 0.05, H * 0.03, W * 0.9, H * 0.94, W * 0.12);
            ctx.fill();
            // 「2032」は 次の 場面の ベルで はじめて 見せる
            if (on) callMark(ctx, W / 2, H * 0.52, W * 0.24, W * 0.21, t);
          }}
        />
      </group>
      <FilmCamera
        keys={[
          { t: 0, pos: [0.9, 1.45, 3.5], look: [0, 0.86, 0], fov: 37 },
          { t: 2.6, pos: [0.55, 1.3, 3.0], look: [0.03, 0.85, 0], fov: 36 },
          { t: 5.0, pos: [0.3, 1.08, 2.1], look: [0.18, 0.86, 0.2], fov: 36 },
          { t: 6.2, pos: [0.42, 0.82, 1.12], look: [0.42, 0.8, 0.6], fov: 34 },
        ]}
      />
    </>
  );
}
/** 電話の 光（鳴って いる 間、点いたり 消えたり）。 */
function Ring() {
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (light.current)
      light.current.intensity = t < 2.2 ? 0 : 1.3 + Math.sin(t * 9) * 0.7 * (t < 4.3 ? 1 : 0.2);
  });
  return (
    <>
      <pointLight ref={light} position={[0.35, 0.85, 0.75]} distance={3} color="#ffe39a" />
      <Halo
        position={[0.36, 0.68, 0.6]}
        size={0.8}
        color="#ffdf8a"
        at={(t) => (t < 2.2 ? 0 : (0.35 + Math.sin(t * 9) * 0.2) * (1 - ramp(t, 4.0, 4.8)))}
      />
    </>
  );
}

/* ------------------------------------------------------------------ 2. 電話の 画面に 未来の 自分（8秒） */
function roundedHole(w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path();
  const x = -w / 2;
  const y = -h / 2;
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
  return p;
}
function shapeWithHole(W: number, H: number, R: number, w: number, h: number, r: number) {
  const s = new THREE.Shape(roundedHole(W, H, R).getPoints(24));
  s.holes.push(roundedHole(w, h, r));
  return new THREE.ShapeGeometry(s, 24);
}
/** start: この 人が 話しはじめる 時間。 */
function Phone({ who, start }: { who: Hero; start: number }) {
  const h = HEROES[who];
  const lit = 1.5;
  const motion = useAt<ChibiMotion>((t) =>
    // 手を ふるのは、うつった 時に 2人 いっしょに 1回だけ。聞く 間は 動かない（だれの 番か 分かる）
    t < lit - 0.3 ? "idle" : t < 1.9 ? "wave" : t >= start && t < start + 3 ? "talking" : "idle",
  );
  const [frame, wall] = useMemo(
    () => [
      shapeWithHole(1.24, 2.34, 0.2, 1.1, 2.18, 0.15),
      shapeWithHole(14, 14, 0.1, 1.14, 2.24, 0.16),
    ],
    [],
  );
  const veil = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = veil.current;
    if (!m) return;
    const o = 1 - ramp(clock.elapsedTime, lit - 0.1, lit + 0.5);
    (m.material as THREE.MeshBasicMaterial).opacity = o * 0.86;
    m.visible = o > 0.01;
  });
  return (
    <>
      <Sky stops={NIGHT} />
      <Stars />
      <NightCity y={-2.1} z={-7} />
      <Lights preset="night" />
      <pointLight position={[0.8, 1.6, 0.4]} intensity={3} distance={6} color="#ffd9a0" />
      <group position={[0, -1.5, -0.62]} scale={1.3}>
        <Chibi detail="close" shadow={false} config={h.future} build={GROWN} motion={motion} />
      </group>
      {/* 出る 前: 暗い 影だけ */}
      <mesh ref={veil} position={[0, 0, -0.7]}>
        <planeGeometry args={[3, 4]} />
        <meshBasicMaterial color="#1c2050" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={frame} position={[0, 0, 0.02]}>
        <meshBasicMaterial color="#22252f" toneMapped={false} />
      </mesh>
      <mesh geometry={wall} position={[0, 0, 0]}>
        <meshBasicMaterial color={who === "f" ? "#ffb39b" : "#7fcfe4"} toneMapped={false} />
      </mesh>
      <LivePanel
        w={1.1}
        h={2.18}
        ppm={620}
        position={[0, 0, 0.015]}
        draw={(ctx, W, H, t) => {
          const big = 1 - ramp(t, lit, lit + 0.4);
          ctx.textAlign = "center";
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = "rgba(20,14,50,0.7)";
          ctx.shadowBlur = 14;
          const size = W * mix(0.17, 0.33, big);
          ctx.font = `800 ${size}px ${FONT_FAMILY}`;
          ctx.fillText("2032", W / 2, H * mix(0.115, 0.27, big));
          ctx.shadowBlur = 0;
          if (big > 0.02) {
            ctx.globalAlpha = big;
            callMark(ctx, W / 2, H * 0.8, W * 0.13, W * 0.24, t);
            ctx.globalAlpha = 1;
          }
        }}
      />
      <FilmCamera
        keys={[
          { t: 0, pos: [0.25, 0.1, 5.4], look: [0, 0, 0], fov: 34 },
          { t: 1.4, pos: [0, 0, 4.4], look: [0, 0, 0], fov: 34 },
          { t: 6.9, pos: [0, 0.02, 3.7], look: [0, 0, 0], fov: 34 },
          { t: 7.7, pos: [0, 0.0, 0.5], look: [0, 0, -1], fov: 44 },
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ 3. 未来の 2人（夜の 大阪） */
function Terrace() {
  const geo = useMemo(
    () =>
      merge([
        box(9, 0.12, 3.2, "#c9b29a", { pos: [0, -0.06, 0] }),
        box(9, 0.07, 0.09, "#f4ead8", { pos: [0, 0.82, -1.1] }),
        box(9, 0.05, 0.05, "#f4ead8", { pos: [0, 0.12, -1.1] }),
        ...Array.from({ length: 31 }, (_, i) =>
          box(0.035, 0.72, 0.035, "#f4ead8", { pos: [-4.5 + i * 0.3, 0.46, -1.1] }),
        ),
      ]),
    [],
  );
  return <mesh geometry={geo} material={FLAT} />;
}
function Bulbs() {
  return (
    <>
      {Array.from({ length: 15 }, (_, i) => {
        const x = -4.2 + i * 0.6;
        const y = 2.15 + Math.cos((i / 14) * Math.PI * 4) * 0.14;
        return (
          <group key={i}>
            <mesh position={[x, y, -0.9]}>
              <sphereGeometry args={[0.035, 10, 8]} />
              <meshBasicMaterial color="#fff0b8" toneMapped={false} />
            </mesh>
            <Halo
              position={[x, y, -0.88]}
              size={0.42}
              color="#ffcf7a"
              at={(t) => 0.5 + Math.sin(t * 1.7 + i) * 0.1}
            />
          </group>
        );
      })}
    </>
  );
}
function PairSet() {
  return (
    <>
      <Sky stops={NIGHT} />
      <Stars />
      <NightCity y={-3.4} z={-9} />
      <Lights preset="night" />
      <pointLight position={[0, 2.2, 1.2]} intensity={2.2} distance={7} color="#ffdca8" />
      <directionalLight position={[-3, 4, -5]} intensity={1.6} color="#a9b8ff" />
      <directionalLight position={[1.5, 2, 5]} intensity={0.55} color="#fff1dc" />
      <Terrace />
      <Bulbs />
    </>
  );
}
/** 「2032年の 大阪に います。」 */
function Pair() {
  return (
    <>
      <PairSet />
      {(["f", "m"] as const).map((w) => (
        <group
          key={w}
          position={[w === "f" ? -0.48 : 0.48, 0, 0]}
          rotation={[0, w === "f" ? 0.12 : -0.12, 0]}
        >
          <Chibi
            detail="close"
            shadow={false}
            config={HEROES[w].future}
            build={GROWN}
            motion={w === "f" ? "talking" : "wave"}
            phase={w === "f" ? 0 : 1.3}
          />
        </group>
      ))}
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 1.12, 2.0], look: [0, 0.98, 0], fov: 38 },
          { t: 4, pos: [0.35, 1.25, 3.3], look: [0, 0.98, -0.6], fov: 42 },
        ]}
      />
    </>
  );
}
/** 「2032年、大阪で 会いましょう。」ノートを こちらへ 差し出す。 */
function Promise() {
  const book = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const k = ramp(clock.elapsedTime, 0.3, 1.5);
    book.current?.position.set(0, mix(0.5, 0.56, k), mix(0.2, 0.23, k));
    book.current?.rotation.set(-0.12, Math.sin(clock.elapsedTime * 1.3) * 0.05, 0);
  });
  return (
    <>
      <PairSet />
      {(["f", "m"] as const).map((w) => (
        <group
          key={w}
          position={[w === "f" ? -0.4 : 0.4, 0, 0]}
          rotation={[0, w === "f" ? 0.4 : -0.4, 0]}
          // ノートに 近い 方の 手で 持つ ように、女の子は 左右を 入れかえる
          scale={[w === "f" ? -1 : 1, 1, 1]}
        >
          <Chibi
            detail="close"
            shadow={false}
            config={HEROES[w].future}
            build={GROWN}
            motion="point"
            phase={w === "f" ? 0 : 0.7}
          />
        </group>
      ))}
      <group ref={book} scale={1.12}>
        <GiftBook position={[0, 0, 0]} />
        {/* 2人の 後ろに 置く（体の 中に 入ると、光の 板の ふちが 顔に 出る） */}
        <Halo
          position={[0, 0.32, -0.95]}
          size={1.7}
          color="#ffd98a"
          at={(t) => 0.5 * ramp(t, 0.6, 1.6)}
        />
        <BookGlow />
      </group>
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 1.15, 3.5], look: [0, 0.9, 0], fov: 38 },
          { t: 5, pos: [0, 1.12, 2.7], look: [0, 0.94, 0.1], fov: 38 },
        ]}
      />
    </>
  );
}

/** ノートから もれる 光が、2人を あたたかく 照らす。 */
function BookGlow() {
  const light = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = 0.2 * ramp(clock.elapsedTime, 0.6, 1.8);
  });
  return <pointLight ref={light} position={[0, 0.15, 0.25]} distance={2.4} color="#ffcfa6" />;
}

/* ------------------------------------------------------------------ 4. ノートが 町に なる（CG の 見せ場） */
type Word = "densha" | "chumon" | "code" | "bug" | "sekkei" | "kaigi";
type Page = { q?: boolean; words?: Word[] };
const PAGES: Page[] = [
  { q: true },
  { q: true },
  {
    words: ["densha", "chumon"],
  },
  {
    words: ["code", "bug"],
  },
  {
    words: ["sekkei", "kaigi"],
  },
];
const PAGE_W = 5.75;
const PAGE_H = 5.4;
function usePageArt(): THREE.CanvasTexture[] {
  const art = useMemo(
    () =>
      PAGES.map(() => {
        const [c, ctx] = makeCanvas(920, 864);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        return { c, ctx, tex };
      }),
    [],
  );
  useEffect(() => {
    const paper = (ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = "#fbf3df";
      ctx.fillRect(0, 0, 920, 864);
      ctx.strokeStyle = "#cfdceb";
      ctx.lineWidth = 2;
      for (let y = 90; y < 850; y += 54) {
        ctx.beginPath();
        ctx.moveTo(40, y);
        ctx.lineTo(880, y);
        ctx.stroke();
      }
    };
    PAGES.forEach((p, i) => {
      const { ctx, tex } = art[i]!;
      paper(ctx);
      tex.needsUpdate = true;
      if (p.q) {
        void ensureFont("？").then(() => {
          for (let k = 0; k < 26; k += 1) {
            const r = (n: number) => {
              const v = Math.sin(k * 12.9898 + n * 78.233 + i * 39.4) * 43758.5453;
              return v - Math.floor(v);
            };
            ctx.save();
            ctx.translate(90 + r(1) * 740, 130 + r(2) * 650);
            ctx.rotate((r(3) - 0.5) * 0.9);
            ctx.fillStyle = ["#4a4f66", "#6a7090", "#8a5a5a"][k % 3]!;
            ctx.font = `800 ${50 + r(4) * 120}px ${FONT_FAMILY}`;
            ctx.textAlign = "center";
            ctx.fillText("？", 0, 0);
            ctx.restore();
          }
          tex.needsUpdate = true;
        });
        return;
      }
      p.words?.forEach((img, k) => {
        const word = ui(`movie.word.${img}`);
        const el = new Image();
        el.onload = () => {
          void ensureFont(word).then(() => {
            const x = 60 + k * 420;
            const y = 90 + k * 90;
            ctx.save();
            ctx.translate(x + 190, y + 200);
            ctx.rotate(k ? 0.05 : -0.05);
            ctx.fillStyle = "#ffffff";
            ctx.shadowColor = "rgba(80,60,40,0.35)";
            ctx.shadowBlur = 16;
            ctx.fillRect(-195, -195, 390, 390);
            ctx.shadowBlur = 0;
            ctx.drawImage(el, -180, -180, 360, 360);
            ctx.restore();
            drawRuby(ctx, word, x + 190, y + 520, {
              size: 96,
              color: "#3b2f2a",
              rubyColor: "#1979c8",
              align: "center",
            });
            tex.needsUpdate = true;
          });
        };
        el.src = `${import.meta.env.BASE_URL}img/words/${img}.webp`;
      });
    });
  }, [art]);
  return art.map((a) => a.tex);
}
/** 1枚の 紙を めくる（右 → 左）。紙は 少し しなる。 */
function Leaf({
  front,
  back,
  at,
  y,
}: {
  front: THREE.Texture;
  back: THREE.Texture;
  at: number;
  y: number;
}) {
  const geo = useMemo(() => new THREE.PlaneGeometry(PAGE_W, PAGE_H, 24, 1), []);
  const backMap = useMemo(() => {
    const b = back.clone();
    b.wrapS = THREE.RepeatWrapping;
    b.repeat.x = -1;
    return b;
  }, [back]);
  useFrame(({ clock }) => {
    backMap.needsUpdate = clock.elapsedTime < 1.2;
    const k = ramp(clock.elapsedTime, at, at + 0.62);
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i += 1) {
      const u = (i % 25) / 24;
      const v = i < 25 ? 1 : -1;
      const a = Math.PI * k + Math.sin(Math.PI * k) * (1 - u) * 0.7 * -1;
      const lift = Math.sin(Math.PI * k) * 0.25 * u;
      p.setXYZ(
        i,
        Math.cos(a) * u * PAGE_W,
        (v * PAGE_H) / 2,
        Math.sin(Math.max(a, 0)) * u * PAGE_W * 0.75 + lift + mix(y, 0.12 - y, k),
      );
    }
    p.needsUpdate = true;
  });
  return (
    <>
      <mesh geometry={geo}>
        <meshBasicMaterial map={front} toneMapped={false} side={THREE.FrontSide} />
      </mesh>
      <mesh geometry={geo}>
        <meshBasicMaterial map={backMap} toneMapped={false} side={THREE.BackSide} />
      </mesh>
    </>
  );
}
/** はじめは「？」→ めくると 言葉 → 地図の ページ → 建物が 立ち上がる → 丸い 町に なる。 */
const RISE = 5.0;
const CURL = 7.6;
function Book() {
  const tex = usePageArt();
  const group = useRef<THREE.Group>(null);
  const world = useRef<THREE.Group>(null);
  const cover = useMemo(
    () =>
      merge([
        box(PAGE_W * 2 + 0.5, PAGE_H + 0.4, 0.12, "#d85a4a", { pos: [0, 0, -0.14] }),
        box(PAGE_W * 2 + 0.1, PAGE_H + 0.06, 0.07, "#efe2c4", { pos: [0, 0, -0.06] }),
      ]),
    [],
  );
  const fly = useRef<THREE.Group>(null);
  const nex = useAt<NexmaxMotion>((t) =>
    t > RISE + 2.3 && t < RISE + 3.1 ? "jump" : t > RISE - 0.6 ? "dash" : "wave",
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const away = ramp(t, CURL + 0.1, CURL + 1.8);
    group.current?.position.set(0, 0, -away * 9);
    if (group.current) group.current.visible = away < 0.99;
    const w = world.current;
    if (w) {
      w.visible = t > 3.9;
      const c = ramp(t, CURL, CURL + 2.4);
      w.position.z = mix(0.13, 1.4, c) - mix(PLANET_FLAT, 0, c);
      w.rotation.z = c * 0.35 + Math.max(0, t - CURL - 2) * 0.1;
      w.scale.setScalar(mix(1, 1.35, c));
      w.rotation.x = c * 1.42;
    }
    if (fly.current) {
      const a = (t - RISE) * 1.7 - 1.2;
      const k = ramp(t, RISE - 0.8, RISE);
      fly.current.visible = t > RISE - 0.8 && t < CURL + 1.6;
      fly.current.position.set(
        Math.sin(a) * 3.1 * k,
        Math.cos(a) * 1.5 - 0.6,
        1.5 + (1 - k) * 4 + Math.sin(t * 3) * 0.1,
      );
      fly.current.rotation.set(Math.PI / 2, 0, 0);
      fly.current.rotateY(a + Math.PI / 2);
    }
  });
  return (
    <>
      <Sky stops={BOOK_SKY} />
      <Lights preset="room" />
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <group ref={group}>
          <mesh geometry={cover} material={FLAT} />
          <mesh position={[-PAGE_W / 2, 0, 0.0]}>
            <planeGeometry args={[PAGE_W, PAGE_H]} />
            <meshBasicMaterial map={tex[0]} toneMapped={false} />
          </mesh>
          <mesh position={[PAGE_W / 2, 0, 0.0]}>
            <planeGeometry args={[PAGE_W, PAGE_H]} />
            <meshBasicMaterial color="#fbf3df" toneMapped={false} />
          </mesh>
          <Leaf front={tex[1]!} back={tex[2]!} at={1.0} y={0.09} />
          <Leaf front={tex[3]!} back={tex[4]!} at={2.3} y={0.06} />
          <MapLeaf />
        </group>
        <group ref={world}>
          <FilmPlanet
            state={(t) => ({
              bend: ramp(t, CURL, CURL + 2.4),
              grow: clamp01((t - RISE) / 2.2),
              ink: clamp01((t - RISE - 0.5) / 2.0),
              light: 1,
            })}
          />
        </group>
        <group ref={fly}>
          <group scale={0.62}>
            <NexmaxModel motion={nex} face="happy" />
          </group>
        </group>
        <Sparks from={RISE} to={CURL + 2.6} />
      </group>
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 7.6, 5.0], look: [0, 0, 0.35], fov: 42 },
          { t: 3.4, pos: [0, 7.0, 5.4], look: [0, 0, 0.3], fov: 42 },
          { t: 5.2, pos: [-1.6, 3.6, 5.4], look: [0, 0.1, 0.4], fov: 42 },
          { t: 7.5, pos: [1.7, 2.6, 5.0], look: [0, 0.4, 0], fov: 42 },
          { t: 10.2, pos: [0, 2.3, 7.6], look: [0, 1.5, 0], fov: 42 },
          { t: 12, pos: [0, 2.2, 7.2], look: [0, 1.5, 0], fov: 42 },
        ]}
      />
    </>
  );
}
const PLANET_FLAT = 1.76 * 0;
const BOOK_SKY: [number, string][] = [
  [0, "#7cc6f5"],
  [0.42, "#cdeafc"],
  [0.5, "#fff1dc"],
  [0.62, "#f3d2ac"],
  [1, "#d9a878"],
];
/** 白い 紙に かわる（地図の ページ）。 */
function MapLeaf() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const k = ramp(clock.elapsedTime, 3.5, 4.0);
    m.visible = k > 0;
    (m.material as THREE.MeshBasicMaterial).opacity = k;
  });
  return (
    <mesh ref={ref} position={[0, 0, 0.125]}>
      <planeGeometry args={[PAGE_W * 2, PAGE_H]} />
      <meshBasicMaterial color="#fbf3df" transparent toneMapped={false} />
    </mesh>
  );
}
/** 建物が 出る ときの 光の 粒。 */
function Sparks({ from, to }: { from: number; to: number }) {
  const N = 420;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    return g;
  }, []);
  const ref = useRef<THREE.Points>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const p = geo.getAttribute("position");
    for (let i = 0; i < N; i += 1) {
      const r = (n: number) => {
        const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      const x = (r(1) - 0.5) * 11;
      const y = (r(2) - 0.5) * 5;
      const born = from + (Math.hypot(x, y * 1.6) / 6) * 1.6 + r(3) * 0.5;
      const life = (t - born) / 1.6;
      const on = life > 0 && life < 1;
      p.setXYZ(i, x + Math.sin(t * 2 + i) * 0.1, y, on ? 0.2 + life * (1 + r(4) * 1.6) : -50);
    }
    p.needsUpdate = true;
    if (ref.current)
      (ref.current.material as THREE.PointsMaterial).opacity = 0.95 * (1 - ramp(t, to - 0.6, to));
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial
        size={0.2}
        map={haloTexture()}
        color="#ffe08a"
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/* ------------------------------------------------------------------ 5. 昼の 町（ここは ネクストシティ大阪です） */
function Petals({ count = 90 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const m = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i += 1) {
      const r = (n: number) => {
        const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      m.position.set(
        ((r(1) * 12 + t * (0.5 + r(4) * 0.5)) % 12) - 6,
        3.4 - ((r(2) * 6.8 + t * (0.35 + r(5) * 0.3)) % 6.8),
        r(3) * 5 - 0.5,
      );
      m.rotation.set(t * 1.4 + i, t + i * 2, i);
      m.scale.setScalar(0.035 + r(6) * 0.03);
      m.updateMatrix();
      ref.current?.setMatrixAt(i, m.matrix);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <circleGeometry args={[1, 6]} />
      <meshBasicMaterial color="#ffc3d8" side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}
function Puffs() {
  const at = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const s = (n: number) => Math.abs(Math.sin(i * 7.31 + n * 3.7));
        const side = i % 2 ? 1 : -1;
        return [
          side * (2.9 + s(1) * 4.2),
          -2.6 + s(2) * 1.7,
          -2.5 + s(3) * 3,
          0.5 + s(4) * 0.75,
        ] as const;
      }),
    [],
  );
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.x = Math.sin(clock.elapsedTime * 0.25) * 0.4;
  });
  return (
    <group ref={ref}>
      {at.map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]} scale={[s * 1.25, s * 0.85, s]}>
          <sphereGeometry args={[1, 20, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}
function GlobeDay() {
  const g = useRef<THREE.Group>(null);
  const n = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (g.current) g.current.rotation.set(0.1, 0.6 - t * 0.17, 0);
    const a = t * 0.8 - 1.9;
    n.current?.position.set(Math.sin(a) * 2.75, 0.75 + Math.sin(t * 1.4) * 0.2, Math.cos(a) * 2.75);
    if (n.current) n.current.rotation.set(0, a + Math.PI / 2, -0.15);
  });
  return (
    <>
      <Sky stops={DAY} />
      <Lights preset="day" />
      <group ref={g}>
        <FilmPlanet state={() => ({ bend: 1, grow: 1, ink: 1, light: 1 })} />
      </group>
      <group ref={n}>
        <group scale={0.42}>
          <NexmaxModel motion="dash" face="happy" />
        </group>
      </group>
      <Puffs />
      <Petals />
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 0.7, 7.6], look: [0, 0.1, 0], fov: 38 },
          { t: 4.4, pos: [0, 0.4, 6.4], look: [0, 0.05, 0], fov: 38 },
          { t: 5.4, pos: [0, 0.35, 2.05], look: [0, 0.1, 0], fov: 46 },
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ 6. AI が 作る・人が 聞く */
const CODE = [
  "const shop = new App();",
  "menu.add(curry);",
  "page.show(photo);",
  "cart.pay();",
  "deploy();",
];
function drawApp(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const round = t > 9.4 ? 2 : 1;
  const s = round === 1 ? t - 0.7 : t - 9.4;
  ctx.fillStyle = "#18213f";
  roundRect(ctx, 0, 0, W, H, H * 0.05);
  ctx.fill();
  const build = clamp01(s / 1.5);
  if (build < 1) {
    ctx.font = `700 ${H * 0.07}px monospace`;
    const n = Math.max(0, Math.floor(build * 150));
    for (let i = 0; i < 9; i += 1) {
      const line = CODE[i % CODE.length]!;
      const c = Math.max(0, Math.min(line.length, n - i * 15));
      ctx.fillStyle = ["#7ff0b0", "#8fd3ff", "#ffd98a"][i % 3]!;
      ctx.fillText(line.slice(0, c), W * 0.06, H * (0.13 + i * 0.095));
    }
    return;
  }
  // できた アプリ。1回目は ごちゃごちゃ、2回目は 写真が 大きくて 分かりやすい
  const k = pop(s, 1.5, 0.4);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(k, k);
  ctx.translate(-W / 2, -H / 2);
  ctx.fillStyle = "#fffaf0";
  roundRect(ctx, W * 0.03, H * 0.05, W * 0.94, H * 0.9, H * 0.04);
  ctx.fill();
  if (round === 1) {
    for (let y = 0; y < 7; y += 1)
      for (let x = 0; x < 9; x += 1) {
        ctx.fillStyle = ["#9fb4ff", "#c9d3e6", "#ff9d9d", "#b7e4c7", "#ffe08a"][
          (x * 3 + y * 7) % 5
        ]!;
        ctx.fillRect(W * (0.055 + x * 0.1), H * (0.1 + y * 0.118), W * 0.088, H * 0.09);
        ctx.fillStyle = "#5a6480";
        for (let l = 0; l < 3; l += 1)
          ctx.fillRect(
            W * (0.062 + x * 0.1),
            H * (0.115 + y * 0.118 + l * 0.022),
            W * (0.03 + ((x + l) % 3) * 0.02),
            H * 0.008,
          );
      }
  } else {
    ctx.fillStyle = "#ff9d6b";
    roundRect(ctx, W * 0.07, H * 0.1, W * 0.52, H * 0.8, H * 0.05);
    ctx.fill();
    // カレーの 皿
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(W * 0.33, H * 0.5, W * 0.21, H * 0.26, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#a8622a";
    ctx.beginPath();
    ctx.ellipse(W * 0.37, H * 0.52, W * 0.14, H * 0.19, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff6e0";
    ctx.beginPath();
    ctx.ellipse(W * 0.25, H * 0.47, W * 0.09, H * 0.15, 0.3, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#ff8a3c";
    for (const [x, y] of [
      [0.36, 0.45],
      [0.42, 0.55],
      [0.35, 0.6],
    ] as const) {
      ctx.beginPath();
      ctx.arc(W * x, H * y, H * 0.035, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = "#30c26b";
    roundRect(ctx, W * 0.64, H * 0.6, W * 0.28, H * 0.22, H * 0.1);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(W * 0.755, H * 0.65);
    ctx.lineTo(W * 0.755, H * 0.77);
    ctx.lineTo(W * 0.82, H * 0.71);
    ctx.fill();
    ctx.fillStyle = "#ff6b81";
    ctx.beginPath();
    const hx = W * 0.78;
    const hy = H * 0.36;
    const q = H * 0.13 * (1 + 0.08 * Math.sin(t * 6));
    ctx.moveTo(hx, hy + q);
    ctx.bezierCurveTo(hx - q * 1.8, hy - q * 0.2, hx - q * 0.7, hy - q * 1.4, hx, hy - q * 0.4);
    ctx.bezierCurveTo(hx + q * 0.7, hy - q * 1.4, hx + q * 1.8, hy - q * 0.2, hx, hy + q);
    ctx.fill();
  }
  ctx.restore();
}
function Work() {
  const set = useMemo(
    () =>
      merge([
        box(10, 0.1, 7, "#e2c9a4", { pos: [0, -0.05, 0] }),
        box(10, 3.6, 0.1, "#cfe8f2", { pos: [0, 1.8, -2.2] }),
        box(10, 0.5, 0.12, "#8fc3d6", { pos: [0, 0.25, -2.18] }),
        box(2.9, 1.78, 0.08, "#2a3350", { pos: [0, 1.75, -2.08] }),
        box(2.6, 0.06, 0.8, "#f4e3c6", { pos: [0, 0.52, 0.1] }),
        box(0.1, 0.5, 0.6, "#c89b68", { pos: [-1.1, 0.25, 0.1] }),
        box(0.1, 0.5, 0.6, "#c89b68", { pos: [1.1, 0.25, 0.1] }),
      ]),
    [],
  );
  const client = useAt<ChibiMotion>((t) =>
    t < 6.6 ? "idle" : t < 9.0 ? "talking" : t < 11.3 ? "idle" : "cheer",
  );
  const clientFace = useAt<Expression>((t) =>
    t < 2.4 ? "normal" : t < 6.4 ? "thinking" : "happy",
  );
  const girl = useAt<ChibiMotion>((t) =>
    t < 4.6 ? "idle" : t < 6.6 ? "raise" : t < 9.2 ? "writing" : t < 11.3 ? "idle" : "cheer",
  );
  const boy = useAt<ChibiMotion>((t) => (t < 9 ? "idle" : t < 11.3 ? "point" : "cheer"));
  const nex = useAt<NexmaxMotion>((t) =>
    (t > 0.6 && t < 2.3) || (t > 9.3 && t < 11) ? "run" : t > 11.3 ? "wave" : "idle",
  );
  return (
    <>
      <color attach="background" args={["#d6eef6"]} />
      <Lights preset="room" />
      <mesh geometry={set} material={FLAT} />
      <Prop url="home/plant" position={[-3.1, 0, -1.6]} scale={1.3} />
      <Prop url="home/plant" position={[3.2, 0, -1.6]} scale={1.3} />
      <Prop url="home/laptop" position={[0, 0.55, 0.05]} />
      <LivePanel w={2.7} h={1.6} ppm={360} position={[0, 1.75, -2.03]} draw={drawApp} />
      <Halo
        position={[0, 1.75, -1.9]}
        size={4.6}
        color="#ffd98a"
        at={(t) => 0.4 * (1 - Math.abs(clamp01((t - 10.8) / 1.4) * 2 - 1))}
      />
      <group position={[0, 0, -0.75]} scale={0.95}>
        <NexmaxModel motion={nex} face="happy" />
      </group>
      <group position={[-1.95, 0, 0.15]} rotation={[0, 0.95, 0]}>
        <Chibi
          detail="close"
          shadow={false}
          config={FILM_CLIENT}
          motion={client}
          expression={clientFace}
        />
      </group>
      {/* 2人は 同じ 奥行きに ならべる（いつも 同じ 大きさ） */}
      <group position={[1.35, 0, 0.1]} rotation={[0, -0.72, 0]}>
        <Chibi
          detail="close"
          shadow={false}
          config={{ ...HEROES.f.now, bag: false, bagStyle: "none" }}
          motion={girl}
          expression="happy"
          holding={girl === "writing" ? "notebook" : undefined}
        />
      </group>
      <group position={[2.05, 0, 0.1]} rotation={[0, -0.72, 0]}>
        <Chibi
          detail="close"
          shadow={false}
          config={{ ...HEROES.m.now, bag: false, bagStyle: "none" }}
          motion={boy}
          expression="happy"
        />
      </group>
      <Bubble text="？" at={2.6} until={4.5} position={[-1.65, 1.75, 0.3]} size={0.2} />
      <Bubble
        text={ui("movie.ask")}
        at={4.8}
        until={6.9}
        position={[1.15, 1.75, 0.5]}
        size={0.17}
        tail="right"
      />
      <Bubble
        text={ui("movie.answer")}
        at={7.0}
        until={9.2}
        position={[-1.35, 1.78, 0.4]}
        size={0.18}
      />
      <Bubble text={ui("movie.nice")} at={11.4} position={[-1.35, 1.95, 0.4]} size={0.2} />
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 1.5, 4.6], look: [0, 1.25, -0.6], fov: 42 },
          { t: 2.2, pos: [0, 1.45, 3.9], look: [0, 1.3, -0.8], fov: 42 },
          { t: 3.1, pos: [-0.9, 1.35, 3.0], look: [-1.5, 1.05, 0], fov: 42 },
          { t: 4.3, pos: [-0.8, 1.35, 2.9], look: [-1.5, 1.05, 0], fov: 42 },
          { t: 5.1, pos: [0.7, 1.35, 3.1], look: [1.2, 1.1, 0], fov: 42 },
          { t: 6.6, pos: [0.6, 1.35, 3.1], look: [1.15, 1.1, 0], fov: 42 },
          { t: 7.6, pos: [-0.1, 1.42, 4.1], look: [-0.1, 1.2, 0], fov: 42 },
          { t: 9.2, pos: [0, 1.45, 4.2], look: [0, 1.25, -0.5], fov: 42 },
          { t: 13, pos: [0, 1.5, 4.5], look: [0, 1.25, -0.5], fov: 42 },
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ 6.5 はじめて 言葉が 通じた（さくら食堂） */
/** 店は アプリの さくら食堂の まま。男の子を 正面から 撮る（アプリの カメラは 後ろからなので）。 */
/** 「はい！」（49.2秒の 鐘）。ふきだし・笑顔・光を いっしょに 出す。 */
const YES = 2.42;
function Please() {
  const motion = useAt<ChibiMotion>((t) => (t < 0.45 ? "sitting" : "sit-raise"));
  const face = useAt<Expression>((t) => (t < 0.45 ? "thinking" : t < YES ? "normal" : "happy"));
  const config = {
    ...HEROES.m.now,
    outfit: "suit" as const,
    suit: "#26314f",
    tie: "#1f86b8",
    bag: false,
    shoeType: "leather" as const,
    shoes: "#2a2422",
  };
  return (
    <>
      <RestaurantScene />
      <group
        // いすの 座る 面の 高さに 上げる
        position={[1.0, 0.17, -0.6]}
        rotation={[0, -Math.PI / 2 + 0.6, 0]}
        // カメラに 近い 方の 手を 上げる ように、左右を 入れかえる
        scale={[-1, 1, 1]}
      >
        <Chibi
          detail="close"
          shadow={false}
          config={{ ...config, bagStyle: "none" }}
          motion={motion}
          expression={face}
          build={{ head: 1, leg: 1, arm: 1.3, wide: 1 }}
          seated
        />
      </group>
      <Bubble
        text={ui("movie.yes")}
        at={YES}
        position={[0.12, 1.72, -1.6]}
        size={0.17}
        tail="left"
      />
      <Halo
        position={[0.95, 1.0, -0.9]}
        size={2.6}
        color="#ffd98a"
        at={(t) => 0.28 * ramp(t, YES, YES + 0.5)}
      />
      <FilmCamera
        keys={[
          { t: 0, pos: [0.42, 1.5, 1.35], look: [0.8, 0.95, -0.7], fov: 40 },
          { t: 1.3, pos: [0.38, 1.52, 1.35], look: [0.72, 1.0, -0.7], fov: 40 },
          { t: 3.5, pos: [0.3, 1.6, 1.75], look: [0.5, 1.02, -0.9], fov: 42 },
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ 7. 夜の 町の 明かり */
/** 言葉が 1つ 通じて、はじめの 明かりが つく。 */
function FirstLight() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => g.current?.rotation.set(0.14, -0.05 + clock.elapsedTime * 0.05, 0));
  return (
    <>
      <Sky stops={NIGHT_DEEP} />
      <Stars />
      <group ref={g}>
        <FilmPlanet
          night
          state={(t) => ({ bend: 1, grow: 1, ink: 1, light: 0.16 * ramp(t, 0.7, 3.2) })}
        />
      </group>
      <FilmCamera
        keys={[
          { t: 0, pos: [0.2, 0.45, 3.5], look: [0.1, 0.35, 0], fov: 38 },
          { t: 3.6, pos: [0, 0.4, 5.4], look: [0, 0.1, 0], fov: 38 },
        ]}
      />
    </>
  );
}
const NIGHT_DEEP: [number, string][] = [
  [0, "#0b1036"],
  [0.5, "#1c2560"],
  [0.75, "#3a3482"],
  [1, "#1a1a4a"],
];
/** 町の 名前の ロゴ（scripts/film/title-logo.mjs が 作る）。 */
const LOGO = { url: "img/story/title-city.webp", w: 6.2, h: 1.984, y: 1.98 };
/** 全部の 窓に 明かりが ついて、光が 空へ のぼり、町の 名前に なる。 */
function Finale() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    g.current?.rotation.set(0.12, -0.9 + t * 0.14, 0);
    g.current?.position.set(0, mix(0, -0.95, ramp(t, 2.8, 4.6)), 0);
  });
  return (
    <>
      <Sky stops={NIGHT_DEEP} />
      <Stars />
      <group ref={g}>
        <FilmPlanet
          night
          state={(t) => ({ bend: 1, grow: 1, ink: 1, light: mix(0.3, 1.05, clamp01(t / 3.4)) })}
        />
      </group>
      <LightTitle at={3.2} />
      <Logo />
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 0.5, 4.6], look: [0, 0.15, 0], fov: 38 },
          { t: 4.6, pos: [0, 0.35, 7.4], look: [0, 0.35, 0], fov: 38 },
          { t: 8, pos: [0, 0.35, 7.0], look: [0, 0.35, 0], fov: 38 },
        ]}
      />
    </>
  );
}
/** 光の つぶが 集まった あとに、くっきり 出る 町の 名前。左から 右へ 光が 走る。 */
function Logo() {
  const map = useTexture(import.meta.env.BASE_URL + LOGO.url);
  const mat = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: { map: { value: map }, show: { value: 0 }, sweep: { value: -1 } },
      vertexShader:
        "varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform sampler2D map; uniform float show, sweep; varying vec2 v;
        void main(){ vec4 c=texture2D(map,v);
          float k=smoothstep(0.,.25,show*1.25-v.x);
          float s=exp(-pow((v.x+v.y*.12-sweep)*13.,2.));
          c.rgb+=vec3(1.,.96,.8)*s*.55*step(.75,c.r);
          gl_FragColor=vec4(c.rgb,c.a*k);
          #include <colorspace_fragment>
        }`,
    });
  }, [map]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    mat.uniforms.show!.value = ramp(t, 4.5, 5.7);
    mat.uniforms.sweep!.value = -0.2 + clamp01((t - 5.5) / 1.1) * 1.5;
  });
  return (
    <mesh position={[0, LOGO.y, 0.55]} material={mat}>
      <planeGeometry args={[LOGO.w, LOGO.h]} />
    </mesh>
  );
}
function LightTitle({ at }: { at: number }) {
  const N = 5200;
  const state = useRef<Float32Array | null>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3).fill(-90), 3));
    return g;
  }, []);
  const logo = useTexture(import.meta.env.BASE_URL + LOGO.url);
  useEffect(() => {
    const [c, ctx] = makeCanvas(1000, 320);
    ctx.drawImage(logo.image as HTMLImageElement, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const on: number[] = [];
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 200 && d[i - 1]! > 90) on.push((i - 3) / 4);
    const out = new Float32Array(N * 2);
    for (let i = 0; i < N; i += 1) {
      const k = on[Math.floor(((i * 0.61803) % 1) * on.length)]!;
      out[i * 2] = ((k % c.width) / c.width - 0.5) * LOGO.w;
      out[i * 2 + 1] = LOGO.y + (0.5 - Math.floor(k / c.width) / c.height) * LOGO.h;
    }
    state.current = out;
  }, [logo]);
  const mat = useRef<THREE.PointsMaterial>(null);
  useFrame(({ clock }) => {
    const target = state.current;
    if (!target) return;
    const t = clock.elapsedTime;
    // 字が くっきり 出たら、つぶは 消える
    if (mat.current) mat.current.opacity = 1 - 0.94 * ramp(t, 4.9, 5.8);
    const p = geo.getAttribute("position");
    for (let i = 0; i < N; i += 1) {
      const r = (n: number) => {
        const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
        return s - Math.floor(s);
      };
      const k = ramp(t, at + r(1) * 1.1, at + 1.3 + r(1) * 1.1);
      if (t < at + r(1) * 1.1) {
        p.setXYZ(i, 0, 0, -90);
        continue;
      }
      const a = r(2) * Math.PI * 2;
      const rad = 1.7 * Math.sqrt(r(3));
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad - 0.7;
      const swirl = Math.sin(k * Math.PI);
      p.setXYZ(
        i,
        mix(sx, target[i * 2]!, k) + swirl * Math.sin(a * 3) * 0.7,
        mix(sy, target[i * 2 + 1]!, k) + swirl * 0.35,
        mix(1.7, 0.6, k) + swirl * 0.5,
      );
    }
    p.needsUpdate = true;
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial
        ref={mat}
        size={0.07}
        map={haloTexture()}
        color="#ffd873"
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/* ------------------------------------------------------------------ 8. 2人の 影が 1つに なる → 朝 → 自分を つくる */
function Merge() {
  const f = useRef<THREE.Group>(null);
  const m = useRef<THREE.Group>(null);
  const one = useRef<THREE.Group>(null);
  const bg = useThree((s) => s.scene);
  const warm = useMemo(
    () => [new THREE.Color("#2a2a6e"), new THREE.Color("#ff9f7a"), new THREE.Color("#fff6dc")],
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const k = ramp(t, 0.2, 1.9);
    f.current?.position.set(mix(-0.85, 0, k), 0, 0);
    m.current?.position.set(mix(0.85, 0, k), 0, -0.02);
    const swap = t > 1.85;
    if (f.current) f.current.visible = !swap;
    if (m.current) m.current.visible = !swap;
    if (one.current) one.current.visible = swap;
    const c = new THREE.Color()
      .copy(warm[0]!)
      .lerp(warm[1]!, ramp(t, 0, 2))
      .lerp(warm[2]!, ramp(t, 1.8, 4.2));
    bg.background = c;
  });
  return (
    <>
      <Halo
        position={[0, 0.9, -1.2]}
        size={5.2}
        color="#ffe9b0"
        at={(t) => 0.35 + 0.55 * ramp(t, 0, 2)}
      />
      <Shade color="#2b2450">
        <group ref={f}>
          <Chibi
            detail="close"
            shadow={false}
            config={HEROES.f.future}
            build={GROWN}
            motion="walk"
          />
        </group>
        <group ref={m}>
          <Chibi
            detail="close"
            shadow={false}
            config={HEROES.m.future}
            build={GROWN}
            motion="walk"
            phase={0.4}
          />
        </group>
        <group ref={one}>
          <Chibi
            detail="close"
            shadow={false}
            config={{
              ...HEROES.f.future,
              hairStyle: "pixie",
              accessory: "none",
              height: 172,
              bag: true,
            }}
            motion="idle"
          />
        </group>
      </Shade>
      <Halo
        position={[0, 0.85, 0.7]}
        size={4.4}
        color="#ffffff"
        at={(t) => 1 - Math.min(1, Math.abs(t - 1.9) / 0.55)}
      />
      <LivePanel
        w={0.6}
        h={0.6}
        ppm={700}
        live={false}
        fonts="？"
        position={[0, 0.93, 0.62]}
        scaleAt={(t) => pop(t, 2.4)}
        draw={(ctx, W, H) => {
          ctx.font = `800 ${H * 0.7}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillStyle = "#ffd873";
          ctx.fillText("？", W / 2, H * 0.76);
        }}
      />
      <FilmCamera
        keys={[
          { t: 0, pos: [0, 0.95, 3.6], look: [0, 0.8, 0], fov: 38 },
          { t: 4.5, pos: [0, 1.0, 3.2], look: [0, 0.86, 0], fov: 38 },
        ]}
      />
    </>
  );
}

/** 場面の 一覧（/factory?film=<名前>）。順番と 長さは scripts/film/timeline.mjs。 */
export const FILM_SHOTS: Record<string, () => React.ReactNode> = {
  "room-f": () => <Room who="f" />,
  "room-m": () => <Room who="m" />,
  "phone-f": () => <Phone who="f" start={1.9} />,
  "phone-m": () => <Phone who={OTHER.f} start={4.7} />,
  pair: () => <Pair />,
  book: () => <Book />,
  "globe-day": () => <GlobeDay />,
  work: () => <Work />,
  please: () => <Please />,
  "first-light": () => <FirstLight />,
  finale: () => <Finale />,
  promise: () => <Promise />,
  merge: () => <Merge />,
};
