import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import { AR_RUBY, drawRuby, measureRuby } from "@/factory/text-canvas";
import { useListeningStage } from "@/lib/listening/stage-store";
import { Interactable } from "@/three/Interactable";
import { fitRuby } from "@/stages/life/weekend-draw";
import type { V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 週末の 奈良・神戸の 場面で 使う 共通の 板（docs/design/13_週ごとの並び.md §15・§16）。
 * 進むのに 要る 字は 3D の 中に 書く（必ず守るルール10）。濃い 地の 字と ふりがなは 白（ルール2）。
 */

export interface PanelLine {
  text: string;
  /** 右に そろえて 出す 字（ねだん・メートルなど。ふりがなは データから）。 */
  right?: string;
  /** 字の 大きさ（ほかの 行を 1 と した 倍率）。 */
  k?: number;
  color?: string;
}

/** 見出しと 何行かの 文の 板（札・案内・記録）。post で 足を 付ける。原点は 板の まん中。 */
export function TextPanel({
  position,
  rotationY = 0,
  size,
  title,
  lines,
  head = "#3a4a63",
  bg = "#fffdf6",
  ink = "#2a2523",
  frame = "#6b5a4c",
  post = true,
  center = false,
  titleH = 0.24,
  bright = false,
}: {
  position: V3;
  rotationY?: number;
  size: [number, number];
  title?: string;
  lines: readonly PanelLine[];
  /** 見出しの 地の 色（濃い 色。字は 白）。 */
  head?: string;
  bg?: string;
  ink?: string;
  frame?: string;
  /** 足を 付ける（地面まで）。 */
  post?: boolean;
  center?: boolean;
  /** 見出しの 高さ（板の 高さを 1 と した 割合）。 */
  titleH?: number;
  /** 光の 向きに かかわらず、紙の 白さの まま 見せる（うす暗い 堂の 中・日の うしろに なる 板）。 */
  bright?: boolean;
}) {
  const [w0, h0] = size;
  const y0 = position[1];
  const geo = useMemo(
    () =>
      merge([
        box(w0 + 0.08, h0 + 0.08, 0.06, frame, { pos: [0, 0, -0.035] }),
        ...(post
          ? [-1, 1].map((s) =>
              box(0.08, y0, 0.07, frame, { pos: [s * (w0 / 2 - 0.12), -y0 / 2, -0.07] }),
            )
          : []),
      ]),
    [w0, h0, y0, frame, post],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      <CanvasPanel
        width={w0}
        height={h0}
        emissive={bright}
        ppm={Math.min(420, 1100 / Math.max(w0, h0))}
        fontText={(title ?? "") + lines.map((l) => l.text + (l.right ?? "")).join("")}
        deps={[title, lines.map((l) => l.text + (l.right ?? "")).join("|"), bg, head]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          const th = title ? h * titleH : 0;
          if (title) {
            ctx.fillStyle = head;
            ctx.fillRect(0, 0, w, th);
            fitRuby(ctx, title, center ? w / 2 : w * 0.05, th * 0.8, w * 0.9, {
              size: th * 0.5,
              color: "#ffffff",
              rubyColor: AR_RUBY,
              align: center ? "center" : "left",
            });
          }
          const step = (h - th) / (lines.length + 0.12);
          const dark = isDark(bg);
          const base0 = Math.min(step * 0.52, h * 0.13);
          // いちばん 長い 行に 合わせて、どの 行も 同じ 大きさに する
          const fit = Math.min(
            1,
            ...lines.map((l) => {
              const o = { size: base0 * (l.k ?? 1), color: ink };
              const used =
                measureRuby(ctx, l.text, o) +
                (l.right ? measureRuby(ctx, l.right, o) + w * 0.03 : 0);
              return (w * 0.9) / used;
            }),
          );
          lines.forEach((l, i) => {
            const base = th + step * (i + 0.86);
            const o = {
              size: base0 * fit * (l.k ?? 1),
              color: l.color ?? ink,
              rubyColor: dark ? AR_RUBY : "#0a6bd6",
            };
            const rw = l.right ? measureRuby(ctx, l.right, o) + w * 0.03 : 0;
            fitRuby(ctx, l.text, center ? w / 2 : w * 0.05, base, w * 0.9 - rw, {
              ...o,
              align: center ? "center" : "left",
            });
            if (l.right) drawRuby(ctx, l.right, w * 0.95, base, { ...o, align: "right" });
          });
        }}
      />
    </group>
  );
}

function isDark(hex: string): boolean {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.6 + c.b * 0.1 < 0.35;
}

/**
 * 案内の 人の うしろの 板。ふだんは 題だけ、「聞く」の 間は いま 読んで いる 文を 虫食いで 大きく 出す
 * （入社式の 社長の 話と 同じ ListeningBoard3D）。
 */
export function StoryBoard({
  position,
  rotationY = 0,
  size,
  title,
}: {
  position: V3;
  rotationY?: number;
  size: [number, number];
  title: string;
}) {
  const listening = useListeningStage((s) => s.id !== null);
  const y0 = position[1];
  const [w0, h0] = size;
  const geo = useMemo(
    () =>
      merge([
        box(w0 + 0.12, h0 + 0.12, 0.08, "#6b4f3a", { pos: [0, 0, -0.05] }),
        ...[-1, 1].map((s) =>
          box(0.1, y0 + h0 / 2, 0.1, "#6b4f3a", {
            pos: [s * (w0 / 2 - 0.1), -(y0 + h0 / 2) / 2 + h0 / 2, -0.12],
          }),
        ),
      ]),
    [w0, h0, y0],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
      {listening ? (
        <ListeningBoard3D width={w0} height={h0} position={[0, 0, 0.01]} />
      ) : (
        <CanvasPanel
          width={w0}
          height={h0}
          ppm={260}
          fontText={title}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#22405c";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "rgba(255,255,255,0.5)";
            ctx.lineWidth = 4;
            ctx.strokeRect(14, 14, w - 28, h - 28);
            fitRuby(ctx, title, w / 2, h * 0.64, w * 0.84, {
              size: h * 0.26,
              color: "#ffffff",
              rubyColor: AR_RUBY,
              align: "center",
            });
          }}
        />
      )}
    </group>
  );
}

/** TextPanel の 行を 1つずつ 押せる ように する（TextPanel と 同じ 場所・大きさ・見出しの 高さを 渡す）。 */
export function PanelRows({
  ids,
  enabled,
  position,
  rotationY = 0,
  size,
  titleH = 0.24,
}: {
  /** 上の 行から 順に（null の 行は 押せない）。 */
  ids: readonly (string | null)[];
  enabled: boolean;
  position: V3;
  rotationY?: number;
  size: [number, number];
  titleH?: number;
}) {
  const [w, h] = size;
  const step = (h * (1 - titleH)) / (ids.length + 0.12);
  const c = Math.cos(rotationY);
  const s = Math.sin(rotationY);
  return (
    <>
      {ids.map((id, i) => {
        if (!id) return null;
        const y = h / 2 - h * titleH - step * (i + 0.58);
        const mx = w / 2 + 0.17;
        return (
          <Interactable
            key={id}
            id={id}
            marker={[position[0] + mx * c, position[1] + y, position[2] - mx * s]}
            disabled={!enabled}
          >
            <group position={position} rotation={[0, rotationY, 0]}>
              <HitBox position={[0, y, 0.04]} size={[w, step * 0.94, 0.05]} />
            </group>
          </Interactable>
        );
      })}
    </>
  );
}

/** 見えない 押す 所（小さい 物・遠い 物を 押しやすく する）。 */
export function HitBox({ position, size }: { position: V3; size: V3 }) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** 自分が 両手で 持って いる 物（自分の 前に ついて くる）。 */
export function InHands({ visible, children }: { visible: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const { pos, yaw } = player;
    g.position.set(pos.x + Math.sin(yaw) * 0.34, 0.82, pos.z + Math.cos(yaw) * 0.34);
    g.rotation.y = yaw;
  });
  return (
    <group ref={ref} visible={visible} userData={{ moves: true }}>
      {children}
    </group>
  );
}
