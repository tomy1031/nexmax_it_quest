import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { LaptopScreen } from "@/factory/small-parts";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { KINTAI, linePos, showTime, todayLabel } from "@/lib/kintai";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { applyKintaiFx, kintaiAt, useKintaiScene } from "@/stages/stage2/kintai-state";
import { KINTAI_MY_DESK, KINTAI_PAPERS, KINTAI_RECORDER } from "@/stages/stage2/kintai-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";

/**
 * 勤怠と 退勤（ステージ id "kintai"。docs/design/12_1日目の流れ.md §5-4）だけで オフィスに 足す 物。
 * 夕方の 時計（17:30）・かばん・エレベーターの 戸は 夕方の 日報と 同じ 物（nippo-parts.tsx）を 使う。
 * - 自分の ノートパソコンの 画面: 勤怠の 画面（1日の 線と 今日の 行）→ ロックの 画面。
 * - 机の 上の 書類（押すと 引き出しに しまう）。
 * - 退勤の 機械（エレベーターの 右の かべ。出勤・退勤の ボタンと 社員証を かざす 所。押したら 退勤の 時刻が 出る）。
 * 進むのに 要る 字（今日の 日付・時刻・出勤の 時刻）は 3D の 中にも 置く（必ず守るルール10）。クリックは どれも Interactable。
 */

const WHITE = "#ffffff";
const NAVY = "#1d3557";
const GREEN = "#2f9e6e";
const ORANGE = "#d9772b";

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function KintaiParts() {
  // 場面の はじめの 様子（とちゅうから 始めた ときは もう 終わった fx を 当てる）
  useEffect(() => {
    useKintaiScene.setState(kintaiAt(usePlay.getState().sectionId));
    const off = onFx((id) => useKintaiScene.setState((s) => applyKintaiFx(s, id)));
    return () => {
      off();
      useKintaiScene.setState(kintaiAt(""));
    };
  }, []);
  const st = useKintaiScene();
  const papersOn = useWaiting("kintai-papers");

  return (
    <>
      {/* 自分の ノートパソコンの 画面（OfficeFloorScene の 画面の 代わり。様子が 変わると 描きなおす） */}
      <LaptopScreen
        key={`${st.input}-${st.lock}`}
        position={[KINTAI_MY_DESK[0], 0.72, KINTAI_MY_DESK[1] - 0.05]}
        ppm={900}
        draw={(ctx, w, h) => (st.lock ? drawLock(ctx, w, h) : drawKintai(ctx, w, h, st.input))}
      />

      {/* 机の 上の 書類（しまったら 消える） */}
      {!st.papers && (
        <Interactable
          id="kintai-papers"
          approach={[KINTAI_PAPERS[0], 1.7]}
          marker={[KINTAI_PAPERS[0], KINTAI_PAPERS[1] + 0.35, KINTAI_PAPERS[2]]}
          disabled={!papersOn}
        >
          <Prop url="office/paper-stack" position={KINTAI_PAPERS} rotationY={0.25} />
          <mesh position={[KINTAI_PAPERS[0], KINTAI_PAPERS[1] + 0.06, KINTAI_PAPERS[2]]}>
            <boxGeometry args={[0.36, 0.16, 0.3]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}

      <TaikinRecorder out={st.out} />
    </>
  );
}

/** 退勤の 機械（手前の かべ）。勤怠と 退勤（kintai）と、夕方の 日報（nippo）で 使う。day は 画面に 出す 日。 */
export function TaikinRecorder({ out, day }: { out: boolean; day?: string }) {
  const recorderOn = useWaiting("time-recorder");
  const [rx, ry, rz] = KINTAI_RECORDER;
  return (
    <>
      {/* 退勤の 機械（手前の かべ） */}
      <group position={KINTAI_RECORDER} rotation={[0, Math.PI, 0]}>
        <RecorderBody />
        <CanvasPanel
          width={0.36}
          height={0.44}
          ppm={900}
          position={[0, 0, 0.052]}
          emissive
          deps={[out]}
          fontText={`${t("kintai.in")}${t("kintai.out")}${t("kintai.card")}${todayLabel(day)}`}
          draw={(ctx, w, h) => drawRecorder(ctx, w, h, out, day)}
        />
      </group>
      <Interactable
        id="time-recorder"
        approach={[rx, rz - 1.0]}
        marker={[rx, ry + 0.45, rz - 0.1]}
        disabled={!recorderOn}
      >
        <mesh position={[rx, ry, rz - 0.06]}>
          <boxGeometry args={[0.5, 0.6, 0.14]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {/* 退勤の ボタンの ことば・なぜ？（ゲートの 時間） */}
      <WordSpot
        word="taikin"
        position={[rx - 0.08, ry - 0.01, rz - 0.06]}
        size={[0.12, 0.07]}
        rotationY={Math.PI}
        markerUp={0.04}
      />
      <WhySpot
        why="kintai-gate"
        position={[rx - 0.33, ry + 0.05, rz - 0.08]}
        size={[0.12, 0.16, 0.1]}
        markerUp={0.06}
      />
    </>
  );
}

/** 機械の 箱（うすい 灰色。かべに つける）。 */
function RecorderBody() {
  const geo = useMemo(
    () =>
      merge([
        box(0.44, 0.54, 0.08, "#d9dde3", { pos: [0, 0, 0.0] }),
        box(0.4, 0.5, 0.01, "#2b3242", { pos: [0, 0, 0.04] }),
        // 下の 台（社員証を かざす 所の 出っぱり）
        box(0.3, 0.05, 0.1, "#c4c9d1", { pos: [0, -0.3, 0.04] }),
      ]),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 機械の 画面: 日付・時刻・出勤（緑）と 退勤（オレンジ）の ボタン・社員証を かざす 所。押したら 退勤の 時刻。 */
function drawRecorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  out: boolean,
  day?: string,
) {
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = WHITE;
  ctx.textAlign = "center";
  ctx.font = `700 ${h * 0.045}px ${FONT_FAMILY}`;
  ctx.fillText(KINTAI.system, w / 2, h * 0.07);
  drawRuby(ctx, todayLabel(day), w / 2, h * 0.17, {
    size: h * 0.06,
    color: WHITE,
    align: "center",
  });
  // 時刻（押す 前は 定時の すぐ あと、押したら 退勤の 時刻）
  ctx.fillStyle = WHITE;
  ctx.textAlign = "center";
  ctx.font = `900 ${h * 0.15}px ${FONT_FAMILY}`;
  ctx.fillText(showTime(KINTAI.today.out), w / 2, h * 0.36);
  // ボタン 2つ
  const btn = (x: number, color: string, label: string, lit: boolean) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = out && !lit ? 0.35 : 1;
    ctx.beginPath();
    ctx.roundRect(x, h * 0.43, w * 0.4, h * 0.17, h * 0.03);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawRuby(ctx, label, x + w * 0.2, h * 0.56, { size: h * 0.07, color: WHITE, align: "center" });
  };
  btn(w * 0.07, GREEN, t("kintai.in"), false);
  btn(w * 0.53, ORANGE, t("kintai.out"), true);
  // 社員証を かざす 所（押したら ✓ と 退勤の 時刻）
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = Math.max(2, h * 0.008);
  ctx.setLineDash([h * 0.02, h * 0.015]);
  ctx.strokeRect(w * 0.18, h * 0.66, w * 0.64, h * 0.27);
  ctx.setLineDash([]);
  if (out) {
    ctx.fillStyle = "#1f7a4d";
    ctx.fillRect(w * 0.18, h * 0.66, w * 0.64, h * 0.27);
    ctx.fillStyle = WHITE;
    ctx.textAlign = "center";
    ctx.font = `900 ${h * 0.09}px ${FONT_FAMILY}`;
    ctx.fillText(`✓ ${showTime(KINTAI.today.out)}`, w / 2, h * 0.79);
    drawRuby(ctx, t("kintai.out"), w / 2, h * 0.9, {
      size: h * 0.05,
      color: WHITE,
      align: "center",
    });
  } else {
    drawRuby(ctx, t("kintai.card"), w / 2, h * 0.83, {
      size: h * 0.06,
      color: WHITE,
      align: "center",
    });
  }
  ctx.textAlign = "left";
}

/** パソコンの 勤怠の 画面（紺の 帯・1日の 線・今日の 行）。入れた あとは 出勤と 休けいが 入る。 */
function drawKintai(ctx: CanvasRenderingContext2D, w: number, h: number, input: boolean) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, w, h * 0.18);
  ctx.fillStyle = WHITE;
  ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
  ctx.fillText(KINTAI.system, w * 0.04, h * 0.13);
  // 1日の 線（8時〜19時）と 出来事の 点。ランチは 帯
  const x0 = w * 0.06;
  const x1 = w * 0.94;
  const y = h * 0.42;
  ctx.strokeStyle = "#8c959f";
  ctx.lineWidth = h * 0.02;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.textAlign = "center";
  for (const e of KINTAI.today.events) {
    const a = x0 + (x1 - x0) * linePos(e.at);
    if (e.to) {
      const b = x0 + (x1 - x0) * linePos(e.to);
      ctx.fillStyle = "#f2b33d";
      ctx.fillRect(a, y - h * 0.05, b - a, h * 0.1);
    } else {
      ctx.fillStyle = e.kind === "gate" ? GREEN : "#5b6b8c";
      ctx.beginPath();
      ctx.arc(a, y, h * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
    if (e.kind) {
      ctx.fillStyle = "#3a332c";
      ctx.font = `800 ${h * 0.075}px ${FONT_FAMILY}`;
      ctx.fillText(showTime(e.at), a, y - h * 0.08);
    }
  }
  // 今日の 行（出勤・休けい・退勤）。入れる 前は 空、退勤は いつも 空（帰る ときに 押す）
  const cells = [
    input ? showTime(KINTAI.today.gate) : "--:--",
    input ? KINTAI.today.rest : "-:--",
    "--:--",
  ];
  cells.forEach((c, i) => {
    const cx = w * (0.2 + i * 0.3);
    ctx.fillStyle = i === 2 ? "#fbe3cf" : input ? "#e6f5ee" : "#eef1f5";
    ctx.fillRect(cx - w * 0.13, h * 0.6, w * 0.26, h * 0.3);
    ctx.fillStyle = "#3a332c";
    ctx.font = `900 ${h * 0.12}px ${FONT_FAMILY}`;
    ctx.fillText(c, cx, h * 0.8);
  });
  ctx.textAlign = "left";
}

/** ロックの 画面（こい 青に 白い かぎ）。 */
function drawLock(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#22305e");
  g.addColorStop(1, "#3d5aa8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = h * 0.05;
  const cx = w / 2;
  ctx.beginPath();
  ctx.arc(cx, h * 0.42, h * 0.13, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(cx - h * 0.2, h * 0.42, h * 0.4, h * 0.3, h * 0.04);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.font = `800 ${h * 0.1}px ${FONT_FAMILY}`;
  ctx.fillText(showTime(KINTAI.today.out), cx, h * 0.88);
  ctx.textAlign = "left";
}
