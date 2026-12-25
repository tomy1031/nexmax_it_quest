import { useCallback, useEffect, useMemo, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { block, box, cyl, FLAT, merge, stairs } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { Hall, HangingSign } from "@/factory/station-parts";
import { AR_RUBY, roundRect } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board } from "@/stages/life/InariScene";
import { fitRuby } from "@/stages/life/weekend-draw";
import { HitBox, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { b, pool, terrazzo, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import { Detail, Surface } from "@/stages/travel-art/surfaces";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { walkTo } from "@/three/player";

/**
 * 近鉄 大阪難波駅の 改札の 中（週末の 奈良。docs/design/13_週ごとの並び.md §15）。
 * 「特急は、乗車券の ほかに 特急券が いる」と 書いた 板を 読む → 券売機で 足りない 券を 選ぶ → 奈良 方面の 階段へ 行く。
 * 事実の 出どころは docs/research/奈良.md。ねだん・時刻・のりばの 番号は 確かめて いないので 出さない。
 *
 * 台本との 約束:
 *   地点: start  アップ: annai・kikai
 *   押せる 物: annai・kikai・ken-josha・ken-tokkyu（券売機の 画面の ボタン）・kaidan
 *   演出（fx）: buy-ken（券が 出る）・go-kaidan
 */

const WALK: Rect = { minX: -7.2, maxX: 7.2, minZ: -4.4, maxZ: 5.8 };
const ANNAI: V3 = [2.7, 1.62, -2.2];
const KIKAI: V3 = [-3.6, 0, -2.6];
/** 券売機の 画面（まん中）。 */
const SCREEN: V3 = [KIKAI[0], 1.42, KIKAI[2] + 0.43];
const STAIRS_X = 0;
const STAIRS_Z = -5.0;

/** 階段の 上の 明るい ホーム。 */
const STAIR_LIGHT: ArtItem[] = [{ at: [STAIRS_X, 2.28, STAIRS_Z - 2.42], size: [2.75, 2.1] }];
/** おくの かべの 左右の 光る 広告（奈良の 旅の 絵）。 */
const NARA_WALL: ArtItem[] = [-4.8, 4.8].map((x) => ({
  at: [x, 1.62, -7.41],
  size: [5.3, 2.3],
  crop: x < 0 ? [0, 0, 1, 1] : [1, 0, 0, 1],
}));

export function NaraEkiScene() {
  useSceneLayout({
    anchors: { start: { pos: [0.2, 0, 3.4], yaw: Math.PI } },
    walk: [WALK],
    blocks: [
      { minX: ANNAI[0] - 1.25, maxX: ANNAI[0] + 1.25, minZ: ANNAI[2] - 0.25, maxZ: ANNAI[2] + 0.2 },
      { minX: KIKAI[0] - 1.1, maxX: KIKAI[0] + 1.1, minZ: KIKAI[2] - 0.5, maxZ: KIKAI[2] + 0.5 },
      { minX: -1.6, maxX: 1.6, minZ: STAIRS_Z - 2.6, maxZ: STAIRS_Z + 0.1 },
    ],
    shots: {
      annai: { pos: [ANNAI[0], 1.55, ANNAI[2] + 2.5], look: [ANNAI[0], 1.38, ANNAI[2]], fov: 48 },
      kikai: {
        pos: [SCREEN[0] + 0.15, 1.5, SCREEN[2] + 1.75],
        look: [SCREEN[0], 1.33, SCREEN[2]],
        fov: 46,
      },
    },
    camera: { mode: "follow", distance: 4.3, height: 1.75, yaw: 0 },
    bounds: { minX: -7.6, maxX: 7.6, minZ: -6.2, maxZ: 6.6, maxY: 3.1 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const [bought, setBought] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "buy-ken") {
          playSfx("card");
          setBought(true);
        }
        if (id === "go-kaidan") {
          playSfx("pi");
          walkTo(STAIRS_X, STAIRS_Z + 0.5);
        }
      }),
    [],
  );

  const machine = useMemo(() => machineGeometry(), []);
  const steps = useMemo(
    () =>
      merge([
        stairs(8, 2.7, 0.2, 0.26, "#e6dac6", { pos: [STAIRS_X, 0, STAIRS_Z] }),
        ...[-1.45, 1.45].flatMap((x) => [
          block(0.14, 1.9, 2.4, "#fff3df", { pos: [x, 0, STAIRS_Z - 1.2] }),
          box(0.18, 0.08, 2.4, "#6e3b52", { pos: [x, 1.93, STAIRS_Z - 1.2] }),
        ]),
        ...Array.from({ length: 8 }, (_, i) =>
          box(2.7, 0.012, 0.05, "#ffcf4a", {
            pos: [STAIRS_X, 0.2 * (i + 1) + 0.004, STAIRS_Z - 0.03 - i * 0.26],
          }),
        ),
      ]),
    [],
  );
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);

  return (
    <>
      <Lights preset="underground" />
      <color attach="background" args={["#f5ecdf"]} />
      <Hall
        width={16}
        depth={15}
        floor="#dad4cc"
        band="#6e3b52"
        pillars={[
          [-5.9, 1.6],
          [5.9, 1.6],
        ]}
      />
      <Detail make={trim} />
      <Surface draw={floor} extent={[-8, -7.5, 8, 7.5]} y={0.0055} />
      <mesh geometry={steps} material={FLAT} />
      <ArtQuads name="platform-light" items={STAIR_LIGHT} />
      <ArtQuads name="nara-wall" items={NARA_WALL} />
      <WalkSurface size={[16, 12]} />

      <Board
        position={[0, 2.86, 7.38]}
        rotationY={Math.PI}
        size={[2.6, 0.5]}
        text={t("nara.sign.station")}
        bg="#ffffff"
        fg="#2a2523"
        en="Osaka-Namba Station"
      />

      {/* 特急の 案内（乗車券 ＋ 特急券） */}
      <Interactable
        id="annai"
        approach={[ANNAI[0] - 0.2, ANNAI[2] + 1.25]}
        marker={[ANNAI[0], 2.62, ANNAI[2]]}
        disabled={!on("annai")}
      >
        <TextPanel
          position={ANNAI}
          size={[2.4, 1.5]}
          title={t("nara.annai.title")}
          titleH={0.2}
          head="#6e3b52"
          center
          lines={[
            { text: t("nara.annai.need"), k: 0.8 },
            {
              text: `① ${t("nara.annai.josha")} ＋ ② ${t("nara.annai.tokkyu")}`,
              k: 1.12,
              color: "#8f2f4f",
            },
            { text: t("nara.annai.note"), k: 0.8 },
          ]}
        />
      </Interactable>
      <WordSpot
        word="tokkyuken"
        position={[ANNAI[0] + 0.58, ANNAI[1] - 0.16, ANNAI[2] + 0.03]}
        size={[0.95, 0.3]}
        marker={[ANNAI[0] + 1.32, ANNAI[1] - 0.16, ANNAI[2] + 0.05]}
      />

      {/* 券売機（画面の ボタンを 押す） */}
      <Interactable
        id="kikai"
        approach={[KIKAI[0] + 0.1, KIKAI[2] + 1.5]}
        marker={[KIKAI[0], 2.75, KIKAI[2] + 0.4]}
        disabled={!on("kikai")}
      >
        <mesh geometry={machine} material={FLAT} position={KIKAI} />
      </Interactable>
      <Board
        position={[KIKAI[0], 2.28, KIKAI[2] + 0.46]}
        size={[1.7, 0.36]}
        text={t("nara.kikai.sign")}
        bg="#6e3b52"
        fg="#ffffff"
      />
      <CanvasPanel
        width={1.5}
        height={0.95}
        ppm={520}
        position={SCREEN}
        emissive
        fontText={t("nara.kikai.title") + t("nara.annai.josha") + t("nara.annai.tokkyu")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#f3f6fb";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#2f3f5c";
          ctx.fillRect(0, 0, w, h * 0.24);
          fitRuby(ctx, t("nara.kikai.title"), w / 2, h * 0.19, w * 0.9, {
            size: h * 0.11,
            color: "#ffffff",
            rubyColor: AR_RUBY,
            align: "center",
          });
          (["josha", "tokkyu"] as const).forEach((k, i) => {
            const x = w * (0.04 + i * 0.48);
            ctx.fillStyle = i ? "#8f2f4f" : "#2f6b8f";
            roundRect(ctx, x, h * 0.33, w * 0.44, h * 0.56, 18);
            ctx.fill();
            fitRuby(ctx, t(`nara.annai.${k}`), x + w * 0.22, h * 0.69, w * 0.38, {
              size: h * 0.19,
              color: "#ffffff",
              rubyColor: AR_RUBY,
              align: "center",
            });
          });
        }}
      />
      {(["josha", "tokkyu"] as const).map((k, i) => (
        <Interactable
          key={k}
          id={`ken-${k}`}
          marker={[SCREEN[0] - 0.36 + i * 0.72, SCREEN[1] - 0.52, SCREEN[2] + 0.06]}
          disabled={!on("ken-tokkyu")}
        >
          <HitBox
            position={[SCREEN[0] - 0.36 + i * 0.72, SCREEN[1] - 0.1, SCREEN[2] + 0.03]}
            size={[0.68, 0.55, 0.05]}
          />
        </Interactable>
      ))}
      {bought && (
        <CanvasPanel
          width={0.34}
          height={0.18}
          ppm={900}
          position={[SCREEN[0] + 0.45, 0.86, SCREEN[2] + 0.1]}
          rotation={[-0.6, 0, 0]}
          fontText={t("nara.annai.tokkyu")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fbe3ea";
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = "#8f2f4f";
            ctx.fillRect(0, 0, w, h * 0.16);
            fitRuby(ctx, t("nara.annai.tokkyu"), w / 2, h * 0.78, w * 0.86, {
              size: h * 0.36,
              color: "#2a2523",
              rubyColor: "#0a6bd6",
              align: "center",
            });
          }}
        />
      )}

      {/* 奈良 方面の 階段 */}
      <HangingSign
        position={[STAIRS_X, 2.72, STAIRS_Z + 0.55]}
        width={2.6}
        height={0.48}
        spec={{ lines: [], text: t("nara.sign.naraHomen"), en: "for Nara", arrow: "up" }}
      />
      <Interactable
        id="kaidan"
        approach={[STAIRS_X, STAIRS_Z + 0.6]}
        marker={[STAIRS_X, 2.1, STAIRS_Z - 0.4]}
        disabled={!on("kaidan")}
      >
        <HitBox position={[STAIRS_X, 1.0, STAIRS_Z - 1.2]} size={[2.7, 2.0, 2.4]} />
      </Interactable>
      <WordSpot
        word="homen"
        position={[STAIRS_X + 0.35, 2.62, STAIRS_Z + 0.6]}
        size={[0.7, 0.24]}
        marker={[STAIRS_X + 1.5, 2.72, STAIRS_Z + 0.6]}
      />

      <Prop url="station/bench" position={[-6.9, 0, 4.2]} rotationY={Math.PI / 2} />
      <Prop url="station/clock" position={[6.3, 0, -1.2]} />
      <Crowd
        people={[
          { pos: [5.2, 0, -0.6], yaw: -1.8, casual: true, holding: "phone" },
          { pos: [-5.9, 0, -1.2], yaw: 1.9, casual: true },
          { pos: [-6.0, 0, 4.2], yaw: 1.5, casual: true, holding: "coffee" },
        ]}
      />
      <Walkers
        people={[
          { from: [-6.6, 0.8], to: [6.6, 0.9], speed: 1.0, at: 0.8, casual: true },
          // はじめの カメラ（z≒7.7）と 自分（z=3.4）の あいだは 通らない（大きい 頭が 前を ふさぐ）。案内の 板の うしろを 歩く
          { from: [6.6, -5.9], to: [2.2, -5.9], speed: 1.1, at: 0.4, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

/** 券売機（2.0m の はばの 箱・画面の わく・お金と 券の 口・荷物を おく 台）。原点は 下の 面の まん中。 */
function machineGeometry() {
  return merge([
    block(2.0, 2.06, 0.8, "#f1ece2", { pos: [0, 0, 0], round: 0.06, surf: "metal" }),
    block(2.04, 0.14, 0.84, "#b9a58d", { pos: [0, 0, 0], round: 0.03 }),
    box(2.08, 0.1, 0.88, "#6e3b52", { pos: [0, 2.08, 0], round: 0.04 }),
    box(1.64, 1.09, 0.06, "#4a3a4c", { pos: [0, 1.42, 0.38], round: 0.028 }),
    // 荷物を おく 台（木）
    box(1.9, 0.06, 0.3, "#cf9f6c", { pos: [0, 0.8, 0.5], rot: [0.1, 0, 0], round: 0.025 }),
    // お札・硬貨の 口、カードを のせる 青い 光、券が 出る 口
    box(0.44, 0.17, 0.04, "#fffaf0", { pos: [-0.62, 0.66, 0.4], round: 0.018 }),
    box(0.32, 0.035, 0.03, "#3b3a40", { pos: [-0.62, 0.69, 0.42] }),
    box(0.32, 0.03, 0.03, "#5fc3a4", { pos: [-0.62, 0.62, 0.42] }),
    box(0.22, 0.2, 0.04, "#e9f7ff", { pos: [-0.16, 0.64, 0.4], round: 0.018 }),
    cyl(0.07, 0.03, "#2f9fe0", { pos: [-0.16, 0.64, 0.42], rot: [Math.PI / 2, 0, 0] }, 18),
    box(0.56, 0.22, 0.05, "#d9cfbf", { pos: [0.45, 0.6, 0.4], round: 0.022 }),
    box(0.48, 0.14, 0.05, "#3b3a40", { pos: [0.45, 0.59, 0.415] }),
    // 上の 看板を ささえる 棒
    box(0.06, 0.3, 0.06, "#cf9f6c", { pos: [-0.7, 2.2, 0.36] }),
    box(0.06, 0.3, 0.06, "#cf9f6c", { pos: [0.7, 2.2, 0.36] }),
  ]);
}

/** かべと 天井の 飾り（天井の 板と 細い 木の 線・おくの かべの 光る 広告の わく）。 */
function trim(low: boolean): Parts {
  const p: Parts = [box(16, 0.02, 15, "#fffaf0", { pos: [0, 3.335, 0], surf: "ceiling" })];
  for (let x = -7; x <= 7; x += low ? 2.8 : 1.4) p.push(b(x, 3.3, 0, 0.07, 0.06, 15, "#d9ab78"));
  for (const x of [-4.8, 4.8]) {
    for (const i of [-1, 1]) p.push(b(x + i * 2.7, 1.62, -7.38, 0.1, 2.44, 0.1, "#cf9f6c"));
    for (const y of [0.42, 2.82]) p.push(b(x, y, -7.38, 5.5, 0.1, 0.1, "#cf9f6c"));
  }
  return p;
}

function paintFloor(ctx: CanvasRenderingContext2D) {
  terrazzo(ctx, 8, 7.5, "#e8dccc", 1);
  for (let x = -6; x <= 6; x += 4)
    for (let z = -6; z <= 6; z += 3) pool(ctx, x, z, 1, 1.4, "#fffaee70");
  pool(ctx, ANNAI[0], ANNAI[2] - 0.05, 1.5, 0.45, "#3c2c3858");
  pool(ctx, KIKAI[0], KIKAI[2] + 0.1, 1.4, 0.8, "#3c2c3870");
  // 階段の 前の 黄色い 点字の 板
  dots(ctx, -1.35, STAIRS_Z + 0.1, 9, 1);
}

/** 点の ある 黄色い 板（30cm。nx まい × nz まい）。 */
function dots(ctx: CanvasRenderingContext2D, x0: number, z0: number, nx: number, nz: number) {
  for (let i = 0; i < nx; i += 1)
    for (let j = 0; j < nz; j += 1) {
      const [x, z] = [x0 + i * 0.3, z0 + j * 0.3];
      ctx.fillStyle = "#ffcf3a";
      ctx.fillRect(x + 0.004, z + 0.004, 0.292, 0.292);
      ctx.fillStyle = "#ffe796";
      for (let a = 0; a < 4; a += 1)
        for (let c = 0; c < 4; c += 1) {
          ctx.beginPath();
          ctx.arc(x + 0.045 + a * 0.07, z + 0.045 + c * 0.07, 0.021, 0, Math.PI * 2);
          ctx.fill();
        }
    }
}
