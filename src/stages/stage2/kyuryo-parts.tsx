import { useEffect, useMemo, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { slipOf, totals, yen } from "@/lib/kyuryo";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  applyKyuryoFx,
  initialKyuryo,
  KYURYO_DONE_AT,
  type KyuryoPhone,
  type KyuryoState,
} from "@/stages/life/kyuryo-state";
import { usePlay } from "@/stages/play-store";
import { SoundRings } from "@/stages/stage2/bosai-parts";
import {
  KYURYO_CAL,
  KYURYO_PHONE,
  KYURYO_SLIP,
  KYURYO_SLIP_SIZE,
} from "@/stages/stage2/kyuryo-shots";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";

/**
 * はじめての 給料明細（ステージ id "kyuryo"。docs/design/08_ランチと飲み会.md §5-7）だけで オフィスに 足す 物。
 * 机の 上の スマホ（銀行の 振込の 知らせ → 予算の アプリ）・給与明細の 紙（content/kyuryo.json の データで 描く）・
 * 小さい カレンダー（25日に まる）。進むのに 要る 字（振込の 金額・明細）は 3D の 中にも 置く（必ず守るルール10）。
 * クリックは どれも Interactable。polyfork の 新しい モデルは 足して いない。
 */

const WHITE = "#ffffff";
const BAND = "#2f6f5b";

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function KyuryoParts() {
  const [st, setSt] = useState<KyuryoState>(() =>
    (KYURYO_DONE_AT[usePlay.getState().sectionId] ?? []).reduce(applyKyuryoFx, initialKyuryo()),
  );
  useEffect(() => onFx((id) => setSt((s) => applyKyuryoFx(s, id))), []);
  const phoneOn = useWaiting("phone");
  const slipOn = useWaiting("meisai");
  const [sx, sy, sz] = KYURYO_SLIP;

  return (
    <>
      {/* 机の 上の スマホ（知らせが 来て いる 間は 音の 輪） */}
      <group position={KYURYO_PHONE}>
        <PhoneStand />
        {st.phone !== "off" && (
          <group position={[0, 0.135, 0.003]} rotation={[-0.2, 0, 0]}>
            <KyuryoPhoneScreen screen={st.phone} />
          </group>
        )}
        {phoneOn && <SoundRings />}
      </group>
      <Interactable
        id="phone"
        marker={[KYURYO_PHONE[0], KYURYO_PHONE[1] + 0.42, KYURYO_PHONE[2]]}
        disabled={!phoneOn}
      >
        <mesh position={[KYURYO_PHONE[0], KYURYO_PHONE[1] + 0.13, KYURYO_PHONE[2]]}>
          <boxGeometry args={[0.3, 0.3, 0.25]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {st.phone !== "off" && (
        <WhySpot
          why="kyuryo-koza"
          position={[KYURYO_PHONE[0] + 0.16, KYURYO_PHONE[1] + 0.12, KYURYO_PHONE[2]]}
          size={[0.1, 0.24, 0.12]}
          markerUp={0.06}
        />
      )}

      {/* 給与明細の 紙（机の 上に 置いて ある。上の はしは おく） */}
      {st.slip && (
        <>
          <Interactable id="meisai" marker={[sx, sy + 0.32, sz]} disabled={!slipOn}>
            <SlipPaper />
          </Interactable>
          <WordSpot
            word="meisai"
            position={[sx - 0.06, sy + 0.04, sz - 0.08]}
            size={[0.14, 0.06]}
            markerUp={0.04}
          />
          <WhySpot
            why="hikareru"
            position={[sx + 0.2, sy + 0.03, sz + 0.02]}
            size={[0.08, 0.06, 0.16]}
            markerUp={0.06}
          />
        </>
      )}

      {/* 小さい カレンダー（5月。25日に まる）と、住民税の なぜ？ */}
      <DeskCalendar />
      <WhySpot
        why="juminzei"
        position={[KYURYO_CAL[0], KYURYO_CAL[1] + 0.08, KYURYO_CAL[2]]}
        size={[0.16, 0.14, 0.1]}
        markerUp={0.05}
      />
    </>
  );
}

/** スマホの 台と 本体（地震の そなえの 机の スマホと 同じ 形）。 */
function PhoneStand() {
  const geo = useMemo(
    () =>
      merge([
        box(0.1, 0.012, 0.08, "#c9ccd3", { pos: [0, 0.006, 0] }),
        box(0.012, 0.09, 0.012, "#c9ccd3", { pos: [0, 0.05, -0.03], rot: [-0.35, 0, 0] }),
        box(0.13, 0.235, 0.012, "#2f3440", { pos: [0, 0.135, -0.005], rot: [-0.2, 0, 0] }),
      ]),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** スマホの 画面（こい 地に 白い 字）。銀行の 振込の 知らせ・予算の アプリ。 */
function KyuryoPhoneScreen({ screen }: { screen: KyuryoPhone }) {
  const tedori = totals(slipOf("me")).tedori;
  const bank = screen === "bank";
  const title = t(bank ? "kyuryo.phone.title" : "kyuryo.phone.kakei");
  const texts = [t("kyuryo.phone.bank"), title, t("kyuryo.phone.from"), t("kyuryo.yen")];
  return (
    <CanvasPanel
      key={screen}
      width={0.115}
      height={0.215}
      ppm={2600}
      emissive
      fontText={texts.join("")}
      draw={(ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, bank ? "#1f5a49" : "#2b4a6e");
        g.addColorStop(1, bank ? "#244a5c" : "#3b3a6a");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = WHITE;
        ctx.font = `800 ${h * 0.07}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText(t("kyuryo.phone.time"), w / 2, h * 0.09);
        if (bank) {
          // 銀行の アプリの 知らせ（木の 葉の しるし・銀行の 名前・振込の 金額・振込んだ 会社）
          ctx.fillStyle = "#2f7d5b";
          ctx.fillRect(w * 0.05, h * 0.15, w * 0.9, h * 0.13);
          drawRuby(ctx, t("kyuryo.phone.bank"), w / 2, h * 0.25, {
            size: h * 0.05,
            color: WHITE,
            align: "center",
          });
          drawRuby(ctx, title, w / 2, h * 0.4, { size: h * 0.048, color: WHITE, align: "center" });
          ctx.fillStyle = "#ffe08a";
          ctx.font = `900 ${h * 0.075}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(`+${tedori.toLocaleString("ja-JP")}`, w / 2, h * 0.56);
          drawRuby(ctx, t("kyuryo.yen"), w * 0.86, h * 0.64, {
            size: h * 0.045,
            color: WHITE,
            align: "center",
          });
          ctx.fillStyle = WHITE;
          ctx.font = `700 ${h * 0.042}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(t("kyuryo.phone.from"), w / 2, h * 0.76);
          // 葉の しるし（字の 無い ロゴ）
          ctx.fillStyle = "#9fdcb8";
          ctx.beginPath();
          ctx.ellipse(w / 2, h * 0.87, w * 0.08, w * 0.045, -0.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 予算の アプリ（色の 帯の 棒）
          drawRuby(ctx, title, w / 2, h * 0.25, { size: h * 0.055, color: WHITE, align: "center" });
          const colors = ["#ffb4a2", "#ffd36b", "#9fdcb8", "#a7c7ff", "#d7b8ff"];
          const done = screen === "kakei-done";
          colors.forEach((c, i) => {
            ctx.fillStyle = c;
            const len = done ? [0.7, 0.45, 0.55, 0.3, 0.6][i]! : 0.15;
            ctx.fillRect(w * 0.12, h * (0.36 + i * 0.1), w * 0.76 * len, h * 0.06);
          });
        }
      }}
    />
  );
}

/** 机の 上の 給与明細（横長の 紙。content/kyuryo.json の 学生の 明細を 描く）。 */
function SlipPaper() {
  const slip = slipOf("me");
  const tt = totals(slip);
  const myName = useGame((s) => s.profile.name);
  const name = `${myName || t("kyuryo.you")} ${t("kyuryo.sama")}`;
  const labels = [
    t("kyuryo.slipTitle"),
    slip.month,
    slip.payday,
    name,
    t("kyuryo.kintai"),
    t("kyuryo.shikyu"),
    t("kyuryo.kojo"),
    t("kyuryo.totalShikyu"),
    t("kyuryo.totalKojo"),
    t("kyuryo.tedori"),
    t("kyuryo.yen"),
    ...slip.kintai.map((r) => r.label + r.unit),
    ...slip.shikyu.map((r) => r.label),
    ...slip.kojo.map((r) => r.label),
  ];
  const [w0, h0] = KYURYO_SLIP_SIZE;
  return (
    <group position={KYURYO_SLIP} rotation={[0, 0.06, 0]}>
      {/* 紙の あつみ（少し 浮かせる） */}
      <mesh position={[0, 0.001, 0]} raycast={() => null}>
        <boxGeometry args={[w0 + 0.004, 0.002, h0 + 0.004]} />
        <meshStandardMaterial color="#e6efe8" />
      </mesh>
      <CanvasPanel
        width={w0}
        height={h0}
        ppm={3000}
        position={[0, 0.0025, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontText={labels.join("")}
        deps={[name]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffefa";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = BAND;
          ctx.lineWidth = h * 0.008;
          ctx.strokeRect(h * 0.02, h * 0.02, w - h * 0.04, h - h * 0.04);
          const ink = "#24302b";
          const s = h * 0.04;
          // 見出し
          drawRuby(ctx, `${t("kyuryo.slipTitle")} ${slip.month}`, w * 0.05, h * 0.12, {
            size: h * 0.058,
            color: BAND,
          });
          drawRuby(ctx, slip.payday, w * 0.52, h * 0.12, { size: s * 0.85, color: "#57606a" });
          drawRuby(ctx, name, w * 0.95, h * 0.12, { size: s, color: ink, align: "right" });
          ctx.fillStyle = BAND;
          ctx.fillRect(w * 0.04, h * 0.145, w * 0.92, h * 0.006);
          // 勤怠（横に 3つ）
          drawRuby(ctx, t("kyuryo.kintai"), w * 0.05, h * 0.225, { size: s * 0.8, color: BAND });
          slip.kintai.forEach((r, i) => {
            const x = w * (0.16 + i * 0.28);
            drawRuby(ctx, r.label, x, h * 0.225, { size: s, color: ink });
            drawRuby(ctx, `${r.value}${r.unit}`, x + w * 0.25, h * 0.225, {
              size: s,
              color: ink,
              align: "right",
            });
          });
          // 支給（左）と 控除（右）
          const col = (
            x0: number,
            head: string,
            rows: { label: string; yen: number }[],
            total: [string, number],
            tint: string,
          ) => {
            drawRuby(ctx, head, x0, h * 0.31, { size: s * 0.8, color: tint });
            rows.forEach((r, i) => {
              const y = h * (0.385 + i * 0.07);
              drawRuby(ctx, r.label, x0, y, { size: s, color: ink });
              ctx.fillStyle = ink;
              ctx.font = `800 ${s}px ${FONT_FAMILY}`;
              ctx.textAlign = "right";
              ctx.fillText(yen(r.yen), x0 + w * 0.42, y);
              ctx.fillStyle = "#dfe8e1";
              ctx.fillRect(x0, y + h * 0.015, w * 0.42, h * 0.003);
            });
            const ty = h * 0.385 + 5 * h * 0.07;
            ctx.fillStyle = tint === BAND ? "#e6f3e9" : "#fbefe6";
            ctx.fillRect(x0 - w * 0.01, ty - h * 0.05, w * 0.44, h * 0.07);
            drawRuby(ctx, total[0], x0, ty, { size: s, color: ink });
            ctx.fillStyle = ink;
            ctx.font = `900 ${s}px ${FONT_FAMILY}`;
            ctx.textAlign = "right";
            ctx.fillText(yen(total[1]), x0 + w * 0.42, ty);
          };
          col(
            w * 0.05,
            t("kyuryo.shikyu"),
            slip.shikyu,
            [t("kyuryo.totalShikyu"), tt.shikyu],
            BAND,
          );
          col(w * 0.53, t("kyuryo.kojo"), slip.kojo, [t("kyuryo.totalKojo"), tt.kojo], "#9a4a2a");
          // 差引支給額（こい 緑の 帯に 白い 字）
          ctx.fillStyle = BAND;
          ctx.fillRect(w * 0.04, h * 0.835, w * 0.92, h * 0.12);
          drawRuby(ctx, t("kyuryo.tedori"), w * 0.07, h * 0.92, { size: s * 1.1, color: WHITE });
          ctx.fillStyle = WHITE;
          ctx.font = `900 ${h * 0.065}px ${FONT_FAMILY}`;
          ctx.textAlign = "right";
          ctx.fillText(yen(tt.tedori), w * 0.93, h * 0.925);
        }}
      />
    </group>
  );
}

/** 机の 上の 小さい カレンダー（5月。25日に 赤い まる）。 */
function DeskCalendar() {
  const [x, y, z] = KYURYO_CAL;
  return (
    <group position={[x, y, z]} rotation={[0, 0.35, 0]}>
      <mesh position={[0, 0.05, -0.02]} rotation={[-0.35, 0, 0]} raycast={() => null}>
        <boxGeometry args={[0.15, 0.11, 0.006]} />
        <meshStandardMaterial color="#c9b79c" />
      </mesh>
      <CanvasPanel
        width={0.14}
        height={0.1}
        ppm={2400}
        position={[0, 0.052, -0.015]}
        rotation={[-0.35, 0, 0]}
        fontText={t("kyuryo.calendar")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = BAND;
          ctx.fillRect(0, 0, w, h * 0.2);
          drawRuby(ctx, t("kyuryo.calendar"), w / 2, h * 0.17, {
            size: h * 0.13,
            color: WHITE,
            align: "center",
          });
          ctx.font = `700 ${h * 0.085}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          for (let d = 1; d <= 31; d += 1) {
            const i = d - 1;
            const cx = w * (0.08 + (i % 7) * 0.14);
            const cy = h * (0.33 + Math.floor(i / 7) * 0.14);
            ctx.fillStyle = i % 7 === 6 ? "#c0392b" : "#3a3a3a";
            ctx.fillText(String(d), cx, cy);
            if (d === 25) {
              ctx.strokeStyle = "#d0453a";
              ctx.lineWidth = h * 0.015;
              ctx.beginPath();
              ctx.arc(cx, cy - h * 0.03, h * 0.065, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }}
      />
    </group>
  );
}
