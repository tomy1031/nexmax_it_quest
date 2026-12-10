import { useEffect, useState, type ReactNode } from "react";
import tipsJson from "@content/tips.json";
import type { Tip } from "@/content/schema";
import { stopSpeak } from "@/lib/speak";
import { t } from "@/lib/t";
import { playActions, usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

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
  const speakBody = more && tip.more ? `${tip.text} ${tip.more}` : tip.text;
  useEffect(() => () => stopSpeak(), []);
  return (
    <div
      className="pop text-ink relative mt-8 flex w-full max-w-2xl flex-col gap-4 overflow-visible rounded-[32px] border-[5px] border-transparent px-7 pt-12 pb-6 shadow-[0_16px_38px_rgba(74,52,38,0.18)]"
      style={{
        background:
          "linear-gradient(180deg,#fffef9 0%,#fff9ee 100%) padding-box, linear-gradient(135deg,#ffc4de 0%,#ffe5a8 28%,#b2f0d4 58%,#a9dbff 80%,#d9bfff 100%) border-box",
      }}
      data-testid={testid}
    >
      {/* 上部中央：nanobanana 3 の 電球＋桜つき オレンジリボン（文字をアーチ中央に配置） */}
      <div className="pointer-events-none absolute -top-11 left-1/2 flex -translate-x-1/2 items-center justify-center">
        <img
          src={`${BASE}img/ui/ribbon-amber.webp`}
          alt=""
          className="h-20 w-auto max-w-[310px] drop-shadow-[0_6px_12px_rgba(180,104,24,0.24)]"
        />
        <span className="text-ink absolute top-[18px] flex items-center gap-1 text-[17px] leading-tight font-black tracking-wide whitespace-nowrap">
          <RubyText text={label} />
        </span>
      </div>
      <h3 className="text-center text-2xl font-extrabold">
        <RubyText text={tip.title} />
      </h3>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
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
          <p className="text-xl leading-[2.2] font-bold">
            <GlossText text={tip.text} />
          </p>
          {more && tip.more && (
            <p className="text-cocoa text-lg leading-[2.1] font-bold">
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
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <SpeakButton text={speakBody} who="nexmax" testid={`${testid}-speak`} />
          <button
            type="button"
            className="btn btn-sub rounded-full px-5 py-2 text-sm"
            onClick={() => setEn((v) => !v)}
            aria-pressed={en}
            data-testid={`${testid}-english`}
          >
            <RubyText text={t(en ? "hud.tipEnglishHide" : "hud.tipEnglish")} />
          </button>
        </div>
        <div className="flex gap-2.5">
          {tip.more && !more && (
            <button
              type="button"
              className="btn btn-sub rounded-full px-5 py-2 text-sm"
              onClick={() => setMore(true)}
            >
              <RubyText text={t("hud.more")} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary rounded-full px-6 py-2 text-sm"
            onClick={() => {
              stopSpeak();
              onClose();
            }}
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
