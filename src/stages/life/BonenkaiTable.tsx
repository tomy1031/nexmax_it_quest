import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge, paint, ring } from "@/factory/kit";
import { FONT_FAMILY } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board } from "@/stages/life/InariScene";
import { dotTexture } from "@/stages/life/Fireworks";
import { HitBox } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { bud, post, random, type Parts } from "@/stages/travel-art/drawing";
import { fireInteractable, Interactable } from "@/three/Interactable";
import type { Shot, V3 } from "@/three/layout";

/**
 * 忘年会（docs/design/13_週ごとの並び.md §21）の テーブルの 上。居酒屋（IzakayaScene）の 長い テーブルに のせる。
 * 鍋（火が 通りにくい 物から 入れる・生の 肉の はしを 分ける・しめ）と、ビンゴの カード。
 *
 * 台本との 約束:
 *   アップ: nabe・bingo・minna（みんなが 見える）
 *   押せる 物: gu-1（だいこんと にんじん）・gu-2（とり肉）・gu-3（はくさいと きのこ）・hashi-niku・hashi-jibun・
 *     bingo-<数字>（カードの ます）
 *   演出（fx）: nabe-come・gu-1〜3（鍋に 入れる）・nabe-boil（ゆげ）・shime-zosui・shime-udon・
 *     card（カードを くばる）・ana-<数字>（あなを あける）・present
 */
const TX = -1.3;
const TOP_Y = 0.74;
const POT: V3 = [TX, TOP_Y, -0.42];
const POT_R = 0.23;
const PLATES: readonly { id: "gu-1" | "gu-2" | "gu-3"; at: V3; key: UiKey }[] = [
  { id: "gu-3", at: [TX + 0.1, TOP_Y, 0.22], key: "bonenkai.gu3" },
  { id: "gu-1", at: [TX + 0.12, TOP_Y, -0.88], key: "bonenkai.gu1" },
  { id: "gu-2", at: [TX - 0.16, TOP_Y, 0.08], key: "bonenkai.gu2" },
];
const HASHI: readonly { id: "hashi-niku" | "hashi-jibun"; at: V3; color: string; key: UiKey }[] = [
  {
    id: "hashi-niku",
    at: [TX + 0.4, TOP_Y, -0.46],
    color: "#c0392b",
    key: "bonenkai.hashiNiku",
  },
  {
    id: "hashi-jibun",
    at: [TX + 0.4, TOP_Y, -0.1],
    color: "#2b2422",
    key: "bonenkai.hashiJibun",
  },
];

/** カード（たて 5・よこ 5。まん中は はじめから あいて いる = 0）。 */
export const CARD: readonly (readonly number[])[] = [
  [7, 21, 42, 53, 73],
  [12, 17, 34, 47, 68],
  [3, 28, 0, 58, 61],
  [14, 24, 39, 60, 75],
  [9, 19, 44, 49, 70],
];
const CARD_W = 0.42;
const CARD_H = 0.5;
const CARD_POS: V3 = [TX + 0.38, TOP_Y + 0.02, 0.36];
const CARD_TILT = -0.42;

export const BONENKAI_SHOTS: Record<string, Shot> = {
  nabe: { pos: [TX + 1.2, 1.82, -0.14], look: [TX + 0.14, TOP_Y - 0.06, -0.16], fov: 52 },
  bingo: {
    pos: [CARD_POS[0] + 0.78, TOP_Y + 0.66, CARD_POS[2]],
    look: [CARD_POS[0] - 0.04, TOP_Y + 0.165, CARD_POS[2]],
    fov: 46,
  },
  // あいさつ: 立って いる 自分と、こちらを 見る みんなを 横から
  speech: { pos: [-0.35, 1.75, 3.35], look: [-0.75, 0.62, -0.3], fov: 56 },
  minna: { pos: [0.95, 1.75, 1.75], look: [TX - 0.15, 0.95, -0.9], fov: 54 },
};

function potGeo(): THREE.BufferGeometry {
  const p: Parts = [
    // カセットこんろ
    block(0.36, 0.075, 0.32, "#4a5058", { pos: [0, 0, 0] }),
    cyl(0.1, 0.02, "#2e3238", { pos: [0, 0.085, 0] }, 16),
    paint(new THREE.CylinderGeometry(POT_R, POT_R * 0.72, 0.13, 26, 1, true), "#7a5a48").translate(
      0,
      0.165,
      0,
    ),
    paint(new THREE.CylinderGeometry(POT_R * 0.95, POT_R * 0.72, 0.11, 26), "#8d6a52").translate(
      0,
      0.15,
      0,
    ),
    ring(POT_R, 0.012, "#5d4335", { pos: [0, 0.23, 0], rot: [Math.PI / 2, 0, 0] }, 30),
    // だし
    paint(new THREE.CylinderGeometry(POT_R * 0.95, POT_R * 0.95, 0.01, 26), "#f6d683").translate(
      0,
      0.212,
      0,
    ),
  ];
  for (const s of [-1, 1])
    p.push(box(0.08, 0.025, 0.1, "#5d4335", { pos: [0, 0.205, s * (POT_R + 0.03)] }));
  return merge(p);
}
/** 具（皿の 上 = spread 小、鍋の 中 = 大）。 */
function guParts(id: "gu-1" | "gu-2" | "gu-3", r: number, y: number, seed: number): Parts {
  const p: Parts = [];
  const rnd = random(seed);
  for (let i = 0; i < 11; i += 1) {
    const a = i * 2.4 + seed;
    const q = r * Math.sqrt((i + 0.6) / 11);
    const [x, z] = [Math.cos(a) * q, Math.sin(a) * q];
    const h = y + rnd() * 0.012;
    if (id === "gu-1")
      p.push(
        cyl(
          i % 2 ? 0.026 : 0.034,
          0.014,
          i % 2 ? "#f08a3c" : "#fbfaf0",
          {
            pos: [x, h, z],
            rot: [rnd() * 0.5, 0, rnd() * 0.5],
          },
          12,
        ),
      );
    else if (id === "gu-2") {
      p.push(bud(x, h + 0.006, z, 0.034, 0.016, 0.026, i % 3 ? "#f3b3a6" : "#f7cabf", a));
    } else if (i % 3 === 2)
      p.push(
        bud(x, h + 0.012, z, 0.026, 0.014, 0.026, "#a5744d"),
        post(x, h, z, 0.009, 0.02, "#f1e2c8", 7),
      );
    else
      p.push(
        box(0.075, 0.008, 0.05, i % 2 ? "#cfe6a0" : "#8fc26a", {
          pos: [x, h + 0.008, z],
          rot: [rnd() * 0.5 - 0.2, a, rnd() * 0.5 - 0.2],
        }),
      );
  }
  return p;
}
function plateGeo(id: "gu-1" | "gu-2" | "gu-3"): THREE.BufferGeometry {
  return merge([
    cyl(0.125, 0.016, "#fffaf0", { pos: [0, 0.008, 0] }, 20),
    cyl(0.105, 0.006, "#dfe8ee", { pos: [0, 0.017, 0] }, 20),
    ...guParts(id, 0.082, 0.03, 3),
  ]);
}
function hashiGeo(color: string): THREE.BufferGeometry {
  return merge([
    box(0.03, 0.02, 0.07, "#fffaf0", { pos: [-0.07, 0.01, 0] }),
    ...[-1, 1].map((s) =>
      box(0.26, 0.011, 0.011, color, { pos: [0, 0.026, s * 0.012], rot: [0, s * 0.03, 0] }),
    ),
  ]);
}
const presentGeo = merge([
  block(0.24, 0.16, 0.2, "#d9483b"),
  box(0.245, 0.165, 0.04, "#ffe08a", { pos: [0, 0.081, 0] }),
  box(0.04, 0.165, 0.205, "#ffe08a", { pos: [0, 0.081, 0] }),
  bud(-0.035, 0.18, 0, 0.04, 0.025, 0.025, "#ffe08a"),
  bud(0.035, 0.18, 0, 0.04, 0.025, 0.025, "#ffe08a"),
]);

const isBingo = () => {
  const s = usePlay.getState();
  return Boolean(s.waitingFor?.startsWith("click:bingo-")) && !s.line && !s.panel;
};

export function BonenkaiTable() {
  const waiting = usePlay((s) => s.waitingFor);
  const section = usePlay((s) => s.sectionId);
  const [pot, setPot] = useState(() => usePlay.getState().sectionId !== "s02-nabe");
  const [gu, setGu] = useState<readonly string[]>([]);
  const [boil, setBoil] = useState(false);
  const [shime, setShime] = useState<"" | "zosui" | "udon">(() =>
    // しめの あとの 場面から 始めた ときは、雑炊に なって いる
    usePlay.getState().sectionId === "s02-nabe" ? "" : "zosui",
  );
  const [card, setCard] = useState(false);
  const [holes, setHoles] = useState<readonly number[]>([0]);
  const [present, setPresent] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "nabe-come") {
          playSfx("glass");
          setPot(true);
        }
        if (/^gu-[123]$/.test(id)) {
          playSfx("water");
          setGu((v) => [...v, id]);
        }
        if (id === "nabe-boil") setBoil(true);
        if (id === "shime-zosui" || id === "shime-udon") {
          playSfx("water");
          setShime(id === "shime-udon" ? "udon" : "zosui");
        }
        if (id === "card") {
          playSfx("card");
          setCard(true);
          setHoles([0]);
        }
        const n = /^ana-(\d+)$/.exec(id);
        if (n) {
          playSfx("found");
          setHoles((v) => [...v, Number(n[1])]);
        }
        if (id === "present") {
          playSfx("ok");
          setPresent(true);
        }
      }),
    [],
  );
  const geo = useMemo(
    () => ({
      pot: potGeo(),
      "gu-1": plateGeo("gu-1"),
      "gu-2": plateGeo("gu-2"),
      "gu-3": plateGeo("gu-3"),
      "in-gu-1": merge(guParts("gu-1", 0.17, 0.216, 1)),
      // 火が 通った 肉（白っぽい）
      "in-gu-2": merge(
        Array.from({ length: 8 }, (_, i) => {
          const a = i * 2.4 + 0.7;
          const q = 0.16 * Math.sqrt((i + 0.6) / 8);
          return bud(
            Math.cos(a) * q,
            0.226,
            Math.sin(a) * q,
            0.034,
            0.016,
            0.026,
            i % 2 ? "#f6e2cc" : "#efd5b8",
            a,
          );
        }),
      ),
      "in-gu-3": merge(guParts("gu-3", 0.17, 0.224, 5)),
      udon: merge(
        Array.from({ length: 26 }, (_, i) =>
          ring(
            0.035 + (i % 6) * 0.02,
            0.008,
            i % 3 ? "#fffaf0" : "#f4ead4",
            {
              pos: [Math.cos(i * 1.9) * 0.06, 0.22 + (i % 4) * 0.004, Math.sin(i * 1.9) * 0.06],
              rot: [Math.PI / 2 + (i % 3) * 0.08, 0, 0],
            },
            22,
          ),
        ),
      ),
      zosui: merge([
        cyl(POT_R * 0.94, 0.012, "#f7e3a2", { pos: [0, 0.217, 0] }, 26),
        ...Array.from({ length: 46 }, (_, i) => {
          const a = i * 2.4;
          const q = 0.2 * Math.sqrt((i + 0.5) / 46);
          return bud(
            Math.cos(a) * q,
            0.224,
            Math.sin(a) * q,
            0.013,
            0.006,
            0.008,
            i % 6 === 0 ? "#6fae52" : i % 3 ? "#fffdf4" : "#f6c945",
            a,
          );
        }),
      ]),
      hashi: HASHI.map((h) => hashiGeo(h.color)),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geo).flat()) g.dispose();
    },
    [geo],
  );
  const pickGu = ["click:gu-1", "click:gu-2", "click:gu-3"].includes(waiting ?? "");
  const pickHashi = waiting === "click:hashi-niku";
  const cooking = section === "s02-nabe";

  return (
    <>
      {pot && (
        <group position={POT}>
          <mesh geometry={geo.pot} material={FLAT} raycast={() => null} />
          {!shime &&
            (cooking ? gu : ["gu-1", "gu-2", "gu-3"]).map((id) => (
              <mesh
                key={id}
                geometry={geo[`in-${id}` as "in-gu-1"]}
                material={FLAT}
                raycast={() => null}
              />
            ))}
          {shime && <mesh geometry={geo[shime]} material={FLAT} raycast={() => null} />}
          {boil && <Steam />}
        </group>
      )}
      {/* 具の 皿と 名前の 札 */}
      {pot &&
        cooking &&
        PLATES.map(({ id, at, key }) => (
          <Interactable
            key={id}
            id={id}
            marker={[at[0] - 0.02, at[1] + 0.16, at[2]]}
            disabled={!pickGu || gu.includes(id)}
          >
            {!gu.includes(id) && (
              <>
                <mesh geometry={geo[id]} material={FLAT} position={at} />
                <HitBox position={[at[0], at[1] + 0.05, at[2]]} size={[0.25, 0.14, 0.27]} />
                <group position={[at[0] + 0.15, at[1] + 0.045, at[2]]} rotation={[0, 0, 0.55]}>
                  <Board
                    position={[0, 0, 0]}
                    rotationY={Math.PI / 2}
                    size={[0.33, 0.07]}
                    pad={0.018}
                    text={t(key)}
                    bg="#ffffff"
                    fg="#2a2523"
                  />
                </group>
              </>
            )}
          </Interactable>
        ))}
      {/* はし 2つ（肉の はし・自分の はし） */}
      {pot &&
        cooking &&
        HASHI.map(({ id, at, key }, i) => (
          <Interactable
            key={id}
            id={id}
            marker={[at[0] - 0.05, at[1] + 0.14, at[2]]}
            disabled={!pickHashi}
          >
            <mesh geometry={geo.hashi[i]!} material={FLAT} position={at} />
            <HitBox position={[at[0], at[1] + 0.05, at[2]]} size={[0.32, 0.1, 0.2]} />
            <group position={[at[0] + 0.05, at[1] + 0.05, at[2] + 0.13]} rotation={[0, 0, 0.6]}>
              <Board
                position={[0, 0, 0]}
                rotationY={Math.PI / 2}
                size={[0.2, 0.066]}
                pad={0.018}
                text={t(key)}
                bg="#ffffff"
                fg="#2a2523"
              />
            </group>
          </Interactable>
        ))}

      {/* ビンゴの カード（押した ますの 数字を 合図に する） */}
      {card && (
        <group position={CARD_POS} rotation={[0, Math.PI / 2, 0]}>
          <group rotation={[CARD_TILT, 0, 0]}>
            <mesh position={[0, CARD_H / 2, -0.006]} raycast={() => null}>
              <boxGeometry args={[CARD_W + 0.02, CARD_H + 0.02, 0.008]} />
              <meshStandardMaterial color="#e2557a" />
            </mesh>
            <CanvasPanel
              width={CARD_W}
              height={CARD_H}
              ppm={1300}
              position={[0, CARD_H / 2, 0.001]}
              emissive
              fontText="BINGO 0123456789"
              deps={[holes.join(",")]}
              draw={(ctx, w, h) => drawCard(ctx, w, h, holes)}
              onPick={(x, y) => {
                if (!isBingo()) return;
                const W = CARD_W * 1300;
                const top = CARD_H * 1300 * HEAD;
                const c = Math.floor((x / W) * 5);
                const r = Math.floor(((y - top) / (CARD_H * 1300 - top)) * 5);
                const n = CARD[r]?.[c];
                if (n) fireInteractable(`bingo-${n}`);
              }}
            />
          </group>
        </group>
      )}
      {present && (
        <mesh
          geometry={presentGeo}
          material={FLAT}
          position={[TX + 0.3, TOP_Y, 0.98]}
          rotation={[0, 0.5, 0]}
          raycast={() => null}
        />
      )}
    </>
  );
}

const HEAD = 1 / 6;
function drawCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  holes: readonly number[],
): void {
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, w, h);
  const top = h * HEAD;
  ctx.fillStyle = "#a8325a";
  ctx.fillRect(0, 0, w, top);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${top * 0.68}px ${FONT_FAMILY}`;
  const cw = w / 5;
  const ch = (h - top) / 5;
  [..."BINGO"].forEach((c, i) => ctx.fillText(c, cw * (i + 0.5), top * 0.54));
  CARD.forEach((row, r) =>
    row.forEach((n, c) => {
      const [x, y] = [cw * c, top + ch * r];
      ctx.strokeStyle = "#c9a9b4";
      ctx.lineWidth = w * 0.006;
      ctx.strokeRect(x, y, cw, ch);
      if (holes.includes(n)) {
        ctx.fillStyle = "#f7b7c9";
        ctx.beginPath();
        ctx.arc(x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#c2325f";
        ctx.lineWidth = w * 0.012;
        ctx.stroke();
      }
      ctx.fillStyle = "#2a2523";
      ctx.font = `800 ${ch * (n ? 0.56 : 0.6)}px ${FONT_FAMILY}`;
      ctx.fillText(n ? String(n) : "★", x + cw / 2, y + ch * 0.54);
    }),
  );
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** ゆげ。 */
function Steam() {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    ref.current?.children.forEach((c, i) => {
      const k = (s.clock.elapsedTime * 0.35 + i / 7) % 1;
      c.position.set(Math.sin(i * 2.1 + k * 3) * 0.08, 0.26 + k * 0.45, Math.cos(i * 1.7) * 0.08);
      c.scale.setScalar(0.14 + k * 0.26);
      (c as THREE.Sprite).material.opacity = 0.34 * Math.sin(k * Math.PI);
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: 7 }, (_, i) => (
        <sprite key={i} raycast={() => null}>
          <spriteMaterial map={dotTexture()} transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}
