import { useMemo } from "react";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { COMPE_PLACE, planForHappyo, talkSpot, yen } from "@/lib/ido-happyo";
import { useIdoPlan } from "@/lib/ido-plan";
import { useListeningStage } from "@/lib/listening/stage-store";
import { DEFAULT_AVATAR, useGame, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import {
  COMPE_BOARD_H,
  COMPE_BOARD_POS,
  COMPE_BOARD_W,
  HAPPYO_STAND,
  useCompe,
  type CompeSlide,
} from "@/stages/stage2/compe-state";
import { drawBlock, emoji } from "@/stages/stage2/Whiteboard";
import { Interactable } from "@/three/Interactable";

/**
 * 社内コンペ（ステージ id "ido-compe"。docs/design/19_案件の構成.md §26）の 会議室の 物。
 * - CompeScreen: 天井から 下ろした スクリーン。学生の 企画シートの スライドが、発表に 合わせて 変わる。
 *   社長が 採用すると、企画の ポスターに なる（進むのに 要る 情報を 3D の 中にも 置く。AGENTS.md ルール10）。
 * - HappyoStand: 発表する 人が 立つ 所の 印。
 * 濃い 色の 上の 字と ふりがなは 白。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
export const lookOf = (id: string): AvatarConfig => ({
  ...DEFAULT_AVATAR,
  ...LOOKS.find((c) => c.id === id)!.look,
  bag: false,
});

interface SlideText {
  icon: string;
  head: string;
  big: string;
  sub: string;
}

function useSlide(slide: CompeSlide): SlideText {
  const raw = useIdoPlan((s) => s.plan);
  const nickname = useGame((s) => s.profile.nickname);
  return useMemo(() => {
    const { plan } = planForHappyo(raw);
    const spot = talkSpot(plan);
    switch (slide) {
      case "title":
        return {
          icon: "🏆",
          head: t("compe.slide.title"),
          big: t("compe.slide.titleBig"),
          sub: "",
        };
      case "open":
        return {
          icon: "🏯",
          head: t("compe.step.open"),
          big: t("compe.slide.openBig"),
          sub: t("compe.slide.by", { name: nickname }),
        };
      case "who":
        return { icon: "🙋", head: t("compe.step.who"), big: plan.who ?? "", sub: "" };
      case "story":
        return {
          icon: spot.icon,
          head: t("compe.step.story"),
          big: spot.name,
          sub: spot.story.join(" "),
        };
      case "price":
        return {
          icon: "🎟️",
          head: t("compe.step.price"),
          big: t("ido.price", { price: yen(plan.price) }),
          sub: plan.priceReason ?? "",
        };
      case "reward":
        return {
          icon: "🏅",
          head: t("compe.step.reward"),
          big: plan.reward,
          sub: COMPE_PLACE.shops
            .filter((x) => plan.shops.includes(x.id))
            .map((x) => x.icon)
            .join(" "),
        };
      case "close":
        return { icon: "🙇", head: t("compe.step.close"), big: t("compe.slide.closeBig"), sub: "" };
      case "shitsumon":
        return { icon: "❓", head: t("compe.slide.qHead"), big: t("compe.slide.qBig"), sub: "" };
      case "saiyo":
        return {
          icon: "🏯",
          head: t("compe.slide.saiyoHead"),
          big: t("compe.slide.openBig"),
          sub: plan.who ?? "",
        };
      case "owari":
        return {
          icon: "🎓",
          head: t("release.owari.head"),
          big: t("release.owari.big", { name: nickname }),
          sub: t("release.owari.sub"),
        };
    }
  }, [slide, raw, nickname]);
}

const CONFETTI = ["#ff8fa3", "#ffd166", "#8ecae6", "#95d5b2", "#cdb4db", "#ffb703"];

export function CompeScreen() {
  const slide = useCompe((s) => s.slide);
  const s = useSlide(slide);
  const listening = useListeningStage((x) => x.id !== null);
  const won = slide === "saiyo" || slide === "owari";
  return (
    <group position={COMPE_BOARD_POS}>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[COMPE_BOARD_W + 0.1, COMPE_BOARD_H + 0.1, 0.04]} />
        <meshStandardMaterial color="#e8ebef" />
      </mesh>
      {/* スクリーンの 下の おもり */}
      <mesh position={[0, -COMPE_BOARD_H / 2 - 0.07, 0]}>
        <boxGeometry args={[COMPE_BOARD_W + 0.12, 0.05, 0.05]} />
        <meshStandardMaterial color="#59636f" />
      </mesh>
      {/* 社長の 話を 聞く 間は、いまの 文（虫食い）を ここに 大きく 出す（§26-8） */}
      {listening ? (
        <ListeningBoard3D width={COMPE_BOARD_W} height={COMPE_BOARD_H} position={[0, 0, 0.01]} />
      ) : (
        <CanvasPanel
          width={COMPE_BOARD_W}
          height={COMPE_BOARD_H}
          ppm={400}
          emissive
          deps={[slide, s]}
          fontText={s.head + s.big + s.sub + t("compe.slide.saiyo")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = won ? "#fff4d6" : "#fdfcf8";
            ctx.fillRect(0, 0, w, h);
            if (won)
              for (let i = 0; i < 46; i += 1) {
                ctx.fillStyle = CONFETTI[i % CONFETTI.length]!;
                const x = ((i * 0.137) % 1) * w;
                const y = h * 0.2 + ((i * 0.291) % 1) * h * 0.78;
                // まん中の 字に かからない 所だけ
                if (x > w * 0.16 && x < w * 0.84) continue;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(i);
                ctx.fillRect(-10, -5, 20, 10);
                ctx.restore();
              }
            const band = h * 0.19;
            ctx.fillStyle = won ? "#a8432c" : "#1f4f7a";
            ctx.fillRect(0, 0, w, band);
            drawRuby(ctx, s.head, w * 0.04, band * 0.8, { size: band * 0.42, color: "#ffffff" });
            ctx.font = `900 ${band * 0.4}px sans-serif`;
            ctx.textAlign = "right";
            ctx.fillStyle = "#ffffff";
            ctx.fillText("IDO", w * 0.96, band * 0.72);
            emoji(ctx, s.icon, w * 0.13, h * 0.52, h * 0.2);
            const long = s.big.length > 14;
            drawBlock(
              ctx,
              s.big,
              w * 0.25,
              h * (s.sub ? 0.24 : 0.32),
              w * 0.71,
              h * (s.sub ? 0.36 : 0.5),
              long ? 66 : 92,
              "#2b2622",
              "left",
            );
            if (s.sub)
              drawBlock(ctx, s.sub, w * 0.25, h * 0.62, w * 0.71, h * 0.34, 46, "#5a3a22", "left");
            if (slide === "saiyo") {
              ctx.save();
              ctx.translate(w * 0.86, h * 0.36);
              ctx.rotate(-0.16);
              ctx.fillStyle = "#c0302b";
              roundRect(ctx, -w * 0.11, -h * 0.12, w * 0.22, h * 0.23, 22);
              ctx.fill();
              drawRuby(ctx, t("compe.slide.saiyo"), 0, h * 0.065, {
                size: h * 0.11,
                color: "#ffffff",
                align: "center",
              });
              ctx.restore();
            }
          }}
        />
      )}
    </group>
  );
}

/** 発表する 所（スクリーンの 右の 床の 印）。 */
export function HappyoStand() {
  const waiting = usePlay((s) => s.waitingFor === "click:happyo-stand");
  return (
    <Interactable
      id="happyo-stand"
      approach={[HAPPYO_STAND[0], HAPPYO_STAND[2]]}
      marker={[HAPPYO_STAND[0], 1.2, HAPPYO_STAND[2]]}
      disabled={!waiting}
    >
      <mesh position={[HAPPYO_STAND[0], 0.02, HAPPYO_STAND[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.24, 0.34, 32]} />
        <meshBasicMaterial color="#e08a1e" transparent opacity={waiting ? 0.95 : 0.35} />
      </mesh>
      <mesh position={[HAPPYO_STAND[0], 0.6, HAPPYO_STAND[2]]} visible={waiting}>
        <boxGeometry args={[0.7, 1.2, 0.5]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Interactable>
  );
}
