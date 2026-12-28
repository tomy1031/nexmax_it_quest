import { useState } from "react";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { useView } from "@/lib/viewport";
import { usePlay, type MemoItem } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { IconClose, IconPlay } from "@/ui/icons";
import { RubyText } from "@/ui/RubyText";

/**
 * メモ（自動で書く）。tomy さん 2026-11-23「メモは自分でするのではなく、参考としていつでもみれるように自動生成させて」
 * 「メモは右上にして。（数個表示。もっと見るで大きくなる）」「タイトルクリックで詳細が出る」。
 * 台本の memo-add で足す（入社式・家の駅・行き方・定期券・ホーム）。学生は書かない。
 */

/** 1つのメモ（タイトルを押すと、くわしい文が出る）。 */
function MemoRow({ m, open, onToggle }: { m: MemoItem; open: boolean; onToggle: () => void }) {
  return (
    <li className="pop cream-box overflow-hidden rounded-xl">
      <button
        type="button"
        className="text-ink flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-base font-extrabold hover:bg-[#fbe7bd]"
        onClick={onToggle}
        aria-expanded={open}
        data-testid={`memo-${m.id}`}
      >
        <IconPlay
          className={`h-3.5 w-3.5 shrink-0 text-[#3f8f86] transition-transform ${open ? "rotate-90" : ""}`}
        />
        <RubyText text={m.title} />
      </button>
      {open && (
        <p className="text-ink px-3 pb-2 text-base leading-relaxed font-bold">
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
  // ページを 見せる 間も 同じ（スクリーンと 顔に かからない。docs/design/26_ページを見せる.md §4）
  const hide = usePlay(
    (s) =>
      s.panel?.id === "listening" || s.panel?.id === "miseru" || !!s.focus?.startsWith("miseru"),
  );
  const { phone } = useView();
  // スマホでは 小さい 札に たたむ（押すと 3D の 上に 開く）
  const [unfolded, setUnfolded] = useState(false);
  if (memos.length === 0 || hide) return null;
  if (phone && !unfolded)
    return (
      <button
        type="button"
        className="notebook pop text-ink pointer-events-auto flex min-h-[2.75rem] items-center gap-1.5 px-2.5 pt-1.5 text-[0.95rem] font-extrabold whitespace-nowrap"
        onClick={() => setUnfolded(true)}
        aria-expanded={false}
        // 新しい メモが 入ると、もう 1回 はずむ
        key={memos.length}
        data-testid="memo-box"
      >
        <RubyText text={t("memo.title")} />
        <span className="text-cocoa text-sm">{memos.length}</span>
        <IconPlay className="h-3 w-3 shrink-0 rotate-90 text-[#3f8f86]" />
      </button>
    );
  const shown = big ? memos : memos.slice(-3);
  return (
    <div
      className={`notebook phone:absolute phone:top-0 phone:right-0 phone:z-10 phone:max-h-[calc(var(--panel-h)-0.5rem)] phone:w-[min(78vw,20rem)] phone:max-w-none phone:overflow-y-auto pointer-events-auto max-w-full overflow-hidden ${big ? "max-h-[70vh] w-[min(80vw,440px)] overflow-y-auto" : "w-[min(60vw,270px)]"}`}
      data-testid="memo-box"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 pt-2 pb-1">
        <span className="flex items-center gap-1.5 text-base font-extrabold whitespace-nowrap">
          <RubyText text={t("memo.title")} />
          <span className="text-cocoa ml-1 text-sm">{memos.length}</span>
        </span>
        {phone && (
          <button
            type="button"
            className="close-round order-last"
            onClick={() => setUnfolded(false)}
            aria-label={t("hud.close")}
            data-testid="memo-fold"
          >
            <IconClose className="h-5 w-5" />
          </button>
        )}
        {(memos.length > 3 || big) && (
          <button
            type="button"
            className="tag cursor-pointer"
            onClick={() => setSettings({ memoBig: !big })}
            data-testid="memo-more"
          >
            <RubyText text={t(big ? "memo.less" : "memo.more")} />
          </button>
        )}
      </div>
      <ul className="flex flex-col gap-1.5 px-3 pb-3">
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
