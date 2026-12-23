import { useEffect, useMemo, useState, type ReactNode } from "react";
import { t } from "@/lib/t";
import type { FuriganaEntry } from "@/lib/text/furigana";
import { RubyParts, RubyText } from "@/ui/RubyText";
import { useRubySegments } from "@/ui/use-ruby-segments";
import { SpriteFace, WATERFALL_MAP } from "./quest-art";
import { QuestButton, QuestWindow } from "./quest-window";

/**
 * クエストの 画面の 部品（30の 場面の QuestPlay と、授業用の 10の 場面の TakiPlay が 同じ 物を 使う）。
 * 会話の 窓・小さい 窓・滝の 図・仲間の 立ち位置。
 */

/** 場面の 中の 仲間の 立ち位置（左・上 の %）。2列を ずらして 4人まで。 */
export const TROOP_AT: readonly (readonly [number, number])[] = [
  [0, 0],
  [50, 18],
  [4, 42],
  [54, 60],
];

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * 会話の 1行（文字送り）。押すと その 行を 全部 出し、もう 一度 押すと 次の 行へ。
 * ふりがなの ついた 語は ひとかたまりで 出す（読みが 途中で 切れない）。<ruby> は RubyParts が 組み立てる。
 */
export function TalkBox({
  text,
  extra,
  face,
  name,
  system = false,
  onNext,
}: {
  text: string;
  /** 教材だけの 読み方（content/furigana.json より 先に 使う）。 */
  extra?: readonly FuriganaEntry[];
  face: { src: string; focus?: string } | null;
  name: ReactNode;
  /** 地の 文（色を かえる）。 */
  system?: boolean;
  onNext: () => void;
}) {
  const segments = useRubySegments(text, extra);
  const tokens = useMemo(
    () =>
      segments.flatMap((seg) =>
        seg.reading ? [seg] : [...seg.text].map((char) => ({ text: char })),
      ),
    [segments],
  );
  // 動きを 減らす 設定の 人には、はじめから 全部 出す
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? Number.MAX_SAFE_INTEGER : 0));
  const done = shown >= tokens.length;

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = setInterval(() => {
      setShown((n) => {
        if (n + 1 >= tokens.length) clearInterval(timer);
        return n + 1;
      });
    }, 38);
    return () => clearInterval(timer);
  }, [tokens.length]);

  return (
    <button
      type="button"
      data-quest="next"
      data-text={text}
      className="qx-talk"
      onClick={() => (done ? onNext() : setShown(tokens.length))}
    >
      {face ? <SpriteFace src={face.src} focus={face.focus} className="qx-portrait" /> : <span />}
      <span>
        {name ? <span className="qx-who">{name}</span> : null}
        <span className={`qx-say qx-t ${system ? "qx-system" : ""}`}>
          <RubyParts parts={tokens.slice(0, shown)} />
        </span>
      </span>
      <span className="qx-more" style={{ visibility: done ? "visible" : "hidden" }}>
        <RubyText text={t("library.quest.talkNext")} /> <i>▼</i>
      </span>
    </button>
  );
}

export function QuestModal({
  title,
  onClose,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div data-quest="modal" className="qx-modal">
      <QuestWindow>
        <h3>
          <span>{title}</span>
          <button
            type="button"
            aria-label={t("library.quest.closeAria")}
            onClick={onClose}
            className="qx-x"
          >
            ×
          </button>
        </h3>
        <div className="qx-body">{children}</div>
        <QuestButton onClick={onClose} className="w-full">
          <RubyText text={t("library.quest.close")} />
        </QuestButton>
      </QuestWindow>
    </div>
  );
}

/**
 * 滝の 図（工程の 図）— 10段の 滝。いまの 段に ネクマックスが 立ち、終わった 段には ✓ が 付く。
 * marks は 段の 横に 出す 物（授業用の 10の 場面で、もどる 段の バグを 出す）。
 */
export function FallsChart({
  steps,
  now,
  me,
  ruby,
  marks,
  note = true,
}: {
  steps: readonly { num: number; name: string }[];
  now: number;
  me?: string;
  ruby: (text: string) => ReactNode;
  marks?: (num: number) => ReactNode;
  /** 下の 説明を 出すか。 */
  note?: boolean;
}) {
  return (
    <div className="qx-falls">
      <img className="qx-px" src={WATERFALL_MAP} alt="" />
      <ol>
        {steps.map((step) => {
          const past = step.num < now;
          const current = step.num === now;
          return (
            <li key={step.num} className={past ? "qx-done" : current ? "qx-now" : ""}>
              <span className="qx-n">{past ? "✓" : step.num}</span>
              <span className="qx-l qx-t">
                {ruby(step.name)}
                {current && me ? <img className="qx-me qx-px" src={me} alt="" /> : null}
                {marks?.(step.num)}
              </span>
            </li>
          );
        })}
      </ol>
      {note && (
        <p className="qx-note qx-t">
          <RubyText text={t("library.quest.processNote")} />
        </p>
      )}
    </div>
  );
}
