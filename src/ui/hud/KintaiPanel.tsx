import { useState } from "react";
import { playSfx } from "@/lib/audio";
import {
  KINTAI,
  KINTAI_FIELDS,
  pressRecorder,
  showTime,
  todayLabel,
  todayWorked,
  yamadaRows,
  type RecorderButton,
} from "@/lib/kintai";
import { allPassed, checkFields, type FieldResult } from "@/lib/paper-form";
import { t, type UiKey } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { HintLadder } from "@/ui/hud/HintLadder";
import {
  DoneButton,
  Feedback,
  GREEN,
  IN_COLOR,
  NAVY,
  OUT_COLOR,
  RED,
  Stamp,
} from "@/ui/hud/kintai-ui";
import { isYukyuMode, yukyuHelp } from "@/lib/yukyu";
import { YukyuBody } from "@/ui/hud/YukyuPanel";
import { EmojiPic, EmojiText, OptHand } from "@/ui/EmojiPic";
import { MateAsk, PanelHead } from "@/ui/hud/panel-parts";

/**
 * 勤怠の 画面（台本の panel "kintai"。docs/design/12_1日目の流れ.md §5-4）。作り物の 勤怠の システム（content/kintai.json）。
 * - yomu: 見本の 表（山田さん。架空の 人）を 読む 確認（選択式で よい）。赤い「打刻もれ」の 意味を 考える。3段の ヒント。
 * - nyuryoku: 1日の 線の 図を 見て、今日の 出勤と 休けいを 自分で 入れる（選択式に しない）。✕の 欄には 直す こと 1つ。3段の ヒント。
 * - dakoku: 退勤の 機械。出勤と 退勤の ボタンから 選んで 押し、社員証を かざす → 退勤の 時刻と 今日 働いた 時間。
 * - 有給（2日目以降の yukyu）の morau・yotei・shimekiri・shonin は YukyuPanel.tsx（同じ 勤怠の 画面の 中に 出す）。
 * 字は 少なく、図と 色で 見せる（§7: 緑＝出勤・オレンジ＝退勤・赤＝打刻もれ）。
 */
export function KintaiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const yukyu = isYukyuMode(mode);
  const help: UiKey = yukyu
    ? yukyuHelp(mode)
    : mode === "dakoku"
      ? "kintai.dakoku.help"
      : mode === "nyuryoku"
        ? "kintai.nyuryoku.help"
        : "kintai.yomu.help";
  return (
    <div
      className="pop text-ink laptop flex max-h-[min(96vh,var(--panel-h))] w-full max-w-5xl flex-col overflow-hidden"
      data-testid="kintai"
      data-mode={mode}
    >
      <PanelHead
        icon={yukyu ? "🌴" : mode === "dakoku" ? "🪪" : "🕐"}
        title={t(
          yukyu ? "yukyu.title" : mode === "dakoku" ? "kintai.dakoku.title" : "kintai.title",
        )}
      >
        <span className="ml-auto text-sm font-bold text-white sm:mr-32">{KINTAI.system}</span>
      </PanelHead>
      <p className="lead-band px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
        <RubyText text={t(help)} />
      </p>
      {yukyu ? (
        <YukyuBody mode={mode} onDone={onDone} />
      ) : mode === "dakoku" ? (
        <Dakoku onDone={onDone} />
      ) : mode === "nyuryoku" ? (
        <Nyuryoku onDone={onDone} />
      ) : (
        <Yomu onDone={onDone} />
      )}
    </div>
  );
}

// ── 見本の 表を 読む ──

function YamadaTable() {
  const rows = yamadaRows();
  const head = ["kintai.day", "kintai.in", "kintai.out", "kintai.worked"] as const;
  return (
    <div className="paper-card p-3" data-testid="kintai-table">
      <p className="mb-2 flex items-center gap-2 text-xl font-black" style={{ color: NAVY }}>
        <span aria-hidden>
          <EmojiPic ch="👤" />
        </span>
        <RubyText text={t("kintai.yamada")} />
      </p>
      <table className="w-full table-fixed border-separate border-spacing-0 text-center text-xl font-bold">
        <thead>
          <tr className="text-base text-[#6b5a4a]">
            {head.map((k) => (
              <th key={k} className="py-1">
                <RubyText text={t(k)} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.day}
              className="odd:bg-[#fbf3e0] [&>td]:first:rounded-l-xl [&>td]:last:rounded-r-xl"
              data-testid={`kintai-row-${r.day}`}
            >
              <td className="pt-2.5 pb-1">
                <RubyText text={r.day} />
              </td>
              <td className="tabular-nums" style={{ color: IN_COLOR }}>
                {showTime(r.in)}
              </td>
              {r.missing ? (
                <td className="py-1" data-hint-target="kintai-red">
                  <span
                    className="inline-block rounded-full px-3 pt-2 pb-0.5 text-sm leading-snug font-black text-white"
                    style={{ background: RED }}
                    data-testid="kintai-missing"
                  >
                    <RubyText text={t("kintai.missing")} />
                  </span>
                </td>
              ) : (
                <td className="tabular-nums" style={{ color: OUT_COLOR }}>
                  {showTime(r.out)}
                </td>
              )}
              <td className="tabular-nums" data-hint-target={r.missing ? "kintai-red" : undefined}>
                {r.missing ? <span style={{ color: RED }}>？</span> : r.worked}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm font-bold text-[#6b5a4a]">
        <RubyText
          text={t("kintai.teijiLine", {
            s: showTime(KINTAI.teiji.start),
            e: KINTAI.teiji.end,
            r: KINTAI.teiji.rest,
          })}
        />
      </p>
    </div>
  );
}

function Yomu({ onDone }: { onDone: () => void }) {
  const qs = KINTAI.yomu.questions;
  const [i, setI] = useState(0);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const q = qs[i];
  const last = i >= qs.length - 1;
  const answered = fb?.ok === true;
  const allDone = answered && last;
  return (
    <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 pt-4 pb-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {/* ヒントは 表の 下に 出す（右に 出すと、3つ 開いた とき 答えの ボタンが 画面の 外に 出る） */}
      <div className="flex min-w-0 flex-col gap-3">
        <YamadaTable />
        {q && !allDone && <HintLadder ladder={KINTAI.yomu.ladder} />}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {q && (
          <>
            <p className="flex items-center gap-2" data-testid="kintai-count">
              {qs.map((x, k) => (
                <span
                  key={x.id}
                  className={`h-3 w-3 rounded-full ${k < i || (k === i && answered) ? "bg-[#1f7a4d]" : "bg-[#e6d9bd]"}`}
                />
              ))}
            </p>
            <MateAsk>
              <p
                className="text-xl leading-snug font-extrabold"
                data-testid="kintai-q"
                data-q={q.id}
              >
                <RubyText text={q.ask} />
              </p>
            </MateAsk>
            <div className="flex flex-col gap-3">
              {q.options.map((o, k) => (
                <button
                  key={o.text}
                  type="button"
                  className="opt text-xl"
                  disabled={answered}
                  onClick={() => {
                    const ok = Boolean(o.correct);
                    setFb({ ok, text: ok ? q.ok : q.ng });
                    playSfx(ok ? "ok" : "ng");
                  }}
                  data-testid={`kintai-opt-${k}`}
                  data-correct={o.correct ? "1" : undefined}
                >
                  <OptHand />
                  <RubyText text={o.text} />
                </button>
              ))}
            </div>
            <GlossChips texts={q.options.map((o) => o.text)} ask={q.ask} />
            {fb && <Feedback ok={fb.ok} text={fb.text} />}
            {answered &&
              (last ? (
                <DoneButton onDone={onDone} />
              ) : (
                <button
                  type="button"
                  className="btn btn-primary min-h-14 self-end px-8 text-xl"
                  onClick={() => {
                    setI(i + 1);
                    setFb(null);
                  }}
                  data-testid="kintai-next"
                >
                  <RubyText text={t("kintai.nextQ")} />
                </button>
              ))}
          </>
        )}
      </div>
    </div>
  );
}

// ── 今日の 1日の 線 ──

/** 1日の 線の 図（8時〜19時）。出来事の 絵と 時刻。out が あれば 退勤まで 色を ぬる。 */
function DayLine({ out = false }: { out?: boolean }) {
  // 時刻の 近い 出来事（8:38 と 9:00 など）が 重ならない ように、同じ 間かくで 左から 順に ならべる。
  const items = KINTAI.today.events.map((e) => ({
    key: e.at,
    icon: e.icon,
    label: e.label,
    time: e.kind === "rest" && e.to ? `${showTime(e.at)}–${showTime(e.to)}` : showTime(e.at),
    color: e.kind === "gate" ? IN_COLOR : e.kind === "rest" ? "#d99a1e" : "#5b6b8c",
    bg: e.kind === "rest" ? "#fff3d6" : e.kind === "gate" ? "#e3f5ec" : "#f3f5f9",
    kind: e.kind ?? "x",
  }));
  return (
    <div
      className="paper-card px-4 pt-3 pb-3"
      data-testid="kintai-line"
      data-hint-target="kintai-line"
    >
      <p className="mb-2 flex items-center gap-2 text-lg font-black" style={{ color: NAVY }}>
        <span aria-hidden>
          <EmojiPic ch="🕐" />
        </span>
        <RubyText text={`${t("kintai.line")} ${todayLabel()}`} />
      </p>
      <div className="relative">
        {/* 出勤から 退勤までの 働いた 間（退勤の あと だけ 緑の 帯） */}
        {out && (
          <div
            className="absolute top-[24px] right-[5%] left-[5%] h-2.5 rounded-full bg-[#9fd8bd]"
            data-testid="kintai-line-worked"
          />
        )}
        <ol className="relative flex items-start gap-1">
          {items.map((it) => (
            <li key={it.key} className="flex min-w-0 flex-1 flex-col items-center text-center">
              <span
                aria-hidden
                className="grid h-14 w-14 place-items-center rounded-full border-4 text-3xl leading-none shadow-[var(--lift-s)]"
                style={{ borderColor: it.color, background: it.bg }}
              >
                <EmojiText text={it.icon} />
              </span>
              <span
                className="mt-1.5 text-base font-black whitespace-nowrap tabular-nums max-md:w-min max-md:text-sm max-md:leading-tight max-md:whitespace-normal"
                style={{ color: it.color }}
                data-testid={`kintai-ev-${it.kind}`}
              >
                {it.time}
              </span>
              <span className="text-sm font-extrabold text-[#6b5a4a]">
                <RubyText text={it.label} />
              </span>
            </li>
          ))}
          {out && (
            <li className="flex min-w-0 flex-1 flex-col items-center text-center">
              <span
                aria-hidden
                className="grid h-14 w-14 place-items-center rounded-full border-4 text-3xl leading-none shadow-[var(--lift-s)]"
                style={{ borderColor: OUT_COLOR, background: "#fdebdc" }}
              >
                <EmojiPic ch="🌙" />
              </span>
              <span
                className="mt-1.5 text-base font-black whitespace-nowrap tabular-nums max-md:w-min max-md:text-sm max-md:leading-tight max-md:whitespace-normal"
                style={{ color: OUT_COLOR }}
              >
                {showTime(KINTAI.today.out)}
              </span>
              <span className="text-sm font-extrabold text-[#6b5a4a]">
                <RubyText text={t("kintai.out")} />
              </span>
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}

// ── 今日の 出勤と 休けいを 入れる ──

function Nyuryoku({ onDone }: { onDone: () => void }) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Record<string, FieldResult> | null>(null);
  const passed = result ? allPassed(result) : false;
  const check = () => {
    const r = checkFields({ fields: KINTAI_FIELDS }, texts);
    setResult(r);
    playSfx(allPassed(r) ? "ok" : "ng");
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-4">
      <DayLine />
      <section className="cream-box rounded-[1.6rem] p-1" data-testid="kintai-today">
        <p className="flex items-center gap-2 px-4 pt-3 text-xl font-black" style={{ color: NAVY }}>
          <span aria-hidden>
            <EmojiPic ch="👤" />
          </span>
          <RubyText text={t("kintai.todayRow")} />
        </p>
        <div className="grid gap-4 px-4 pt-1 pb-4 sm:grid-cols-3">
          {KINTAI_FIELDS.map((f) => {
            const r = result?.[f.id];
            return (
              <label key={f.id} className="flex flex-col gap-1">
                <span className="flex items-center gap-2 font-extrabold">
                  <span
                    className="h-4 w-4 rounded-full"
                    style={{ background: f.id === "in" ? IN_COLOR : "#d99a1e" }}
                    aria-hidden
                  />
                  <RubyText text={t(f.label)} />
                  <span className="text-sm font-bold text-[#6b5a4a]">
                    <RubyText text={t(f.hint)} />
                  </span>
                  <span
                    className={`ml-auto text-2xl font-black ${r ? "" : "text-transparent"}`}
                    style={r ? { color: r.ok ? GREEN : RED } : undefined}
                    data-testid={`kintai-mark-${f.id}`}
                  >
                    {r ? (r.ok ? "○" : "✕") : t("yform.blank")}
                  </span>
                </span>
                <input
                  className="input min-h-14 w-full text-center text-3xl font-extrabold tabular-nums"
                  value={texts[f.id] ?? ""}
                  disabled={passed}
                  onChange={(e) => {
                    const v = e.target.value;
                    setTexts((p) => ({ ...p, [f.id]: v }));
                    if (result) setResult(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) check();
                  }}
                  data-testid={`kintai-${f.id}`}
                />
                {r && !r.ok && (
                  <span
                    className="text-base font-extrabold"
                    style={{ color: RED }}
                    data-testid={`kintai-fix-${f.id}`}
                  >
                    <RubyText text={t(r.fix)} />
                  </span>
                )}
              </label>
            );
          })}
          {/* 退勤は 帰る ときに 機械で 押す（ここでは 入れない） */}
          <div className="flex flex-col gap-1 opacity-70">
            <span className="flex items-center gap-2 font-extrabold">
              <span
                className="h-4 w-4 rounded-full"
                style={{ background: OUT_COLOR }}
                aria-hidden
              />
              <RubyText text={t("kintai.out")} />
            </span>
            <div className="grid min-h-14 place-items-center rounded-[1.1rem] bg-[#fde3cc] px-3 text-lg font-extrabold text-[#8a4b16]">
              <RubyText text={t("kintai.outLater")} />
            </div>
          </div>
        </div>
      </section>
      {!passed && <HintLadder ladder={KINTAI.nyuryoku.ladder} />}
      {/* ヒントを 開いても「確かめる」が 画面の 下に のこる */}
      <footer className="sticky -bottom-4 -mx-5 -mb-4 flex flex-wrap items-center gap-3 bg-[#fffdf7] px-5 pt-2 pb-4">
        {result && (
          <p className={`text-lg ${passed ? "say-ok" : "say-ng"}`} data-testid="kintai-verdict">
            <RubyText text={t(passed ? "kintai.inputOk" : "yform.ng")} />
          </p>
        )}
        {passed && <Stamp text={t("kintai.stampOk")} />}
        {passed ? (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
            onClick={onDone}
            data-testid="kintai-done"
          >
            <RubyText text={t("kintai.next")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
            onClick={check}
            disabled={KINTAI_FIELDS.every((f) => !(texts[f.id] ?? "").trim())}
            data-testid="kintai-check"
          >
            <RubyText text={t("kintai.check")} />
          </button>
        )}
      </footer>
    </div>
  );
}

// ── 退勤の 機械 ──

function Dakoku({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"button" | "card" | "done">("button");
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const press = (b: RecorderButton) => {
    const r = pressRecorder(b);
    playSfx(r.ok ? "click" : "ng");
    if (r.ok) {
      setFb(null);
      setStep("card");
    } else setFb({ ok: false, text: `${t("hud.wrong")}。${t(r.fix)}` });
  };
  const btn = (b: RecorderButton, color: string, label: UiKey) => (
    <button
      type="button"
      className="flex min-h-28 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-[1.8rem] text-2xl font-black text-white shadow-[0_6px_0_rgb(0_0_0/0.22)] transition-transform hover:scale-[1.03] active:translate-y-1 active:shadow-none disabled:scale-100 disabled:cursor-default disabled:opacity-35"
      style={{ background: color }}
      disabled={step !== "button"}
      onClick={() => press(b)}
      data-testid={`kintai-btn-${b}`}
    >
      <span aria-hidden className="text-3xl">
        <EmojiText text={b === "in" ? "☀️" : "🌙"} />
      </span>
      <RubyText text={t(label)} />
    </button>
  );
  return (
    <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 pt-4 pb-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {/* 機械の 画面（3D の 機械と 同じ 形） */}
      <div
        className="flex flex-col gap-4 rounded-[2rem] bg-[linear-gradient(#dfe9ea,#b9cdd0)] p-4 shadow-[inset_0_0_0_4px_#ffffff,var(--lift)]"
        data-testid="kintai-recorder"
      >
        <div className="rounded-[1.4rem] bg-[#173f49] px-4 pt-3 pb-2 text-center text-[#d8fff0] shadow-[inset_0_4px_0_rgb(0_0_0/0.25)]">
          <p className="text-lg font-extrabold">
            <RubyText text={todayLabel()} />
          </p>
          <p className="text-6xl leading-tight font-black tabular-nums">
            {showTime(KINTAI.today.out)}
          </p>
        </div>
        <div className="flex gap-3">
          {btn("in", IN_COLOR, "kintai.in")}
          {btn("out", OUT_COLOR, "kintai.out")}
        </div>
        <button
          type="button"
          className={`grid min-h-28 place-items-center rounded-[1.6rem] text-xl font-black text-white shadow-[inset_0_0_0_4px_rgb(255_255_255/0.65)] ${
            step === "card"
              ? "animate-pulse bg-[#1d7a86] ring-4 ring-[#ffcf4a]"
              : step === "done"
                ? "bg-[#1f7a4d]"
                : "bg-[#1d7a86] opacity-45"
          }`}
          disabled={step !== "card"}
          onClick={() => {
            playSfx("ok");
            setStep("done");
          }}
          data-testid="kintai-card"
        >
          {step === "done" ? (
            <span className="pop">{`✓ ${showTime(KINTAI.today.out)}`}</span>
          ) : (
            <span className="flex items-center gap-2">
              <span aria-hidden className="text-3xl">
                <EmojiPic ch="🪪" />
              </span>
              <RubyText text={t("kintai.card")} />
            </span>
          )}
        </button>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <MateAsk pose={step === "done" ? "cheer" : "guide"}>
          <p className="text-2xl leading-snug font-extrabold" data-testid="kintai-dakoku-ask">
            <RubyText
              text={t(
                step === "button"
                  ? "kintai.dakoku.ask"
                  : step === "card"
                    ? "kintai.dakoku.cardAsk"
                    : "kintai.dakoku.done",
              )}
            />
          </p>
        </MateAsk>
        {fb && <Feedback ok={fb.ok} text={fb.text} />}
        {step === "done" && (
          <>
            <DayLine out />
            <div
              className="flex items-center gap-4 rounded-[1.4rem] bg-[#cdeedb] px-4 py-3"
              data-testid="kintai-worked"
            >
              <Stamp text={t("kintai.stampOut")} />
              <p className="text-lg font-extrabold" style={{ color: GREEN }}>
                <RubyText text={t("kintai.workedToday")} />
                <span className="ml-2 text-3xl font-black tabular-nums">{todayWorked()}</span>
              </p>
            </div>
            <DoneButton onDone={onDone} />
          </>
        )}
      </div>
    </div>
  );
}
