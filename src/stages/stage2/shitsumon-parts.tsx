import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY, roundRect } from "@/factory/text-canvas";
import type { ShitsumonTask } from "@/content/schema";
import { SHITSUMON_TASKS, termLines, useShitsumon } from "@/lib/shitsumon";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { DEV_MONITOR } from "@/stages/stage2/shitsumon-shots";
import { WhySpot } from "@/three/WhySpot";

/**
 * チャットで 質問（ステージ id "shitsumon"。docs/design/09_チケットと朝礼.md §12）だけで オフィスに 足す 物。
 * 自分の 席の ノートパソコンの 右に 立てた モニター（ターミナル）。進むのに 要る 字（エラーの 文・動いた こと）は、
 * HTML の 画面だけで なく この 3D の 画面にも 出す（VR で 困らない ように）。字は 本物と 同じ 英語。
 * モニターの ふちの 黄色い 付せん「15分」と、「日本の なぜ？」2つ（15分 考えて 聞く・エラーの 文を 貼る）。
 */

/** モニターに 出す 字（課題ごと。上級は 1つの 箱で 質問する 課題 = ask.free の ある もの）。 */
function screenOf(task: ShitsumonTask) {
  const errOf = (lines: readonly string[]) =>
    termLines(lines).find((l) => l.kind === "error")?.text ?? "";
  return {
    task,
    err1: errOf(task.run.out),
    err2: errOf(task.fix.rerun),
    // npm の 見出しの 行（> aoba-reserve@0.1.0 dev・> vite など）
    head: termLines(task.run.out)
      .filter((l) => l.kind === "out" && l.text.startsWith(">"))
      .map((l) => l.text),
    ready: termLines(task.setup.rerun)
      .filter((l) => l.kind === "ok")
      .map((l) => l.text.trim()),
  };
}
type ScreenText = ReturnType<typeof screenOf>;
const BASIC = screenOf(SHITSUMON_TASKS[0]!);
const ADV = screenOf(SHITSUMON_TASKS.find((x) => x.ask.free) ?? SHITSUMON_TASKS[0]!);

type Screen = "idle" | "error1" | "error2" | "ready";
const ORDER: Screen[] = ["idle", "error1", "error2", "ready"];

/** 文を 幅に 合わせて 行に 分ける（英語。空白で 切る）。 */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of text.split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width > max && cur) {
      out.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

function drawTerminal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  screen: Screen,
  text: ScreenText,
) {
  const { task: TASK } = text;
  ctx.fillStyle = "#161b22";
  ctx.fillRect(0, 0, w, h);
  // 上の 帯（まるい 3つの 点と 題）
  ctx.fillStyle = "#0d1117";
  ctx.fillRect(0, 0, w, h * 0.1);
  ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(w * (0.03 + i * 0.03), h * 0.05, h * 0.018, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#ffffff";
  const fs = h * 0.058;
  ctx.font = `700 ${fs}px ui-monospace, Menlo, monospace`;
  ctx.fillText(`zsh — ~/work/${TASK.repo}`, w * 0.14, h * 0.068);

  if (screen === "ready") {
    // 左: ターミナル（ready）・右: ブラウザの Aoba の 予約の 画面
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`$ ${TASK.run.cmd}`, w * 0.03, h * 0.2);
    ctx.fillStyle = "#1f5c3a";
    ctx.fillRect(w * 0.02, h * 0.25, w * 0.44, h * 0.2);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${fs}px ui-monospace, Menlo, monospace`;
    text.ready.forEach((l, i) => ctx.fillText(`✓ ${l}`, w * 0.03, h * (0.32 + i * 0.09), w * 0.42));
    // ブラウザ
    const bx = w * 0.5;
    const by = h * 0.16;
    const bw = w * 0.47;
    const bh = h * 0.8;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, bx, by, bw, bh, h * 0.02);
    ctx.fill();
    ctx.fillStyle = "#e6e9ee";
    ctx.fillRect(bx, by, bw, bh * 0.12);
    ctx.fillStyle = "#1f2328";
    ctx.font = `700 ${fs * 0.85}px ui-monospace, Menlo, monospace`;
    ctx.fillText("localhost:5173", bx + bw * 0.05, by + bh * 0.085);
    ctx.fillStyle = "#4f9a6b";
    ctx.fillRect(bx, by + bh * 0.12, bw, bh * 0.2);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${fs * 1.4}px ${FONT_FAMILY}`;
    ctx.fillText("Aoba", bx + bw * 0.06, by + bh * 0.27);
    // 抹茶の まるい 器と、予約の ボタン
    ctx.fillStyle = "#cfe8c4";
    ctx.beginPath();
    ctx.arc(bx + bw * 0.28, by + bh * 0.58, bh * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6fae5a";
    ctx.beginPath();
    ctx.arc(bx + bw * 0.28, by + bh * 0.58, bh * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e08a3c";
    roundRect(ctx, bx + bw * 0.55, by + bh * 0.5, bw * 0.38, bh * 0.14, bh * 0.04);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${fs}px ${FONT_FAMILY}`;
    ctx.fillText("RESERVE", bx + bw * 0.6, by + bh * 0.6);
    ctx.fillStyle = "#d0d7de";
    for (let i = 0; i < 3; i += 1)
      ctx.fillRect(bx + bw * 0.06, by + bh * (0.8 + i * 0.05), bw * (0.8 - i * 0.2), bh * 0.02);
    return;
  }

  let y = h * 0.2;
  const line = (s: string) => {
    ctx.fillText(s, w * 0.03, y);
    y += fs * 1.35;
  };
  ctx.fillStyle = "#ffffff";
  line(`$ ${TASK.run.cmd}`);
  if (screen === "idle") {
    // カーソルだけ
    ctx.fillRect(
      w * 0.03 + ctx.measureText(`$ ${TASK.run.cmd} `).width,
      y - fs * 2.1,
      fs * 0.55,
      fs,
    );
    return;
  }
  text.head.forEach(line);
  const err = screen === "error1" ? text.err1 : text.err2;
  ctx.font = `800 ${fs * 1.05}px ui-monospace, Menlo, monospace`;
  const rows = wrap(ctx, `✕ ${err}`, w * 0.9);
  const top = y - fs * 0.6;
  ctx.fillStyle = "#5c1f24";
  ctx.fillRect(w * 0.02, top - fs * 0.6, w * 0.96, rows.length * fs * 1.4 + fs * 0.7);
  ctx.fillStyle = "#ffffff";
  y = top + fs * 0.4;
  rows.forEach((r) => {
    ctx.fillText(r, w * 0.04, y);
    y += fs * 1.4;
  });
}

/** adv: 上級（shitsumon-adv。ポートの エラー。docs/design/09_チケットと朝礼.md §12-8）。 */
export function ShitsumonParts({ adv = false }: { adv?: boolean }) {
  const text = adv ? ADV : BASIC;
  const sectionId = usePlay((s) => s.sectionId);
  const stored = useShitsumon((s) => s.screen);
  // ステージに 入る たびに はじめから（前に 遊んだ 時の 画面・書いた 文を 残さない）
  useEffect(() => {
    useShitsumon.setState({
      screen: "idle",
      question: null,
      follow: null,
      reply: null,
      thanks: null,
    });
  }, []);
  // 場面から 始めた ときも、そこまでの 画面に する（2つ目・3つ目の 場面は 2つ目の エラーから）
  const base: Screen =
    sectionId === "s01-kankyo" || sectionId === "s01-api" || !sectionId ? "idle" : "error2";
  const screen = ORDER[Math.max(ORDER.indexOf(stored), ORDER.indexOf(base))]!;

  const monitorGeo = useMemo(
    () =>
      merge([
        // 台と 柱
        box(0.22, 0.015, 0.16, "#3a3f47", { pos: [0, 0.7275, 0] }),
        box(0.04, 0.2, 0.03, "#3a3f47", { pos: [0, 0.83, -0.02] }),
        // ふち
        box(0.6, 0.37, 0.025, "#2a2e35", { pos: [0, DEV_MONITOR[1], -0.01] }),
      ]),
    [],
  );
  useEffect(() => () => monitorGeo.dispose(), [monitorGeo]);

  const sticky = t("shitsumon.sticky");

  return (
    <>
      <group position={[DEV_MONITOR[0], 0, DEV_MONITOR[2]]} rotation={[0, -0.18, 0]}>
        <mesh geometry={monitorGeo} material={FLAT} />
        <CanvasPanel
          width={0.56}
          height={0.33}
          ppm={1400}
          position={[0, DEV_MONITOR[1], 0.0035]}
          emissive
          deps={[screen, text]}
          draw={(ctx, w, h) => drawTerminal(ctx, w, h, screen, text)}
        />
        {/* モニターの ふちの 黄色い 付せん（15分 考えて 分からなければ 聞く） */}
        <CanvasPanel
          width={0.11}
          height={0.09}
          ppm={1600}
          position={[0.255, DEV_MONITOR[1] + 0.2, 0.006]}
          rotation={[0, 0, -0.12]}
          fontText={sticky}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#ffe066";
            ctx.fillRect(0, 0, w, h);
            // 2行（「15分で」と「相談」）
            sticky.split(" ").forEach((part, k) =>
              drawRuby(ctx, part, w / 2, h * (0.5 + k * 0.4), {
                size: h * 0.25,
                color: "#3a332c",
                align: "center",
              }),
            );
          }}
        />
      </group>

      {/* 日本の なぜ？（付せんの 横・モニターの 横）。上級は 初級で 見た 説明の 代わりに「まとめて 送る」 */}
      {adv ? (
        <WhySpot
          why="shitsumon-matomeru"
          position={[DEV_MONITOR[0] + 0.5, 0.85, DEV_MONITOR[2] + 0.15]}
          size={[0.2, 0.25, 0.2]}
        />
      ) : (
        <>
          <WhySpot
            why="shitsumon-15fun"
            position={[DEV_MONITOR[0] + 0.3, DEV_MONITOR[1] + 0.24, DEV_MONITOR[2] + 0.05]}
            size={[0.14, 0.14, 0.1]}
          />
          <WhySpot
            why="shitsumon-error"
            position={[DEV_MONITOR[0] + 0.5, 0.85, DEV_MONITOR[2] + 0.15]}
            size={[0.2, 0.25, 0.2]}
          />
        </>
      )}
    </>
  );
}
