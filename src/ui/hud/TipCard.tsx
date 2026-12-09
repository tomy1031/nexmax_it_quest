import { useState, type CSSProperties, type ReactNode } from "react";
import tipsJson from "@content/tips.json";
import type { Tip } from "@/content/schema";
import { t } from "@/lib/t";
import { playActions, usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { IconBulb } from "@/ui/icons";

/** 豆知識（content/tips.json）。台本の tip と、メニューの「豆知識ずかん」が 使う。 */
export const TIPS = (tipsJson.tips as Tip[]).reduce<Record<string, Tip>>(
  (m, tip) => ((m[tip.id] = tip), m),
  {},
);
const BASE = import.meta.env.BASE_URL;
const PLATE = { "--p-bg": "var(--color-amber-btn)" } as CSSProperties;

export function TipView({
  tip,
  onClose,
  label = t("hud.tip"),
  testid = "tip",
  note,
}: {
  tip: Tip;
  onClose: () => void;
  /** 左上の 札の 字（「日本の なぜ？」の カードも この 形を 使う）。 */
  label?: string;
  testid?: string;
  /** ボタンの 上に 出す ひとこと（見つけた 数 など）。 */
  note?: ReactNode;
}) {
  const [more, setMore] = useState(false);
  const [en, setEn] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  return (
    <div
      className="glass-light pop text-ink soft-scroll relative flex max-h-full w-full max-w-[760px] flex-col gap-3 overflow-y-auto rounded-[32px] px-7 pt-6 pb-6"
      data-testid={testid}
    >
      {/* 札（カードの 左上に のる） */}
      <span className="nameplate self-start text-base" style={PLATE}>
        <IconBulb className="mr-1 h-4 w-4" />
        <RubyText text={label} />
      </span>
      <h3 className="text-[28px] leading-[1.9] font-extrabold">
        <RubyText text={tip.title} />
      </h3>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <div className="border-line relative grid aspect-[4/3] w-full shrink-0 place-items-center overflow-hidden rounded-[22px] border-2 bg-[linear-gradient(180deg,#e3f6ea,#fffaf0)] shadow-[inset_0_0_0_3px_rgb(255_255_255/0.75),0_3px_0_rgb(214_190_150/0.7)] sm:w-[300px]">
          {imgOk ? (
            <img
              src={`${BASE}${tip.image.slice(1)}`}
              alt=""
              className="h-full w-full object-contain"
              onError={() => setImgOk(false)}
            />
          ) : (
            <img
              src={`${BASE}img/nexmax/${tip.pose ?? "guide"}.webp`}
              alt=""
              className="bob h-40 w-40"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-[22px] leading-[2.2] font-bold">
            <GlossText text={tip.text} />
          </p>
          {more && tip.more && (
            <p className="cream-box pop text-ink rounded-2xl px-4 py-2 text-xl leading-[2.1] font-bold">
              <GlossText text={tip.more} />
            </p>
          )}
          {en ? (
            <p
              className="bg-sky-soft text-sky-deep rounded-2xl px-4 py-2 text-base leading-relaxed font-bold"
              lang="en"
              data-testid={`${testid}-en`}
            >
              {tip.en}
            </p>
          ) : null}
        </div>
      </div>
      {note}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="btn btn-sub min-h-12 text-base"
          onClick={() => setEn((v) => !v)}
          aria-pressed={en}
          data-testid={`${testid}-english`}
        >
          <RubyText text={t(en ? "hud.tipEnglishHide" : "hud.tipEnglish")} />
        </button>
        <div className="flex gap-3">
          {tip.more && !more && (
            <button
              type="button"
              className="btn btn-sub min-h-12 text-base"
              onClick={() => setMore(true)}
            >
              <RubyText text={t("hud.more")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary min-h-[52px] min-w-36 text-lg"
            onClick={onClose}
            data-testid={`${testid}-close`}
          >
            <RubyText text={t("hud.ok")} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function TipCard() {
  const id = usePlay((s) => s.tip);
  const tip = id ? TIPS[id] : undefined;
  if (!tip) return null;
  return (
    <div className="scrim fade-in pointer-events-auto absolute inset-0 grid place-items-center p-4">
      <TipView key={tip.id} tip={tip} onClose={() => playActions.closeTip()} />
    </div>
  );
}
