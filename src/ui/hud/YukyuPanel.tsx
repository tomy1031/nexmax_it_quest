import { useState } from "react";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import {
  checkDeadline,
  deadline,
  grantDate,
  grantMonth,
  HIRE_MONTH,
  leaveDaysText,
  leaveStart,
  md,
  MONTHS,
  pickMonth,
  wOf,
  YUKYU,
  yoteiDate,
  yoteiFreeDays,
  yoteiPick,
  yukyuYear,
} from "@/lib/yukyu";
import type { FieldResult } from "@/lib/paper-form";
import { RubyText } from "@/ui/RubyText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { DoneButton, Feedback, GREEN, NAVY, RED, Stamp } from "@/ui/hud/kintai-ui";
import { MateAsk } from "@/ui/hud/panel-parts";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * 有給休暇（ステージ yukyu。docs/design/12_1日目の流れ.md §6 の 11）の 勤怠の 画面の 中身。KintaiPanel の 見出しの 下に 出す。
 * - morau: 有給休暇が もらえる 月を 選ぶ（入社の 4月から 数える。読む・考える 確認なので 選ぶ 形で よい）。3段の ヒント。
 * - yotei: 11月の 第2週の チームの 予定を 見て、休む 日を 2日 選ぶ。3段の ヒント。
 * - shimekiri: カレンダーを 見て、申請の 締め切りの 日を 自分で 書く（選択式に しない）。3段の ヒント。
 * - shonin: 承認の 知らせ。のこりの 有給が 10日 → 8日（🌴 が 2つ 🧳 に なる）。
 * 字は 少なく、図と 色で 見せる（§7。緑＝正解・赤＝不正解・オレンジ＝家族・青＝チーム）。
 */

/** ヤシの木の 色（有給）。 */
const PALM = "#2f6f5e";
const FAMILY = "#d9772b";

export function YukyuBody({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "yotei") return <Yotei onDone={onDone} />;
  if (mode === "shimekiri") return <Shimekiri onDone={onDone} />;
  if (mode === "shonin") return <Shonin onDone={onDone} />;
  return <Morau onDone={onDone} />;
}

/** のこりの 有給（大きい 数）。 */
function Balance({ days }: { days: number }) {
  return (
    <div
      className="paper-card flex items-center gap-3 px-4 py-3"
      data-testid="yukyu-balance"
      data-days={days}
    >
      <span aria-hidden className="text-4xl">
        <EmojiPic ch="🌴" />
      </span>
      <span className="font-extrabold" style={{ color: NAVY }}>
        <RubyText text={t("yukyu.left")} />
      </span>
      <span className="ml-auto text-4xl font-black tabular-nums" style={{ color: PALM }}>
        <RubyText text={t("yukyu.days", { n: days })} />
      </span>
    </div>
  );
}

// ── もらえる 月 ──

function Morau({ onDone }: { onDone: () => void }) {
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const done = fb?.ok === true;
  const g = grantMonth();
  const year = yukyuYear();
  const pick = (m: number) => {
    const r = pickMonth(m);
    setPicked(m);
    setFb({
      ok: r === "ok",
      text: r === "ok" ? YUKYU.morau.ok : r === "early" ? YUKYU.morau.early : YUKYU.morau.late,
    });
    playSfx(r === "ok" ? "ok" : "ng");
  };
  return (
    <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 pt-4 pb-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col gap-3">
        <Balance days={0} />
        <p className="flex items-center gap-2 rounded-[1.4rem] bg-[#fbeed0] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold">
          <span aria-hidden>
            <EmojiPic ch="🏢" />
          </span>
          <RubyText text={t("yukyu.hire")} />
          <span className="ml-auto tabular-nums">
            <RubyText text={md(new Date(year, HIRE_MONTH - 1, 1))} />
          </span>
        </p>
        {/* 決まりの 札（2段目で 光る） */}
        <div
          className="sticky-note flex flex-col items-center gap-1 px-4 pt-6 pb-3 text-center"
          data-hint-target="yukyu-rule"
          data-testid="yukyu-rule"
        >
          <span className="text-3xl" aria-hidden>
            <EmojiPic ch="🗓️" /> ➜ <EmojiPic ch="🌴" />
          </span>
          <span className="text-xl font-black" style={{ color: PALM }}>
            <RubyText text={YUKYU.morau.rule} />
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <MateAsk pose={done ? "cheer" : "guide"}>
          <p className="text-xl leading-snug font-extrabold" data-testid="yukyu-ask">
            <RubyText text={YUKYU.morau.ask} />
          </p>
        </MateAsk>
        {!done && <HintLadder ladder={YUKYU.morau.ladder} />}
        {/* 月の 帯（4月から 12月）。正解の あとは 入社から 芽が 育って ヤシの木に なる */}
        <ol className="grid grid-cols-5 gap-2.5 sm:grid-cols-5" data-testid="yukyu-months">
          {MONTHS.map((m) => {
            const grown = done && m >= HIRE_MONTH && m <= g;
            const wrong = picked === m && fb && !fb.ok;
            return (
              <li key={m}>
                <button
                  type="button"
                  className={`pick-card min-h-24 w-full flex-col items-center justify-center gap-0.5 px-0! text-xl font-black ${
                    grown ? "bg-[#cdeedb]!" : wrong ? "bg-[#ffdcd5]!" : ""
                  }`}
                  disabled={done}
                  onClick={() => pick(m)}
                  data-testid={`yukyu-month-${m}`}
                >
                  <span aria-hidden className="text-2xl leading-none">
                    <EmojiText
                      text={m === HIRE_MONTH ? "🏢" : grown ? (m === g ? "🌴" : "🌱") : " "}
                    />
                  </span>
                  <RubyText text={t("yukyu.month", { m })} />
                  {m === HIRE_MONTH && (
                    <span className="text-xs font-extrabold text-[#6b5a4a]">
                      <RubyText text={t("yukyu.hire")} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        {fb && <Feedback ok={fb.ok} text={fb.text} />}
        {done && (
          <div className="flex items-center gap-4 rounded-[1.4rem] bg-[#cdeedb] px-4 py-3">
            <Stamp text={t("yukyu.stampGet")} />
            <p className="text-lg font-extrabold" style={{ color: GREEN }}>
              <RubyText text={`${t("yukyu.grantDay")} ${md(grantDate(year))}`} />
            </p>
          </div>
        )}
        {done && <DoneButton onDone={onDone} />}
      </div>
    </div>
  );
}

// ── 休む 日を 選ぶ ──

/** 11月の 第2週の 表（家族・チーム・ヘンディさん・あなた）。picked の 日は 🌴。 */
function WeekTable({
  picked,
  onPick,
  disabled,
}: {
  picked: readonly number[];
  onPick?: (day: number) => void;
  disabled?: boolean;
}) {
  const year = yukyuYear();
  const days = [1, 2, 3, 4, 5];
  return (
    <div className="paper-card shrink-0 overflow-x-auto p-3 max-sm:p-1.5" data-testid="yukyu-week">
      <p
        className="mb-2 flex items-center gap-2 rounded-full px-4 pt-2.5 pb-2 text-base leading-tight font-black text-white"
        style={{ background: FAMILY }}
      >
        <span aria-hidden>
          <EmojiPic ch="👪" />
        </span>
        <RubyText text={t("yukyu.week")} />
      </p>
      <table className="w-full min-w-[30rem] table-fixed border-separate border-spacing-1 text-center font-bold max-sm:min-w-0 max-sm:border-spacing-0.5">
        <thead>
          <tr>
            <th className="w-[8.5rem] max-sm:w-[3.9rem]" />
            {days.map((d) => {
              const date = yoteiDate(year, d);
              return (
                <th
                  key={d}
                  className="rounded-2xl pt-1.5 pb-1 text-base text-white max-sm:rounded-xl max-sm:text-xs"
                  style={{ background: NAVY }}
                >
                  <span className="block tabular-nums">
                    <RubyText text={md(date)} />
                  </span>
                  <span className="block">
                    <RubyText text={t("nittei.wParen", { w: wOf(date) })} />
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {YUKYU.yotei.rows.map((r) => (
            <tr key={r.id} data-testid={`yukyu-row-${r.id}`}>
              <td
                className="text-left text-base font-extrabold max-sm:text-xs"
                style={{ color: r.color }}
              >
                <span aria-hidden className="mr-1">
                  <EmojiText text={r.icon} />
                </span>
                <RubyText text={r.name} />
              </td>
              {days.map((d) => {
                const b = r.busy.find((x) => x.day === d);
                return (
                  <td
                    key={d}
                    className="h-12 rounded-2xl px-1 pt-1.5 text-sm leading-tight font-extrabold max-sm:rounded-xl max-sm:px-0 max-sm:text-[11px] max-sm:tracking-tighter"
                    style={
                      b
                        ? { background: r.color, color: "#ffffff" }
                        : { background: "#fbf3e0", color: "#a8977a" }
                    }
                    data-hint-target={b?.why ? "yukyu-busy" : undefined}
                  >
                    {b ? <RubyText text={b.what} /> : "—"}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td
              className="text-left text-base font-extrabold max-sm:text-xs"
              style={{ color: PALM }}
            >
              <span aria-hidden className="mr-1">
                <EmojiPic ch="🙋" />
              </span>
              <RubyText text={t("yukyu.me")} />
            </td>
            {days.map((d) => {
              const on = picked.includes(d);
              return (
                <td key={d} className="p-0">
                  <button
                    type="button"
                    className={`grid h-14 w-full place-items-center rounded-2xl text-3xl transition-transform ${
                      on
                        ? "pop bg-[#bfe8d0]"
                        : "cursor-pointer bg-[#ffe9a8] text-[#8a5a10] shadow-[0_3px_0_#e3bf5e] hover:scale-[1.04] hover:bg-[#ffdf84]"
                    }`}
                    disabled={disabled || !onPick}
                    onClick={() => onPick?.(d)}
                    data-testid={`yukyu-day-${d}`}
                    data-on={on ? "1" : "0"}
                  >
                    <span aria-hidden>
                      <EmojiText text={on ? "🌴" : "＋"} />
                    </span>
                  </button>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Yotei({ onDone }: { onDone: () => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const need = YUKYU.yotei.need;
  const done = picked.length >= need;
  const pick = (d: number) => {
    if (picked.includes(d)) {
      setFb({ ok: false, text: t("yukyu.already") });
      return;
    }
    const r = yoteiPick(d);
    if (!r.ok) {
      setFb({ ok: false, text: t("yukyu.wrongDay", { what: r.what, why: r.why }) });
      playSfx("ng");
      return;
    }
    const next = [...picked, d].sort((a, b) => a - b);
    setPicked(next);
    setFb({ ok: true, text: YUKYU.yotei.ok });
    playSfx("ok");
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xl font-extrabold" data-testid="yukyu-ask">
          <RubyText text={YUKYU.yotei.ask} />
        </p>
        <p className="flex items-center gap-1.5" data-testid="yukyu-count" data-n={picked.length}>
          {Array.from({ length: need }, (_, k) => (
            <span
              key={k}
              className={`grid h-10 w-10 place-items-center rounded-full text-2xl ${
                k < picked.length ? "bg-[#bfe8d0]" : "bg-[#efe3c8]"
              }`}
              aria-hidden
            >
              {k < picked.length ? <EmojiPic ch="🌴" /> : ""}
            </span>
          ))}
        </p>
        {!done && <HintLadder ladder={YUKYU.yotei.ladder} className="min-w-0 md:ml-auto" />}
      </div>
      <WeekTable picked={picked} onPick={pick} disabled={done} />
      {fb && <Feedback ok={fb.ok} text={fb.text} />}
      {done && (
        <div className="flex items-center gap-4 rounded-[1.4rem] bg-[#cdeedb] px-4 py-3">
          <Stamp text={t("kintai.stampOk")} />
          <p className="text-lg font-extrabold" style={{ color: GREEN }} data-testid="yukyu-done">
            <RubyText text={`${YUKYU.yotei.done} ${leaveDaysText(yukyuYear())}`} />
          </p>
          <span className="ml-auto">
            <DoneButton onDone={onDone} />
          </span>
        </div>
      )}
    </div>
  );
}

// ── 申請の 締め切り ──

/** 1か月の カレンダー（日曜日から）。marks で 日に 印を 付ける。 */
function MonthCal({
  year,
  month,
  mark,
}: {
  year: number;
  month: number;
  mark: (d: Date) => { bg?: string; color?: string; icon?: string; target?: string } | null;
}) {
  const first = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: first }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  const heads = [0, 1, 2, 3, 4, 5, 6].map((w) => wOf(new Date(2023, 0, 1 + w)));
  return (
    <div className="paper-card px-3 pt-3 pb-3" data-testid={`yukyu-cal-${month}`}>
      <p className="mb-1 text-center text-lg font-black" style={{ color: NAVY }}>
        <RubyText text={t("yukyu.month", { m: month })} />
      </p>
      <div className="grid grid-cols-7 gap-0.5 text-center text-sm font-extrabold tabular-nums">
        {heads.map((h, i) => (
          <span
            key={h}
            className="text-xs tracking-tighter whitespace-nowrap"
            style={{ color: i === 0 ? "#cf4256" : i === 6 ? "#2f6fc0" : "#6b5a4a" }}
          >
            <RubyText text={t("nittei.wParen", { w: h })} />
          </span>
        ))}
        {cells.map((n, i) =>
          n === null ? (
            <span key={`x${i}`} />
          ) : (
            (() => {
              const date = new Date(year, month - 1, n);
              const m = mark(date);
              return (
                <span
                  key={n}
                  className="relative grid h-9 place-items-center rounded-full"
                  style={{
                    background: m?.bg,
                    color:
                      m?.color ?? (i % 7 === 0 ? "#cf4256" : i % 7 === 6 ? "#2f6fc0" : "#3a332c"),
                  }}
                  data-hint-target={m?.target}
                  data-testid={`yukyu-d-${month}-${n}`}
                >
                  {m?.icon ? (
                    <span aria-hidden className="absolute -top-1.5 -right-1 text-xs">
                      <EmojiText text={m.icon} />
                    </span>
                  ) : null}
                  {n}
                </span>
              );
            })()
          ),
        )}
      </div>
    </div>
  );
}

function Shimekiri({ onDone }: { onDone: () => void }) {
  const year = yukyuYear();
  const [text, setText] = useState("");
  const [result, setResult] = useState<FieldResult | null>(null);
  const passed = result?.ok === true;
  const g = grantDate(year);
  const start = leaveStart(year);
  const free = yoteiFreeDays().map((d) => yoteiDate(year, d).getTime());
  const family = [1, 2, 3, 4, 5].map((d) => yoteiDate(year, d).getTime());
  const dl = deadline(year);
  const check = () => {
    const r = checkDeadline(text, year);
    setResult(r);
    playSfx(r.ok ? "ok" : "ng");
  };
  const mark = (d: Date) => {
    const x = d.getTime();
    if (free.includes(x))
      return {
        bg: PALM,
        color: "#ffffff",
        icon: "🌴",
        target: x === start.getTime() ? "yukyu-month" : undefined,
      };
    if (family.includes(x)) return { bg: "#fde3cc" };
    if (x === g.getTime()) return { bg: "#dff3ea", icon: "🌱" };
    if (passed && x === dl.getTime()) return { bg: RED, color: "#ffffff", icon: "⏰" };
    if (passed && x > g.getTime() && x < dl.getTime()) return { bg: "#e6f5ee" };
    return null;
  };
  return (
    <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 pt-4 pb-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <MonthCal year={year} month={10} mark={mark} />
          <MonthCal year={year} month={11} mark={mark} />
        </div>
        {/* 印の 見方（字は 少なく） */}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-extrabold text-[#6b5a4a]">
          <span>
            <span aria-hidden>
              <EmojiPic ch="🌱" />{" "}
            </span>
            <RubyText text={t("yukyu.grantDay")} />
          </span>
          <span>
            <span aria-hidden>
              <EmojiPic ch="🌴" />{" "}
            </span>
            <RubyText text={t("yukyu.title")} />
          </span>
          <span>
            <span
              aria-hidden
              className="mr-1 inline-block h-3 w-3 rounded-sm"
              style={{ background: "#fde3cc" }}
            />
            <RubyText text={t("yukyu.week")} />
          </span>
          {passed && (
            <span style={{ color: RED }}>
              <span aria-hidden>
                <EmojiPic ch="⏰" />{" "}
              </span>
              <RubyText text={t("yukyu.deadline")} />
            </span>
          )}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div
          className="sticky-note flex items-center gap-2 px-4 pt-6 pb-3 text-lg font-black"
          style={{ color: RED }}
          data-testid="yukyu-rule"
        >
          <span aria-hidden className="text-2xl">
            <EmojiPic ch="⏳" />
          </span>
          <RubyText text={YUKYU.shimekiri.rule} />
        </div>
        <p className="text-xl leading-snug font-black" data-testid="yukyu-ask">
          <RubyText text={YUKYU.shimekiri.ask} />
        </p>
        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-2 font-extrabold">
            <span aria-hidden>
              <EmojiPic ch="⏰" />
            </span>
            <RubyText text={t("yukyu.deadline")} />
            <span className="text-sm font-bold text-[#6b5a4a]">
              <RubyText text={t("yukyu.dateHint")} />
            </span>
            <span
              className={`ml-auto text-2xl font-black ${result ? "" : "text-transparent"}`}
              style={result ? { color: result.ok ? GREEN : RED } : undefined}
              data-testid="yukyu-mark"
            >
              {result ? (result.ok ? "○" : "✕") : t("yform.blank")}
            </span>
          </span>
          <input
            className="input min-h-14 w-full text-center text-3xl font-extrabold tabular-nums"
            value={text}
            disabled={passed}
            onChange={(e) => {
              setText(e.target.value);
              if (result) setResult(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) check();
            }}
            data-testid="yukyu-input"
          />
          {result && !result.ok && (
            <span
              className="text-base font-extrabold"
              style={{ color: RED }}
              data-testid="yukyu-fix"
            >
              <RubyText text={t(result.fix)} />
            </span>
          )}
        </label>
        {!passed && <HintLadder ladder={YUKYU.shimekiri.ladder} />}
        {passed ? (
          <>
            <div
              className="flex items-center gap-4 rounded-[1.4rem] bg-[#cdeedb] px-4 py-3"
              data-testid="yukyu-window"
            >
              <Stamp text={t("kintai.stampOk")} />
              <p className="text-lg font-extrabold" style={{ color: GREEN }}>
                <RubyText text={t("yukyu.window")} />
                <span className="mt-1 block text-xl tabular-nums">
                  <RubyText text={`${md(g)} 〜 ${md(dl)}`} />
                </span>
              </p>
            </div>
            <Feedback ok text={YUKYU.shimekiri.ok} />
            <DoneButton onDone={onDone} />
          </>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-14 self-end px-8 text-xl"
            onClick={check}
            disabled={!text.trim()}
            data-testid="yukyu-check"
          >
            <RubyText text={t("kintai.check")} />
          </button>
        )}
      </div>
    </div>
  );
}

// ── 承認の 知らせ ──

function Shonin({ onDone }: { onDone: () => void }) {
  const total = YUKYU.grant.days;
  const used = YUKYU.yotei.need;
  return (
    <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-5 pt-4 pb-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="paper-card flex flex-col gap-2 p-5" data-testid="yukyu-shonin">
        <p className="flex items-center gap-2 text-lg font-black" style={{ color: PALM }}>
          <span aria-hidden className="text-2xl">
            <EmojiPic ch="🔔" />
          </span>
          <RubyText text={YUKYU.shonin.title} />
        </p>
        <p className="text-2xl font-extrabold">
          <RubyText text={YUKYU.shonin.body} />
        </p>
        <p className="text-lg font-bold tabular-nums">
          <span aria-hidden>
            <EmojiPic ch="🌴" />{" "}
          </span>
          <RubyText text={leaveDaysText(yukyuYear())} />
        </p>
        <div className="flex items-center gap-3">
          <p className="text-base font-bold text-[#6b5a4a]">
            <RubyText text={YUKYU.shonin.by} />
          </p>
          <span className="ml-auto">
            <Stamp text={t("yukyu.stampShonin")} />
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Balance days={total - used} />
        {/* 10本の ヤシの木のうち 2つが かばんに なる（使った 日） */}
        <ol className="grid grid-cols-5 gap-2" data-testid="yukyu-palms">
          {Array.from({ length: total }, (_, k) => (
            <li
              key={k}
              className={`grid h-14 place-items-center rounded-2xl text-3xl ${
                k < used ? "pop bg-[#fde3cc]" : "bg-[#dff3ea]"
              }`}
              aria-hidden
            >
              <EmojiPic ch={k < used ? "🧳" : "🌴"} />
            </li>
          ))}
        </ol>
        <p className="text-sm font-extrabold text-[#6b5a4a]">
          <span aria-hidden>
            <EmojiPic ch="🧳" />{" "}
          </span>
          <RubyText text={t("yukyu.used")} />
          <span aria-hidden className="ml-3">
            <EmojiPic ch="🌴" />{" "}
          </span>
          <RubyText text={t("yukyu.left")} />
        </p>
        <DoneButton onDone={onDone} />
      </div>
    </div>
  );
}
