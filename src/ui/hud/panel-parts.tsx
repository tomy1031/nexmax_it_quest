import type { CSSProperties, ReactNode } from "react";
import { BASE_URL } from "@/lib/env";
import { EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * 仕事と 生活の 画面の 共通の 部品（docs/design/29_見た目と操作の手本.md §3「本物の 物に 見せる」）。
 * 入れものは app.css の laptop（会社の ノートパソコン）・clip-board（書類を はさむ 板）・phone-body（スマホ）。
 */

/** 見出しの 左の 絵（丸い 四角の 地）。 */
export function HeadIcon({ icon }: { icon: string }) {
  return (
    <span aria-hidden className="head-icon">
      <EmojiText text={icon} />
    </span>
  );
}

/** 画面の 見出し。laptop の 中では 青緑の 帯、paper（クリップボード）では 紙に 印刷した 題。children は 右の 小さい 字。 */
export function PanelHead({
  icon,
  title,
  paper = false,
  band,
  children,
}: {
  icon: string;
  title: string;
  paper?: boolean;
  /** 紙の 絵の 地の 色（生活の 紙は、紙ごとに 色が ちがう）。 */
  band?: string;
  children?: ReactNode;
}) {
  return (
    <header
      className={
        paper
          ? "paper-head"
          : "work-head flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-white"
      }
      style={band ? ({ "--band": band } as CSSProperties) : undefined}
    >
      <HeadIcon icon={icon} />
      <span className="tall:flex-1 tall:basis-40 min-w-0 pt-1.5 text-2xl leading-snug font-black">
        <RubyText text={title} />
      </span>
      {children}
    </header>
  );
}

/** ネクマックスが 聞く 形の 問い（読む・えらぶ 画面。1画面に 問いは 1つ）。 */
export function MateAsk({ children, pose = "guide" }: { children: ReactNode; pose?: string }) {
  return (
    <div className="flex items-end gap-3">
      <img
        src={`${BASE_URL}img/nexmax/${pose}.webp`}
        alt=""
        className="h-24 w-24 shrink-0 object-contain max-sm:h-16 max-sm:w-16"
      />
      <div className="mate-ask min-w-0 flex-1 px-4 pt-3.5 pb-2">{children}</div>
    </div>
  );
}
