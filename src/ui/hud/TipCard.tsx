import { useState, type ReactNode } from "react";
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
      className="glass-rainbow pop text-ink flex w-full max-w-2xl flex-col gap-4 rounded-[30px] p-6"
      data-testid={testid}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex items-center gap-1 rounded-full bg-[linear-gradient(180deg,#e09422,#b86f0e)] px-3.5 py-1 text-sm font-extrabold text-white shadow-xs">
          <IconBulb className="h-4 w-4" />
          <RubyText text={label} />
        </span>
        <h3 className="text-2xl font-extrabold">
          <RubyText text={tip.title} />
        </h3>
      </div>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="relative grid h-48 w-full shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-[#d4e8f7] bg-[linear-gradient(180deg,#e4f5ff,#fffbf0)] sm:w-64">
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
        <div className="flex flex-col gap-3">
          <p className="text-xl leading-[2.3] font-bold">
            <GlossText text={tip.text} />
          </p>
          {more && tip.more && (
            <p className="text-cocoa text-lg leading-[2.2] font-bold">
              <GlossText text={tip.more} />
            </p>
          )}
          {en ? (
            <p className="text-cocoa/80 text-sm font-bold" lang="en" data-testid={`${testid}-en`}>
              {tip.en}
            </p>
          ) : null}
        </div>
      </div>
      {note}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="btn btn-sub min-h-11"
          onClick={() => setEn((v) => !v)}
          aria-pressed={en}
          data-testid={`${testid}-english`}
        >
          <RubyText text={t(en ? "hud.tipEnglishHide" : "hud.tipEnglish")} />
        </button>
        <div className="flex gap-2">
          {tip.more && !more && (
            <button type="button" className="btn btn-sub" onClick={() => setMore(true)}>
              <RubyText text={t("hud.more")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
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
    <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[#3b2c23]/45 p-4">
      <TipView key={tip.id} tip={tip} onClose={() => playActions.closeTip()} />
    </div>
  );
}
