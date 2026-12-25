import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { PartsArt } from "@/factory/art-parts";
import { FLAT } from "@/factory/kit";
import { ShopStreet } from "@/factory/shop-street";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { loadRate, usdToYen, type Rate } from "@/lib/rate";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  AISLE_X,
  CASHIER_LOOK,
  CASHIER_POS,
  DOOR_X,
  FRONT_Z,
  FUDA_POS,
  glassGeometry,
  hangerGeometry,
  HANKO_X,
  HANKO_Z,
  HYAKKIN_BLOCKS,
  HYAKKIN_WALK,
  kasaGeometry,
  MYOJI,
  PINK,
  REGI_X,
  REGI_Y,
  REGI_Z,
  ROOM_D,
  ROOM_W,
  roomGeometry,
  spongeGeometry,
  TANA_Z,
  TENIN_LOOK,
  TENIN_POS,
  WALL_H,
} from "@/stages/life/hyakkin-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { V3 } from "@/three/layout";

/**
 * 100円ショップ。docs/design/27_買い物と印鑑.md。形は hyakkin-parts.ts。
 * 値段の 札・通路の 番号・はんこの 名字・レジの 金額・2つの 国の 値段は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: door（外の 歩道）・aisle（通路の 前）・hanko（はんこの たなの 前）・regi（レジの 前）
 *   アップ: fuda・tenin・nefuda（傘の 札）・hanko-tana・cashier・kuraberu（店の 前の、2つの 国の 値段の 板）
 *   押せる 物: fuda・tenin・tana-1・tana-2・tana-3・hanko-tana・cashier
 *   演出（fx）: on-counter（レジに 3つ おく）・total（レジの 画面に 金額）・paid（買った 物を 袋に 入れた）・
 *     kuraberu（値段の 板を 出す。この ときだけ 今の レートを 読む。src/lib/rate.ts）
 */

const INK = "#3b2c23";
const RED = "#c8382e";
const TAG_Z = TANA_Z + 0.02;
/** 通路の 札（番号と、売って いる 物）。 */
const AISLES: { no: UiKey; what: UiKey; bg: string }[] = [
  { no: "hyakkin.a1", what: "hyakkin.a1what", bg: "#2f7d55" },
  { no: "hyakkin.a2", what: "hyakkin.a2what", bg: "#2f6fb0" },
  { no: "hyakkin.a3", what: "hyakkin.a3what", bg: "#7a4aa0" },
];
const KASA = ["#c8382e", "#2f6fb0", "#2f7d55", "#e2a13a", "#7a4aa0"];
/** 値段を くらべる 板（店の 前の 歩道）。 */
const KURABERU: V3 = [-1.4, 1.95, 5.0];
/** カンボジアの 同じ 店の 値段（tomy さん 2026-12-23）。 */
const KH_USD = 1.9;

/** 植木（入口の 右）。 */
const GREENS: GreenAt[] = [{ p: [4.05, 0, 3.3], s: 0.9, kind: "leafy" }];

export function HyakkinScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [DOOR_X, 0, 5.4], yaw: Math.PI },
      aisle: { pos: [-0.6, 0, 0.6], yaw: Math.PI },
      hanko: { pos: [-2.6, 0, 0.05], yaw: -Math.PI / 2 },
      regi: { pos: [1.0, 0, 0.75], yaw: Math.PI / 2 },
    },
    walk: HYAKKIN_WALK,
    blocks: HYAKKIN_BLOCKS,
    shots: {
      fuda: { pos: [FUDA_POS[0], 1.3, 4.95], look: [FUDA_POS[0], 0.98, FUDA_POS[2]], fov: 52 },
      tenin: { pos: [-2.0, 1.3, 1.45], look: [-2.1, 0.62, -0.55], fov: 48 },
      nefuda: {
        pos: [AISLE_X[2], 1.35, -1.9],
        look: [AISLE_X[2], 0.98, TAG_Z],
        fov: 48,
        fit: { width: 1.1, drop: 0 },
      },
      "hanko-tana": {
        pos: [-1.25, 1.2, HANKO_Z],
        look: [HANKO_X, 0.85, HANKO_Z],
        fov: 50,
        fit: { width: 1.7, drop: 0.37 },
      },
      cashier: { pos: [1.15, 1.6, 1.75], look: [3.0, 0.98, 0.45], fov: 48 },
      kuraberu: {
        pos: [KURABERU[0], 1.6, 8.35],
        look: [KURABERU[0], 1.45, 5.0],
        fov: 50,
        fit: { width: 2.7, drop: 0.5 },
      },
    },
    camera: { mode: "follow", distance: 3.4, height: 2.3 },
    bounds: { minX: -4.35, maxX: 4.35, minZ: -3.8, maxZ: 13, maxY: WALL_H - 0.3 },
    showPlayer: true,
  });
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const sectionId = usePlay((s) => s.sectionId);
  const [items, setItems] = useState(false);
  const [total, setTotal] = useState(false);
  const [kuraberu, setKuraberu] = useState(false);
  const [rate, setRate] = useState<Rate | null>(null);
  useEffect(() => {
    let alive = true;
    const off = onFx((id) => {
      if (id === "on-counter") setItems(true);
      if (id === "total") setTotal(true);
      if (id === "paid") setItems(false);
      if (id === "kuraberu") {
        setKuraberu(true);
        void loadRate().then((r) => alive && setRate(r));
      }
    });
    return () => {
      alive = false;
      off();
    };
  }, []);
  const geo = useMemo(
    () => ({
      room: roomGeometry(),
      glass: glassGeometry(),
      sponge: spongeGeometry(),
      hanger: hangerGeometry(),
      kasa: KASA.map((c) => kasaGeometry(c)),
    }),
    [],
  );
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.07,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [geo.room, geo.glass, geo.sponge, geo.hanger, ...geo.kasa]) g.dispose();
      glassMat.dispose();
    },
    [geo, glassMat],
  );
  /** 通路の たなは、3つとも 押せる（ちがう 通路を 押したら、台本が「不正解」と 言う）。 */
  const picking = waiting?.startsWith("click:tana-") ?? false;
  const atRegi = sectionId === "s04-regi";
  const talking = line?.who === "waiter";

  return (
    <>
      <hemisphereLight args={["#ffffff", "#e8dcd2", 1.75]} />
      <directionalLight position={[3, 8, 7]} intensity={0.95} color="#fff8f0" />
      <ambientLight intensity={0.42} color="#fffafa" />
      <pointLight position={[0, 2.7, 0.6]} intensity={4.5} distance={10} color="#ffffff" />
      <color attach="background" args={["#bfe6fb"]} />
      <ShopStreet
        w={ROOM_W}
        h={WALL_H}
        front={FRONT_Z}
        back={-ROOM_D / 2}
        accent={PINK}
        wall="#fbeee6"
        seed={1}
      />
      <mesh geometry={geo.room} material={FLAT} />
      <PartsArt geo={geo.room} />
      <mesh geometry={geo.glass} material={glassMat} raycast={() => null} />
      <ContactShadow position={[REGI_X, REGI_Z]} size={[1.1, 2.3]} opacity={0.3} />
      <ContactShadow position={[HANKO_X, HANKO_Z]} size={[0.8, 2.1]} opacity={0.3} />
      <WalkSurface size={[ROOM_W + 2, ROOM_D + 6]} center={[0, 2]} />

      {/* 店の 名前（外の 看板と、おくの かべ。こい ピンクに 白い 字） */}
      <Plate k="hyakkin.sign" w={5} h={0.62} pos={[0, 2.75, FRONT_Z + 0.27]} bg={PINK} />
      <InsideOnly>
        <Plate k="hyakkin.sign" w={3.4} h={0.5} pos={[0, 2.62, -3.985]} bg={PINK} />
      </InsideOnly>
      <WordSpot
        word="hyakkin"
        position={[0, 2.62, -3.95]}
        size={[3.2, 0.46]}
        marker={[1.85, 2.62, -3.9]}
      />

      {/* 入口の 札（100円・税抜） */}
      <Interactable
        id="fuda"
        approach={[FUDA_POS[0] + 1.05, FUDA_POS[2]]}
        marker={[FUDA_POS[0], 1.95, FUDA_POS[2]]}
        disabled={waiting !== "click:fuda"}
      >
        <CanvasPanel
          width={0.95}
          height={0.72}
          ppm={420}
          position={[FUDA_POS[0], 1.32, FUDA_POS[2] + 0.04]}
          fontText={`${t("hyakkin.fuda")}${t("hyakkin.zeinuki")}${t("hyakkin.zei")}${t("hyakkin.yen")}`}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fffdf6";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = PINK;
            ctx.lineWidth = h * 0.05;
            ctx.strokeRect(0, 0, w, h);
            drawRuby(ctx, t("hyakkin.fuda"), w / 2, h * 0.24, {
              size: h * 0.11,
              color: INK,
              align: "center",
            });
            drawRuby(ctx, "100", w * 0.55, h * 0.64, {
              size: h * 0.34,
              color: RED,
              align: "right",
            });
            drawRuby(ctx, t("hyakkin.yen"), w * 0.56, h * 0.64, { size: h * 0.17, color: RED });
            drawRuby(ctx, t("hyakkin.zeinuki"), w * 0.75, h * 0.64, { size: h * 0.12, color: INK });
            drawRuby(ctx, t("hyakkin.zei"), w / 2, h * 0.9, {
              size: h * 0.12,
              color: INK,
              align: "center",
            });
          }}
        />
      </Interactable>

      {/* 天井から 下げた 通路の 札 */}
      {AISLES.map((a, i) => (
        <CanvasPanel
          key={a.no}
          width={1.7}
          height={0.44}
          ppm={260}
          position={[AISLE_X[i]!, 1.85, -1.25]}
          doubleSide
          fontText={t(a.no) + t(a.what)}
          draw={(ctx, w, h) => {
            ctx.fillStyle = a.bg;
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, t(a.no), w * 0.06, h * 0.82, { size: h * 0.52, color: "#ffffff" });
            drawRuby(ctx, t(a.what), w * 0.72, h * 0.8, {
              size: h * 0.36,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      ))}
      <WordSpot
        word="tsuro"
        position={[AISLE_X[0] - 0.55, 1.85, -1.22]}
        size={[0.5, 0.4]}
        marker={[AISLE_X[0] - 1.0, 1.85, -1.2]}
      />

      {/* 1番: スポンジ／2番: ハンガー／3番: 傘 */}
      {AISLE_X.map((x, i) => (
        <Interactable
          key={x}
          id={`tana-${i + 1}`}
          approach={[x, -2.35]}
          marker={[x, 1.75, TANA_Z + 0.1]}
          disabled={!picking}
        >
          <mesh position={[x, 1.0, TANA_Z]}>
            <boxGeometry args={[1.9, 1.7, 0.5]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      ))}
      {[-0.36, -0.12, 0.12, 0.36].flatMap((dx) =>
        [0, 1].map((k) => (
          <mesh
            key={`${dx}-${k}`}
            geometry={geo.sponge}
            material={FLAT}
            position={[AISLE_X[0] + dx, 1.115 + k * 0.08, -3.58]}
          />
        )),
      )}
      {[-0.32, -0.16, 0, 0.16, 0.32].map((dx) => (
        <mesh
          key={dx}
          geometry={geo.hanger}
          material={FLAT}
          position={[AISLE_X[1] + dx, 1.42, -3.46]}
          rotation={[0, 0.9, 0]}
        />
      ))}
      {geo.kasa.map((g, i) => (
        <mesh
          key={KASA[i]}
          geometry={g}
          material={FLAT}
          position={[AISLE_X[2] - 0.28 + i * 0.14, 0.16, -3.42]}
        />
      ))}
      <Nefuda k="hyakkin.sponge" yen="100" pos={[AISLE_X[0], 1.0, TAG_Z]} />
      <Nefuda k="hyakkin.hanger" yen="100" pos={[AISLE_X[1], 0.98, TAG_Z]} />
      <Nefuda k="hyakkin.kasa" yen="300" pos={[AISLE_X[2], 1.24, TAG_Z]} />

      {/* はんこの たな（日本の 名字） */}
      <Interactable
        id="hanko-tana"
        approach={[-2.9, HANKO_Z - 1.35]}
        marker={[HANKO_X + 0.3, 2.15, HANKO_Z]}
        disabled={waiting !== "click:hanko-tana"}
      >
        <HankoTana />
        <mesh position={[HANKO_X + 0.1, 1.2, HANKO_Z]}>
          <boxGeometry args={[0.4, 1.5, 1.8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <WordSpot
        word="hanko"
        position={[HANKO_X - 0.02, 1.8, HANKO_Z]}
        size={[1.6, 0.22]}
        rotationY={Math.PI / 2}
        marker={[HANKO_X + 0.1, 1.82, HANKO_Z + 1.0]}
      />

      {/* 店員さん（通路の 前・レジ）と、ほかの 客 */}
      <Interactable
        id="tenin"
        approach={[TENIN_POS[0] + 0.75, TENIN_POS[2] + 0.9]}
        marker={[TENIN_POS[0], 1.95, TENIN_POS[2]]}
        disabled={waiting !== "click:tenin"}
      >
        <group position={TENIN_POS} rotation={[0, 0.05, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={TENIN_LOOK}
              motion={talking && !atRegi ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.9, 0]}>
            <boxGeometry args={[0.8, 1.8, 0.8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <Interactable
        id="cashier"
        approach={[REGI_X - 0.85, REGI_Z + 0.05]}
        marker={[CASHIER_POS[0], 1.9, CASHIER_POS[2]]}
        disabled={waiting !== "click:cashier"}
      >
        <group position={CASHIER_POS} rotation={[0, -Math.PI / 2, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={CASHIER_LOOK}
              motion={talking && atRegi ? "talking" : "idle"}
              expression="happy"
              phase={0.6}
            />
          </Suspense>
          <mesh position={[0, 0.9, 0.4]}>
            <boxGeometry args={[1.0, 1.8, 1.2]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <group position={[3.7, 0, -2.75]} rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}>
          <Chibi detail="far" config={npcLook(9, "casual")} motion="idle" phase={1.4} />
        </Suspense>
      </group>

      {/* レジの 画面（税込の 合計） */}
      <CanvasPanel
        width={0.36}
        height={0.24}
        ppm={620}
        position={[REGI_X, REGI_Y + 0.38, REGI_Z - 0.62]}
        rotation={[0, -Math.PI / 2 + 0.5, 0]}
        emissive
        deps={[total]}
        fontText={t("hyakkin.zeikomi") + t("hyakkin.yen")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#10151c";
          ctx.fillRect(0, 0, w, h);
          if (!total) return;
          drawRuby(ctx, t("hyakkin.zeikomi"), w / 2, h * 0.32, {
            size: h * 0.16,
            color: "#ffffff",
            align: "center",
          });
          drawRuby(ctx, `550${t("hyakkin.yen")}`, w / 2, h * 0.86, {
            size: h * 0.4,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      {items && (
        <group position={[REGI_X - 0.12, REGI_Y + 0.01, REGI_Z + 0.35]}>
          <mesh geometry={geo.sponge} material={FLAT} position={[-0.08, 0, 0.3]} />
          <mesh
            geometry={geo.hanger}
            material={FLAT}
            position={[0.12, 0.02, 0.05]}
            rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          />
          <mesh
            geometry={geo.kasa[0]}
            material={FLAT}
            position={[0.02, 0.06, -0.62]}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </group>
      )}

      {kuraberu && <Kuraberu rate={rate} />}
      <OfficeGreens at={GREENS} />
      <Ready />
    </>
  );
}

/** 店の 中に 入ったら 見せる 物（外からは、外の 看板の 下に 半分だけ のぞいて しまう）。 */
function InsideOnly({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (ref.current) ref.current.visible = camera.position.z < FRONT_Z;
  });
  return <group ref={ref}>{children}</group>;
}

/** こい 色の 板に 白い 字。 */
function Plate({ k, w, h, pos, bg }: { k: UiKey; w: number; h: number; pos: V3; bg: string }) {
  return (
    <CanvasPanel
      width={w}
      height={h}
      ppm={200}
      position={pos}
      fontText={t(k)}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        drawRuby(ctx, t(k), cw / 2, ch * 0.8, {
          size: ch * 0.52,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
}

/** 値段の 札（白い 札・左に 名前・右に 赤い 数）。 */
function Nefuda({ k, yen, pos }: { k: UiKey; yen: string; pos: V3 }) {
  return (
    <CanvasPanel
      width={0.7}
      height={0.24}
      ppm={520}
      position={pos}
      fontText={`${t(k)}${t("hyakkin.yen")}${t("hyakkin.zeinuki")}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = PINK;
        ctx.lineWidth = h * 0.07;
        ctx.strokeRect(0, 0, w, h);
        drawRuby(ctx, t(k), w * 0.05, h * 0.74, { size: h * 0.24, color: INK });
        drawRuby(ctx, yen, w * 0.8, h * 0.84, { size: h * 0.46, color: RED, align: "right" });
        drawRuby(ctx, t("hyakkin.yen"), w * 0.82, h * 0.84, { size: h * 0.2, color: RED });
        drawRuby(ctx, t("hyakkin.zeinuki"), w * 0.95, h * 0.34, {
          size: h * 0.14,
          color: INK,
          align: "right",
        });
      }}
    />
  );
}

/** 立てた はんこ 1本（丸い 頭・つやの ある 体・赤い しるし）。y は 上の はし。 */
function drawHanko(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, i: number) {
  const [c, hi] = [
    ["#4a4350", "#8d8496"],
    ["#c98f55", "#f0c48e"],
    ["#c4483f", "#f09a8c"],
    ["#f3e4c4", "#ffffff"],
  ][(i + Math.floor(i / 4)) % 4]!;
  const r = h * 0.2;
  // 足もとの やわらかい かげ
  ctx.fillStyle = "#b08a5c55";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.35, y + h * 0.97, r * 1.5, h * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c!;
  ctx.beginPath();
  ctx.roundRect(x - r, y, r * 2, h * 0.98, [r, r, r * 0.35, r * 0.35]);
  ctx.fill();
  ctx.fillStyle = hi!;
  ctx.beginPath();
  ctx.roundRect(x - r * 0.62, y + h * 0.2, r * 0.36, h * 0.6, r * 0.18);
  ctx.fill();
  ctx.fillStyle = "#e2574a";
  ctx.beginPath();
  ctx.arc(x + r * 0.3, y + h * 0.3, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

/** 名字の はんこが ならぶ たな（+x を 向く）。 */
function HankoTana() {
  return (
    <CanvasPanel
      width={1.7}
      height={1.35}
      ppm={420}
      position={[HANKO_X - 0.03, 1.22, HANKO_Z]}
      rotation={[0, Math.PI / 2, 0]}
      fontText={t("hyakkin.hanko") + MYOJI.join("")}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fff8ea";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#a02c2c";
        ctx.fillRect(0, 0, w, h * 0.18);
        drawRuby(ctx, t("hyakkin.hanko"), w / 2, h * 0.15, {
          size: h * 0.085,
          color: "#ffffff",
          align: "center",
        });
        const cw = w / 4;
        const ch = (h * 0.8) / 3;
        MYOJI.forEach((name, i) => {
          const x = (i % 4) * cw + cw / 2;
          const y = h * 0.2 + Math.floor(i / 4) * ch;
          // しきりの 箱（おくが 少し こい）
          ctx.fillStyle = "#d9b382";
          ctx.fillRect(x - cw * 0.46, y, cw * 0.92, ch * 0.94);
          ctx.fillStyle = "#f0dab6";
          ctx.fillRect(x - cw * 0.43, y + ch * 0.05, cw * 0.86, ch * 0.45);
          ctx.fillStyle = "#fffaf0";
          ctx.fillRect(x - cw * 0.43, y + ch * 0.5, cw * 0.86, ch * 0.41);
          drawHanko(ctx, x, y + ch * 0.05, ch * 0.42, i);
          drawRuby(ctx, name, x, y + ch * 0.8, {
            size: ch * 0.26,
            color: INK,
            align: "center",
          });
        });
      }}
    />
  );
}

/** 「1ドル＝161.7円（12月22日）」。下の 円の 数と 合う ように、小数 1つまで 出す。決まった 値の ときは 日付が 無いので「1ドルが 161円の とき」。 */
function rateText(rate: Rate): string {
  const yen = Number(rate.yen.toFixed(1));
  if (!rate.date) return t("hyakkin.kRateFixed", { yen });
  const [, m, d] = rate.date.split("-").map(Number);
  return t("hyakkin.kRate", { yen, m: m!, d: d! });
}

/** 2つの 国の 値段（日本 110円・カンボジア 1.9ドル）。ドルを 円に した 数は アプリが 計算して 見せる。 */
function Kuraberu({ rate }: { rate: Rate | null }) {
  const rows = rate
    ? { rate: rateText(rate), yen: t("hyakkin.kKhYen", { yen: usdToYen(KH_USD, rate) }) }
    : null;
  return (
    <CanvasPanel
      width={2.7}
      height={1.4}
      ppm={380}
      position={KURABERU}
      deps={[rows?.rate, rows?.yen]}
      fontText={`${t("hyakkin.kTitle")}${t("hyakkin.kJp")}${t("hyakkin.kJpYen")}${t("hyakkin.kKh")}${t("hyakkin.kKhUsd")}${t("hyakkin.kSrc")}${rows ? rows.rate + rows.yen : ""}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = PINK;
        ctx.fillRect(0, 0, w, h * 0.17);
        const put = (text: string, x: number, y: number, size: number, color: string) =>
          drawRuby(ctx, text, w * x, h * y, { size: h * size, color, align: "center" });
        put(t("hyakkin.kTitle"), 0.5, 0.14, 0.085, "#ffffff");
        ctx.fillStyle = "#e6ddd0";
        ctx.fillRect(w * 0.42 - 2, h * 0.22, 4, h * 0.72);
        put(t("hyakkin.kJp"), 0.21, 0.35, 0.09, INK);
        put(t("hyakkin.kJpYen"), 0.21, 0.66, 0.2, RED);
        put(t("hyakkin.kKh"), 0.71, 0.35, 0.09, INK);
        put(t("hyakkin.kKhUsd"), 0.71, 0.53, 0.13, "#2f6fb0");
        if (!rows) return;
        put(rows.yen, 0.71, 0.76, 0.155, "#2f6fb0");
        put(rows.rate, 0.71, 0.89, 0.07, INK);
        if (rate?.date) put(t("hyakkin.kSrc"), 0.71, 0.965, 0.045, "#6b5b50");
      }}
    />
  );
}
