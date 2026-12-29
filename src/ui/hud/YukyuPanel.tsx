import { useState } from "react";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import {
  leaveDaysText,
  md,
  useYukyuScene,
  wOf,
  YUKYU,
  yoteiDate,
  yoteiPick,
  yukyuHelp,
  yukyuYear,
} from "@/lib/yukyu";
import { RubyText } from "@/ui/RubyText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { DoneButton, Feedback, GREEN, NAVY, Stamp } from "@/ui/hud/kintai-ui";
import { PanelHead } from "@/ui/hud/panel-parts";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * 有給休暇（ステージ yukyu。docs/design/12_1日目の流れ.md §6 の 11）の 勤怠の 画面（台本の panel "kintai" の 有給の mode）。
 * - yotei: 11月の 第2週の チームの 予定を 見て、休む 日を 2日 選ぶ（休める 日は 3日。どれを 選んでも よい）。3段の ヒント。
 * - shonin: 承認の 知らせ。のこりの 有給が 10日 → 8日（🌴 が 2つ 🧳 に なる）。
 * 字は 少なく、図と 色で 見せる（§7。緑＝正解・赤＝不正解・オレンジ＝家族・青＝チーム）。
 */

/** ヤシの木の 色（有給）。 */
const PALM = "#2f6f5e";
const FAMILY = "#d9772b";

export function YukyuPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  return (
    <div
      className="pop text-ink laptop flex max-h-[min(96vh,var(--panel-h))] w-full max-w-5xl flex-col overflow-hidden"
      data-testid="kintai"
      data-mode={mode}
    >
      <PanelHead icon="🌴" title={t("yukyu.title")}>
        <span className="ml-auto text-sm font-bold text-white sm:mr-32">{t("yukyu.system")}</span>
      </PanelHead>
      <p className="lead-band px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
        <RubyText text={t(yukyuHelp(mode))} />
      </p>
      {mode === "shonin" ? <Shonin onDone={onDone} /> : <Yotei onDone={onDone} />}
    </div>
  );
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

// ── 休む 日を 選ぶ ──

/** 11月の 第2週の 表（家族・チーム・あなた）。picked の 日は 🌴。 */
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
    // 選んだ 日は、かべの 画面・パソコンの 画面・承認の 知らせにも 出る
    if (next.length >= need) useYukyuScene.setState({ days: next });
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
          <Stamp text={t("yukyu.stampOk")} />
          <p className="text-lg font-extrabold" style={{ color: GREEN }} data-testid="yukyu-done">
            <RubyText text={`${YUKYU.yotei.done} ${leaveDaysText(yukyuYear(), picked)}`} />
          </p>
          <span className="ml-auto">
            <DoneButton onDone={onDone} />
          </span>
        </div>
      )}
    </div>
  );
}

// ── 承認の 知らせ ──

function Shonin({ onDone }: { onDone: () => void }) {
  const total = YUKYU.grant.days;
  const used = YUKYU.yotei.need;
  const days = useYukyuScene((s) => s.days);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto px-5 pt-4 pb-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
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
          <RubyText text={leaveDaysText(yukyuYear(), days)} />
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
