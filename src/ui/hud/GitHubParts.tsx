import type { ReactNode } from "react";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";
import { ROW_COLOR, SIGN_COLOR, type DiffLine, type DiffSign } from "@/ui/hud/github-style";

/**
 * アプリの 中の GitHub の 形の 画面で 使い回す 部品（プルリクエストを 見る 画面・自分の プルリクエストの 画面）。
 * 本物には つながない。画面の 字（Code・Issues・Pull requests・Files changed）は 本物と 同じ 英語。
 */

/** 上の 帯（リポジトリの 名前）と、タブ（Code・Issues・Pull requests）。 */
export function GhTopBar({ repo, prCount }: { repo: string; prCount: number }) {
  return (
    <>
      <header className="flex flex-wrap items-center gap-3 bg-[#24292f] px-4 py-2.5 text-white sm:pr-36">
        <span aria-hidden className="text-2xl">
          🐙
        </span>
        <p className="text-lg font-extrabold" data-testid="pr-repo">
          {repo}
        </p>
        <span className="rounded-full border border-white/50 px-2 text-xs font-bold text-white">
          Private
        </span>
        <span className="ml-auto text-sm font-bold text-white">
          <RubyText text={t("ticket.title")} />
        </span>
      </header>
      <nav className="flex gap-1 border-b border-[#d0d7de] bg-[#f6f8fa] px-4 text-base font-bold">
        <span className="px-3 py-2 text-[#57606a]">Code</span>
        <span className="px-3 py-2 text-[#57606a]">Issues</span>
        <span className="border-b-[3px] border-[#fd8c73] px-3 py-2 font-extrabold">
          Pull requests <span className="rounded-full bg-[#d0d7de] px-2 text-sm">{prCount}</span>
        </span>
      </nav>
    </>
  );
}

/** ブランチ（base ← branch）。 */
export function GhBranches({ base, branch }: { base: string; branch: string }) {
  return (
    <>
      <code className="rounded-md bg-[#ddf4ff] px-2 py-0.5 font-mono text-[#0550ae]">{base}</code>
      <span aria-hidden>←</span>
      <code className="rounded-md bg-[#ddf4ff] px-2 py-0.5 font-mono text-[#0550ae]">{branch}</code>
    </>
  );
}

/** コメント 1つ（顔・名前・文）。icon を 渡すと 顔の 代わりに 出す（架空の 人など）。 */
export function GhComment({
  who,
  name,
  text,
  icon,
  tag,
  tone,
}: {
  who: string;
  name: string;
  text: string;
  icon?: string;
  /** 名前の 横の 小さい 札（英語。例: Author・Outdated）。 */
  tag?: ReactNode;
  /** bad = よく ない 例（灰色の わく）。 */
  tone?: "bad";
}) {
  return (
    <div className="flex items-start gap-3" data-testid="pr-comment-item">
      {icon ? (
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#d0d7de] bg-[#eaeef2] text-2xl"
        >
          {icon}
        </span>
      ) : (
        <Avatar who={who} />
      )}
      <div
        className={`min-w-0 flex-1 overflow-hidden rounded-xl border ${tone === "bad" ? "border-dashed border-[#8c959f]" : "border-[#d0d7de]"}`}
      >
        <p className="flex flex-wrap items-center gap-2 border-b border-[#d0d7de] bg-[#f6f8fa] px-3 py-1 text-base font-extrabold">
          <RubyText text={name} />
          {tag}
        </p>
        <p className="px-3 py-2 text-xl leading-[2.1] font-bold break-words">
          <RubyText text={text} />
        </p>
      </div>
    </div>
  );
}

/** diff の 1行（行の 番号・＋−・コード）。押せる。 */
export function GhDiffRow({
  line,
  mark = "",
  disabled,
  onClick,
  testId,
}: {
  line: DiffLine;
  mark?: string;
  disabled?: boolean;
  onClick?: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      className={`flex w-full min-w-max items-stretch text-left font-mono text-lg leading-9 font-bold transition enabled:hover:brightness-95 sm:text-xl ${ROW_COLOR[line.sign]} ${mark}`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      data-sign={line.sign}
    >
      <span
        className={`w-12 shrink-0 px-2 text-right text-[#57606a] select-none ${SIGN_COLOR[line.sign]}`}
      >
        {line.no}
      </span>
      <span
        className={`w-8 shrink-0 text-center select-none ${line.sign === "+" ? "text-[#1a7f37]" : line.sign === "-" ? "text-[#b3261e]" : ""}`}
      >
        {line.sign === "-" ? "−" : line.sign}
      </span>
      <span className="pr-4 whitespace-pre">{line.code || " "}</span>
    </button>
  );
}

/** Files changed の 見出し（ファイルの 名前と、足した・消した 行の 数）。 */
export function GhFilesHead({ file, diff }: { file: string; diff: readonly DiffLine[] }) {
  const count = (sign: DiffSign) => diff.filter((l) => l.sign === sign).length;
  return (
    <p className="flex flex-wrap items-center gap-3 border-b border-[#d0d7de] bg-[#f6f8fa] px-3 py-1.5 text-base font-extrabold">
      <span>Files changed</span>
      <span className="rounded-full bg-[#d0d7de] px-2 text-sm">1</span>
      <code className="font-mono">{file}</code>
      <span className="ml-auto font-mono">
        <span className="text-[#1a7f37]">+{count("+")}</span>{" "}
        <span className="text-[#b3261e]">−{count("-")}</span>
      </span>
    </p>
  );
}
