import type { HTMLAttributes, ReactNode } from "react";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";
import {
  GH_BOX,
  GH_BOX_HEAD,
  GH_COUNT,
  GH_HEADER,
  GH_TAB,
  GH_TAB_ON,
  GH_TABS,
  ROW_COLOR,
  SIGN_COLOR,
  VERDICT_NG,
  VERDICT_OK,
  type DiffLine,
  type DiffSign,
} from "@/ui/hud/github-style";

/**
 * アプリの 中の GitHub の 形の 画面で 使い回す 部品（チケットの 画面・プルリクエストを 見る 画面・自分の プルリクエストの 画面）。
 * 本物には つながない。画面の 字（Code・Issues・Pull requests・Files changed）は 本物と 同じ 英語。
 */

/**
 * 上の 帯（リポジトリの 名前）と、タブ（Code・Issues・Pull requests）。
 * issueCount を 渡すと Issues の タブ、渡さないと Pull requests の タブが 選ばれた 形に なる。
 */
export function GhTopBar({
  repo,
  prCount,
  issueCount,
  repoTestId = "pr-repo",
}: {
  repo: string;
  prCount?: number;
  issueCount?: number;
  repoTestId?: string;
}) {
  const issues = issueCount !== undefined;
  return (
    <>
      <header className={GH_HEADER}>
        <span aria-hidden className="text-2xl leading-none">
          🐙
        </span>
        <p className="text-lg font-extrabold" data-testid={repoTestId}>
          {repo}
        </p>
        <span className="rounded-full border-2 border-white/60 px-2 text-sm font-bold text-white">
          Private
        </span>
        <span className="ml-auto text-base leading-[1.9] font-bold text-white">
          <RubyText text={t("ticket.title")} />
        </span>
      </header>
      <nav className={GH_TABS}>
        <span className={GH_TAB}>Code</span>
        <span className={issues ? GH_TAB_ON : GH_TAB}>
          Issues {issues && <span className={GH_COUNT}>{issueCount}</span>}
        </span>
        <span className={issues ? GH_TAB : GH_TAB_ON}>
          Pull requests {!issues && <span className={GH_COUNT}>{prCount ?? 0}</span>}
        </span>
      </nav>
    </>
  );
}

/** ブランチ（base ← branch）。 */
export function GhBranches({ base, branch }: { base: string; branch: string }) {
  const chip = "rounded-lg bg-teal-soft px-2 py-0.5 font-mono text-base text-teal-deep";
  return (
    <>
      <code className={chip}>{base}</code>
      <span aria-hidden>←</span>
      <code className={chip}>{branch}</code>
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
  /** bad = よく ない 例（点線の わく）。 */
  tone?: "bad";
}) {
  return (
    <div className="flex items-start gap-3" data-testid="pr-comment-item">
      {icon ? (
        <span
          aria-hidden
          className="border-line bg-paper-3 grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 text-2xl"
        >
          {icon}
        </span>
      ) : (
        <Avatar who={who} />
      )}
      <div
        className={`min-w-0 flex-1 ${GH_BOX} ${tone === "bad" ? "border-line-2 border-dashed" : ""}`}
      >
        <p className={`flex flex-wrap items-center gap-2 ${GH_BOX_HEAD}`}>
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

/** 名前の 横の 小さい 札（Author・Reviewer・Outdated）。 */
export function GhTag({ children }: { children: string }) {
  return (
    <span className="border-line-2 bg-paper text-cocoa rounded-full border-2 px-2 text-sm font-bold">
      {children}
    </span>
  );
}

/**
 * 判定の 箱（色＋記号＋字。色だけで 知らせない）。ok = みどりの ○、そうで なければ 赤の ✕。
 * data-testid・role などは そのまま 外の 箱に 付く。
 */
export function VerdictBox({
  ok,
  className = "",
  children,
  ...rest
}: { ok: boolean; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div role="status" className={`${ok ? VERDICT_OK : VERDICT_NG} ${className}`} {...rest}>
      <span aria-hidden className={`${ok ? "mark-ok" : "mark-ng"} stamp mt-1 text-base`}>
        {ok ? "○" : "✕"}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** 判定の 札（濃い 地に 白い 字。色＋記号＋字）。下の 帯など、せまい 所に 出す。 */
export function VerdictPill({
  ok,
  className = "",
  children,
  ...rest
}: { ok: boolean; children: ReactNode } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`pill ${ok ? "pill-leaf" : "pill-coral"} py-0.5 pr-4 pl-1.5 align-middle text-lg leading-[1.9] ${className}`}
      {...rest}
    >
      <span
        aria-hidden
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/25 text-base leading-none"
      >
        {ok ? "○" : "✕"}
      </span>
      <span>{children}</span>
    </span>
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
      className={`text-ink flex w-full min-w-max items-stretch text-left font-mono text-lg leading-9 font-bold transition enabled:hover:brightness-95 sm:text-xl ${ROW_COLOR[line.sign]} ${mark}`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      data-sign={line.sign}
    >
      <span
        className={`text-cocoa w-12 shrink-0 px-2 text-right select-none ${SIGN_COLOR[line.sign]}`}
      >
        {line.no}
      </span>
      <span
        className={`w-8 shrink-0 text-center select-none ${line.sign === "+" ? "text-leaf-deep" : line.sign === "-" ? "text-coral-deep" : ""}`}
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
    <p className={`flex flex-wrap items-center gap-3 py-1.5 ${GH_BOX_HEAD}`}>
      <span>Files changed</span>
      <span className={GH_COUNT}>1</span>
      <code className="font-mono">{file}</code>
      <span className="ml-auto font-mono">
        <span className="text-leaf-deep">+{count("+")}</span>{" "}
        <span className="text-coral-deep">−{count("-")}</span>
      </span>
    </p>
  );
}
