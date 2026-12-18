import type { ReactNode } from "react";
import {
  BAR_DARK,
  BAR_TRACK,
  KIND_KEY,
  RESULT_STYLE,
  pct,
  type ShownResult,
} from "@/app/admin/labels";
import type { AnswerKind } from "@/lib/answers-rules";
import { t, type UiKey } from "@/lib/t";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { RubyText } from "@/ui/RubyText";

/**
 * 先生の 画面の 小さな 部品（判定の 札・割合の 棒・数の 札・選ぶ 所・読みこみの 表示）。
 * 色の 決まり: 札と ボタンは 濃い 地に 白い 字。○ 緑・△ 黄土・✕ 赤（記号と 字も 出す）。
 * 棒は 1つの 色（青）の 濃い・うすいだけ。数と 字は いつも 文字の 色（こげ茶）。
 */

export function ResultMark({ result, small }: { result: ShownResult; small?: boolean }) {
  const s = RESULT_STYLE[result];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-extrabold whitespace-nowrap text-white ${small ? "px-2 py-0.5 text-xs" : "px-2.5 py-0.5 text-sm"}`}
      style={{ background: s.bg }}
      data-result={result}
    >
      <span aria-hidden>{s.mark}</span>
      <RubyText text={t(s.key)} />
    </span>
  );
}

export function KindTag({ kind }: { kind: AnswerKind }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-lg bg-[#235d6e] px-2 py-0.5 text-xs font-extrabold whitespace-nowrap text-white">
      <RubyText text={t(KIND_KEY[kind])} />
    </span>
  );
}

/** 割合の 棒（0〜1）。数は 棒の 右に 字で 出す。 */
export function RateBar({ rate, wide }: { rate: number | null; wide?: boolean }) {
  const w = rate === null ? 0 : Math.max(0, Math.min(1, rate));
  return (
    <span className={`flex items-center gap-2 ${wide ? "w-full" : "w-40"}`} data-rate={pct(rate)}>
      <span
        className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full"
        style={{ background: BAR_TRACK }}
        aria-hidden
      >
        {w > 0 && (
          <span
            className="absolute inset-y-0 left-0 rounded-full"
            style={{ width: `${w * 100}%`, background: BAR_DARK }}
          />
        )}
      </span>
      <span className="w-11 shrink-0 text-right font-extrabold tabular-nums">{pct(rate)}</span>
    </span>
  );
}

/** 数の 札（大きな 数・単位・名前）。 */
export function StatTile({
  label,
  value,
  unit,
  note,
  testid,
}: {
  label: string;
  value: string;
  unit?: string;
  note?: string;
  testid: string;
}) {
  return (
    <div
      className="cream-box flex min-w-0 flex-col gap-1 rounded-2xl px-4 py-3"
      data-testid={testid}
    >
      <span className="text-cocoa text-sm font-extrabold">
        <RubyText text={label} />
      </span>
      <span className="flex items-baseline gap-1">
        <span className="text-ink text-4xl leading-none font-extrabold tabular-nums">{value}</span>
        {unit && (
          <span className="text-cocoa text-base font-extrabold">
            <RubyText text={unit} />
          </span>
        )}
      </span>
      {note && (
        <span className="text-cocoa text-xs leading-relaxed font-bold">
          <RubyText text={note} />
        </span>
      )}
    </div>
  );
}

export function Picker({
  label,
  value,
  onChange,
  options,
  testid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  testid: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      {/* ふりがなの 無い 名前でも 選ぶ 所の 高さが そろう ように、名前の 高さを 決めて おく */}
      <span className="flex min-h-7 items-end text-sm font-bold">
        <RubyText text={label} />
      </span>
      <select
        className="input max-w-full py-2"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testid}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** カード（タブの 中の まとまり）。 */
export function Card({
  title,
  help,
  children,
  testid,
  right,
}: {
  title: string;
  help?: string;
  children: ReactNode;
  testid?: string;
  right?: ReactNode;
}) {
  return (
    <section
      className="glass-rainbow text-ink flex min-w-0 flex-col gap-3 rounded-[26px] p-5"
      data-testid={testid}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-xl font-extrabold">
            <RubyText text={title} />
          </h2>
          {help && (
            <p className="text-cocoa text-sm font-bold">
              <RubyText text={help} />
            </p>
          )}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

/** 読みこみ中も、ほかのタブや「もどる」は押せるようにする。 */
export function AdminLoading({
  label = "admin.loading",
}: {
  label?: "admin.loading" | "jiko.loading";
}) {
  return (
    <div className="text-cocoa flex w-full min-w-0 flex-col gap-2 font-bold" role="status">
      <RubyText text={t(label)} />
      <LoadingMeter />
    </div>
  );
}

/** 答えの 読みこみの 状態（読みこみ中・読めなかった・まだ 無い）。 */
export function AnswersNotice({ state }: { state: "loading" | "error" | "empty" }) {
  const key: UiKey =
    state === "loading"
      ? "admin.loading"
      : state === "error"
        ? "admin.answersErr"
        : "admin.answersEmpty";
  return (
    <div
      className={`cream-box rounded-2xl px-4 py-3 font-extrabold ${state === "error" ? "text-[#c43a4b]" : "text-cocoa"}`}
      data-testid={`admin-answers-${state}`}
      role={state === "error" ? "alert" : "status"}
    >
      <RubyText text={t(key)} />
      {state === "loading" && (
        <div className="mt-2">
          <LoadingMeter />
        </div>
      )}
    </div>
  );
}

/** 学生が 書いた 文（そのまま 字で 出す。HTML に しない。長い 文は 折り返す）。 */
export function StudentText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`[overflow-wrap:anywhere] break-words whitespace-pre-wrap ${className ?? ""}`}>
      {text}
    </span>
  );
}
