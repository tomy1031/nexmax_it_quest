import type { ReactNode } from "react";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/** 画面の 上（単語 セット・スキット・聞く 練習・ライブラリなど）。左に「もどる」、まん中に 少し かたむいた 題の 札。 */
export function ScreenHead({
  onBack,
  back = "wset.back",
  testid,
  icon,
  title,
  right,
}: {
  onBack: () => void;
  back?: UiKey;
  testid: string;
  icon: string;
  title: string;
  /** 右はしに 置く 札。 */
  right?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1 md:grid md:grid-cols-[1fr_auto_1fr] print:hidden">
      <button
        type="button"
        className="btn btn-sub shrink-0 justify-self-start px-4 pt-2.5 pb-1.5 text-base leading-snug"
        onClick={() => {
          playSfx("click");
          onBack();
        }}
        data-testid={testid}
      >
        <BtnIcon name="back" /> <RubyText text={t(back)} />
      </button>
      <h1 className="flex max-w-full rotate-[-1.5deg] items-center gap-2.5 rounded-full border-4 border-white bg-[var(--c-teal)] px-6 pt-3 pb-1.5 text-xl leading-snug font-black text-white shadow-[var(--lift-s)] max-md:order-last max-md:mx-auto sm:text-2xl">
        <EmojiPic ch={icon} className="-mt-1.5 text-[1.7rem]" />
        <RubyText text={title} />
      </h1>
      <span className="justify-self-end">{right}</span>
    </header>
  );
}

/** ネクマックスの ひとこと（丸い ふきだし）。 */
export function GuideSay({
  text,
  pose = "book",
  className = "",
}: {
  text: string;
  pose?: "book" | "listen" | "guide" | "cheer";
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1 print:hidden ${className}`}>
      <img
        src={`${BASE}img/nexmax/${pose}.webp`}
        alt=""
        className="bob h-20 w-20 shrink-0 object-contain drop-shadow-[0_6px_8px_rgba(84,66,130,0.2)]"
      />
      <p className="text-ink relative rounded-[1.6rem] border-4 border-white bg-[var(--paper)] px-5 pt-3 pb-2 text-base leading-relaxed font-extrabold shadow-[var(--lift-s)] before:absolute before:top-1/2 before:-left-[0.85rem] before:h-4 before:w-4 before:-translate-y-1/2 before:rotate-45 before:rounded-[0.25rem] before:bg-white before:content-[''] sm:text-lg">
        <RubyText text={text} />
      </p>
    </div>
  );
}
