import { useCallback, useEffect, useMemo, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, FLAT, merge, stairs } from "@/factory/kit";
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
        stairs(8, 2.7, 0.2, 0.26, "#c9c5bc", { pos: [STAIRS_X, 0, STAIRS_Z] }),
        ...[-1.45, 1.45].flatMap((x) => [
          block(0.14, 1.9, 2.4, "#aab0b8", { pos: [x, 0, STAIRS_Z - 1.2] }),
          box(0.18, 0.08, 2.4, "#6e3b52", { pos: [x, 1.93, STAIRS_Z - 1.2] }),
        ]),
        // 階段の おく（明るい 出口）
        box(2.75, 2.2, 0.04, "#fff1c9", { pos: [STAIRS_X, 2.2, STAIRS_Z - 2.42] }),
      ]),
    [],
  );
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);

  return (
    <>
      <Lights preset="underground" />
      <color attach="background" args={["#e2e0ea"]} />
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
          { from: [6.4, 5.0], to: [-6.2, 5.2], speed: 1.1, at: 0.4, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

/** 券売機（2.0m の はばの 箱・画面の わく・お金と 券の 口）。原点は 下の 面の まん中。 */
function machineGeometry() {
  return merge([
    block(2.0, 2.06, 0.8, "#d3d7de", { pos: [0, 0, 0] }),
    box(2.06, 0.08, 0.86, "#9aa2ad", { pos: [0, 2.08, 0] }),
    box(1.62, 1.07, 0.06, "#2a2f3a", { pos: [0, 1.42, 0.38] }),
    box(1.9, 0.1, 0.3, "#b9bfc8", { pos: [0, 0.8, 0.5], rot: [0.16, 0, 0] }),
    box(0.4, 0.05, 0.03, "#23262e", { pos: [-0.62, 0.72, 0.41] }),
    box(0.5, 0.16, 0.05, "#23262e", { pos: [0.45, 0.6, 0.41] }),
    box(0.16, 0.16, 0.03, "#5b9bd0", { pos: [-0.2, 0.68, 0.41] }),
    // 上の 看板を ささえる 棒
    box(0.06, 0.3, 0.06, "#8b919c", { pos: [-0.7, 2.2, 0.36] }),
    box(0.06, 0.3, 0.06, "#8b919c", { pos: [0.7, 2.2, 0.36] }),
  ]);
}

/** かべと 天井の 飾り（紫の 線・明るい 天井の あかり・おくの かべの ガラス）。 */
function trim(low: boolean): Parts {
  const p: Parts = [];
  for (let x = -7; x <= 7; x += low ? 2.8 : 1.4) p.push(b(x, 3.3, 0, 0.05, 0.06, 15, "#c7c2cc"));
  for (const x of [-4.8, 4.8]) {
    p.push(b(x, 1.62, -7.42, 5.4, 2.3, 0.05, "#bcd3de"));
    for (let i = -2; i <= 2; i += 1)
      p.push(b(x + i * 1.34, 1.62, -7.38, 0.06, 2.3, 0.06, "#6e7684"));
    p.push(
      b(x, 0.45, -7.37, 5.5, 0.1, 0.08, "#6e3b52"),
      b(x, 2.8, -7.37, 5.5, 0.1, 0.08, "#6e3b52"),
    );
  }
  return p;
}

function paintFloor(ctx: CanvasRenderingContext2D) {
  terrazzo(ctx, 8, 7.5, "#d9d0c9", 0.86);
  for (let x = -6; x <= 6; x += 4)
    for (let z = -6; z <= 6; z += 3) pool(ctx, x, z, 1, 1.4, "#fff3dd80");
  pool(ctx, ANNAI[0], ANNAI[2] - 0.05, 1.5, 0.45, "#3c2c3858");
  pool(ctx, KIKAI[0], KIKAI[2] + 0.1, 1.4, 0.8, "#3c2c3870");
  // 階段の 前の 黄色い 点字の 板
  ctx.fillStyle = "#f2c94c";
  ctx.fillRect(-1.35, STAIRS_Z + 0.12, 2.7, 0.3);
}
