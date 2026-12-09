import { useState } from "react";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay, type MemoItem } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { IconMemo } from "@/ui/icons";

/**
 * メモ（自動で書く）。tomy さん 2026-11-23「メモは自分でするのではなく、参考としていつでもみれるように自動生成させて」
 * 「メモは右上にして。（数個表示。もっと見るで大きくなる）」「タイトルクリックで詳細が出る」。
 * 台本の memo-add で足す（入社式・家の駅・行き方・定期券・ホーム）。学生は書かない。
 */

/** 1つのメモ（タイトルを押すと、くわしい文が出る）。 */
function MemoRow({ m, open, onToggle }: { m: MemoItem; open: boolean; onToggle: () => void }) {
  return (
    <li className="pop cream-box overflow-hidden rounded-2xl">
      <button
        type="button"
        className="text-ink flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-left text-[17px] leading-[1.7] font-extrabold transition-colors hover:bg-[#f3e2c2]"
        onClick={onToggle}
        aria-expanded={open}
        data-testid={`memo-${m.id}`}
      >
        <span
          className={`text-amber-btn text-xs transition-transform duration-150 ${open ? "rotate-90" : ""}`}
          aria-hidden
        >
          ▶
        </span>
        <RubyText text={m.title} />
      </button>
      {open && (
        <p className="text-cocoa px-3.5 pb-2.5 text-base leading-[1.9] font-bold">
          <GlossText text={m.text} />
        </p>
      )}
    </li>
  );
}

/** 右上の小さなメモ（新しい順に いくつか）。「もっと 見る」で 全部を大きく出す。 */
export function MemoBox() {
  const memos = usePlay((s) => s.memos);
  const big = useSettings((s) => s.memoBig ?? false);
  const setSettings = useSettings((s) => s.setSettings);
  const [open, setOpen] = useState<string | null>(null);
  // リスニングの 間は かくす（3D の 画面と 話す 人を 見せる。docs/design/02_リスニング.md）
  const listening = usePlay((s) => s.panel?.id === "listening");
  if (memos.length === 0 || listening) return null;
  const shown = big ? memos : memos.slice(-3);
  return (
    <div
      className={`glass text-ink pointer-events-auto absolute top-[76px] right-3 rounded-[24px] px-4 py-3 ${big ? "soft-scroll max-h-[70vh] w-[min(80vw,460px)] overflow-y-auto" : "w-[min(60vw,300px)]"}`}
      data-testid="memo-box"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-base font-extrabold">
          <span
            className="bg-amber-btn grid h-5 w-5 place-items-center rounded-full text-white"
            aria-hidden
          >
            <IconMemo className="h-3 w-3" />
          </span>
          <RubyText text={t("memo.title")} />
          <span className="bg-paper-3 text-cocoa border-line rounded-full border px-2 py-px text-sm font-extrabold tabular-nums">
            {memos.length}
          </span>
        </span>
        {(memos.length > 3 || big) && (
          <button
            type="button"
            className="pill pill-cocoa min-h-7 text-xs transition hover:brightness-110"
            onClick={() => setSettings({ memoBig: !big })}
            data-testid="memo-more"
          >
            <RubyText text={t(big ? "memo.less" : "memo.more")} />
          </button>
        )}
      </div>
      <ul className="flex flex-col gap-1.5">
        {shown.map((m) => (
          <MemoRow
            key={m.id}
            m={m}
            open={big || open === m.id}
            onToggle={() => setOpen(open === m.id ? null : m.id)}
          />
        ))}
      </ul>
    </div>
  );
}

/** メニューの「メモ」（全部を ひらいて出す）。 */
export function MemoList() {
  const memos = usePlay((s) => s.memos);
  if (memos.length === 0)
    return (
      <p className="text-cocoa font-bold">
        <RubyText text={t("memo.empty")} />
      </p>
    );
  return (
    <ul className="flex flex-col gap-2">
      {memos.map((m) => (
        <MemoRow key={m.id} m={m} open onToggle={() => undefined} />
      ))}
    </ul>
  );
}
