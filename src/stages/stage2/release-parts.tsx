import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { Prop } from "@/factory/props";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { planForHappyo, yen } from "@/lib/ido-happyo";
import { useIdoPlan } from "@/lib/ido-plan";
import { releaseWeek, useRelease, type ReleaseWeek } from "@/lib/ido-release";
import { t, type UiKey } from "@/lib/t";
import { GROUND } from "@/stages/ido/chosa-store";
import { usePlay } from "@/stages/play-store";
import { CAL_H, CAL_SCREEN, CAL_W, CAL_Y } from "@/stages/stage2/mail-shots";
import { emoji } from "@/stages/stage2/Whiteboard";
import { Interactable } from "@/three/Interactable";
import type { Shot } from "@/three/layout";

/**
 * リリースの あと（ステージ id "ido-release"。docs/design/19_案件の構成.md §27）の オフィスの かべの 画面。
 * 自分の IDOの 1日の 数（前を 通った 人 → QR を 読んだ 人 → 最後まで 読んだ 人 → 買った 人）が 出る。
 * 直し方を 選ぶと、次の 週の 数に 変わる（進むのに 要る 情報を 3D の 中にも 置く。AGENTS.md ルール10）。
 * 濃い 色の 上の 字と ふりがなは 白。
 */

export const RELEASE_SHOTS: Record<string, Shot> = {
  "release-screen": {
    pos: [CAL_SCREEN[0], 1.1, -2.75],
    look: [CAL_SCREEN[0], 1.06, CAL_SCREEN[2]],
    fov: 44,
  },
};

/** 4つの 数（上から 順に 少なく なる）。 */
export const RELEASE_ROWS: readonly {
  id: "passers" | "qr" | "read" | "buy";
  icon: string;
  key: UiKey;
  color: string;
}[] = [
  { id: "passers", icon: "🚶", key: "release.row.passers", color: "#3a64a0" },
  { id: "qr", icon: "📱", key: "release.row.qr", color: "#1f758e" },
  { id: "read", icon: "📖", key: "release.row.read", color: "#1f7a4d" },
  { id: "buy", icon: "🎟️", key: "release.row.buy", color: "#a8432c" },
];

/** 棒の 長さ（0〜1）。QR を 読んだ 人と くらべる。前を 通った 人は 数が 大きく ちがうので 棒を 出さない（null）。 */
export function rowRate(w: ReleaseWeek, id: "passers" | "qr" | "read" | "buy", max: number) {
  if (id === "passers") return null;
  return Math.min(1, w[id] / max);
}

/** 自分の 企画シートの 今の 数と、直した あとの 数。 */
export function useWeeks() {
  const raw = useIdoPlan((s) => s.plan);
  const fix = useRelease((s) => s.fix);
  return useMemo(() => {
    const { plan } = planForHappyo(raw);
    return {
      plan,
      before: releaseWeek(GROUND, plan, null),
      after: fix ? releaseWeek(GROUND, plan, fix) : null,
    };
  }, [raw, fix]);
}

export function ReleaseScreen() {
  const waiting = usePlay((s) => s.waitingFor === "click:release-screen");
  const showAfter = useRelease((s) => s.after);
  const { before, after } = useWeeks();
  useEffect(() => useRelease.setState({ fix: null, after: false }), []);
  const now = showAfter && after ? after : before;
  const title = t(showAfter && after ? "release.screenAfter" : "release.screenTitle");
  const max = Math.max(before.qr, now.qr);
  return (
    <>
      <group position={CAL_SCREEN}>
        <Prop url="office/wall-display" position={[0, 0, 0]} />
        <CanvasPanel
          width={CAL_W}
          height={CAL_H}
          ppm={640}
          position={[0, CAL_Y, 0.075]}
          emissive
          fontText={title + RELEASE_ROWS.map((r) => t(r.key)).join("") + t("release.yen")}
          deps={[title, JSON.stringify(now)]}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#f6f8fa";
            ctx.fillRect(0, 0, w, h);
            const band = h * 0.15;
            ctx.fillStyle = showAfter ? "#a8432c" : "#1f4f7a";
            ctx.fillRect(0, 0, w, band);
            drawRuby(ctx, title, w * 0.03, band * 0.8, { size: band * 0.4, color: "#ffffff" });
            drawRuby(ctx, t("release.yen", { yen: yen(now.yen) }), w * 0.97, band * 0.8, {
              size: band * 0.36,
              color: "#ffffff",
              align: "right",
            });
            RELEASE_ROWS.forEach((r, i) => {
              const y = band + h * (0.03 + i * 0.2);
              const rh = h * 0.18;
              emoji(ctx, r.icon, w * 0.05, y + rh * 0.55, h * 0.08);
              drawRuby(ctx, t(r.key), w * 0.1, y + rh * 0.72, {
                size: h * 0.055,
                color: "#2b2622",
              });
              const rate = rowRate(now, r.id, max);
              if (rate !== null) {
                const x0 = w * 0.5;
                const full = w * 0.3;
                ctx.fillStyle = "#e3e8ee";
                roundRect(ctx, x0, y + rh * 0.3, full, rh * 0.45, rh * 0.2);
                ctx.fill();
                ctx.fillStyle = r.color;
                roundRect(
                  ctx,
                  x0,
                  y + rh * 0.3,
                  Math.max(rh * 0.45, full * rate),
                  rh * 0.45,
                  rh * 0.2,
                );
                ctx.fill();
              }
              drawRuby(ctx, t("release.people", { n: yen(now[r.id]) }), w * 0.98, y + rh * 0.72, {
                size: h * 0.065,
                color: r.color,
                align: "right",
              });
            });
          }}
        />
      </group>
      {waiting && (
        <Interactable
          id="release-screen"
          approach={[CAL_SCREEN[0], -3.85]}
          marker={[CAL_SCREEN[0], CAL_Y + CAL_H / 2 + 0.15, CAL_SCREEN[2] + 0.1]}
        >
          <mesh position={[CAL_SCREEN[0], CAL_Y, CAL_SCREEN[2] + 0.12]}>
            <boxGeometry args={[CAL_W + 0.1, CAL_H + 0.1, 0.12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}
