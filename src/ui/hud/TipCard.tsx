import { useEffect, useState, type ReactNode } from "react";
import tipsJson from "@content/tips.json";
import type { Tip } from "@/content/schema";
import { stopSpeak } from "@/lib/speak";
import { t } from "@/lib/t";
import { playActions, usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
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
  ask = false,
}: {
  tip: Tip;
  onClose: () => void;
  /** 左上の 札の 字（「日本の なぜ？」の カードも この 形を 使う）。 */
  label?: string;
  testid?: string;
  /** ボタンの 上に 出す ひとこと（見つけた 数 など）。 */
  note?: ReactNode;
  /** 先に 題（問い）だけを 出し、「答えを 見る」を 押すと 答えが 出る（日本の なぜ？）。 */
  ask?: boolean;
}) {
  const [open, setOpen] = useState(!ask);
  const [en, setEn] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const speakBody = tip.more ? `${tip.text} ${tip.more}` : tip.text;
  useEffect(() => () => stopSpeak(), []);
  return (
    <div
      className="pop glass-rainbow relative mt-6 flex w-full max-w-2xl flex-col gap-4 rounded-[var(--r-card)] px-5 pt-9 pb-5 sm:px-8"
      data-testid={testid}
    >
      <span className="name-tag absolute -top-5 left-7 bg-[#a8620c]">
        <RubyText text={label} />
      </span>
      <h3 className="text-center text-2xl font-extrabold">
        <RubyText text={tip.title} />
      </h3>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative grid h-48 w-full shrink-0 place-items-center overflow-hidden rounded-[var(--r-box)] bg-[#d9eff0] sm:w-64">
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
        {open ? (
          <div className="flex flex-col gap-3" data-testid={`${testid}-body`}>
            <p className="text-xl leading-[2.2] font-bold">
              <GlossText text={tip.text} />
            </p>
            {tip.more && (
              <p className="text-ink text-lg leading-[2.1] font-bold">
                <GlossText text={tip.more} />
              </p>
            )}
            {en ? (
              <p className="text-cocoa text-sm font-bold" lang="en" data-testid={`${testid}-en`}>
                {tip.en}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="flex-1 text-center text-xl leading-[2.2] font-bold">
            <RubyText text={t("why.think")} />
          </p>
        )}
      </div>
      {note}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {open && (
            <>
              <SpeakButton text={speakBody} who="nexmax" testid={`${testid}-speak`} />
              <button
                type="button"
                className="btn btn-sub min-h-11 px-4 pt-2.5 pb-1.5 text-sm"
                onClick={() => setEn((v) => !v)}
                aria-pressed={en}
                data-testid={`${testid}-english`}
              >
                <BtnIcon name="eyes" />
                <RubyText text={t(en ? "hud.tipEnglishHide" : "hud.tipEnglish")} />
              </button>
            </>
          )}
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            className={`btn ${open ? "btn-primary px-6" : "btn-sub px-4"} min-h-11 pt-2.5 pb-1.5 text-base`}
            onClick={() => {
              stopSpeak();
              onClose();
            }}
            data-testid={`${testid}-close`}
          >
            <BtnIcon name={open ? "good" : "close"} />
            <RubyText text={t(open ? "hud.ok" : "hud.close")} />
          </button>
          {!open && (
            <button
              type="button"
              className="btn btn-primary min-h-11 px-6 pt-2.5 pb-1.5 text-base"
              onClick={() => setOpen(true)}
              data-testid={`${testid}-answer`}
            >
              <BtnIcon name="eyes" />
              <RubyText text={t("why.answer")} />
            </button>
          )}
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
    <div className="veil pointer-events-auto absolute inset-0 grid place-items-center px-4 pt-[var(--hud-bar)] pb-4">
      <TipView key={tip.id} tip={tip} onClose={() => playActions.closeTip()} />
    </div>
  );
}
