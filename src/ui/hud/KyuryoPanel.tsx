import { useMemo, useState, type CSSProperties } from "react";
import type { Payslip } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  budgetLeft,
  checkKeisan,
  KYURYO,
  rowOf,
  slipOf,
  totals,
  yen,
  YOSAN_MISS_KEY,
  yosanMiss,
  type YosanMiss,
} from "@/lib/kyuryo";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { IconLabel } from "@/ui/IconLabel";
import { GlossChips } from "@/ui/GlossChips";
import { MateAsk, PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { EmojiText, OptHand } from "@/ui/EmojiPic";

/** 見出しの 帯（こい 緑。字は 白）。 */
const BAND = "#2f6f5b";
const RED = "#b03a2e";

/**
 * 給料明細（台本の panel "meisai"。docs/design/08_ランチと飲み会.md §5-8）。明細は content/kyuryo.json の データで 作る。
 * - read: 明細を 見ながら 読む 確認（選択式で よい）。1問ずつ。まちがえたら「不正解。」と 次に 見る 所 1つ。
 * - keisan: 差引支給額を かくして、自分で 計算して 数字を 入れる（選択式に しない）。
 * - machigai: 山田さん（登場人物で ない 人）の 明細と メモを くらべて、まちがって いる 行を 押す。
 * - kakei: 手取りを つまみで 分ける（正解は 1つで ない。手取りを こえたら「足りません」）→ 今月の 予算を 1文で 書く。
 * 区役所・銀行の 申込書（PaperFormPanel）は 書く 欄の 形で、読む 表や 計算は 合わない ので、別の 画面に した。
 */
export function KyuryoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const title: UiKey =
    mode === "kakei"
      ? "kyuryo.kakei.title"
      : mode === "machigai"
        ? "kyuryo.machigai.title"
        : "kyuryo.slipTitle";
  const help: UiKey =
    mode === "kakei"
      ? "kyuryo.kakei.help"
      : mode === "machigai"
        ? "kyuryo.machigai.help"
        : mode === "keisan"
          ? "kyuryo.keisan.help"
          : "kyuryo.read.help";
  return (
    <div
      className="pop text-ink clip-board flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="meisai"
      data-mode={mode}
    >
      <PanelHead icon={mode === "kakei" ? "🧮" : "🧾"} title={t(title)} paper band={BAND}>
        <span className="tag tag-green ml-auto">
          <RubyText text={t("kyuryo.sample")} />
        </span>
      </PanelHead>
      <p className="lead-band mx-4 rounded-2xl px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
        <RubyText text={t(help)} />
      </p>
      {mode === "kakei" ? (
        <Kakei onDone={onDone} />
      ) : mode === "machigai" ? (
        <Machigai onDone={onDone} />
      ) : mode === "keisan" ? (
        <Keisan onDone={onDone} />
      ) : (
        <Read onDone={onDone} />
      )}
    </div>
  );
}

/** 明細の 紙（勤怠・支給・控除・差引支給額）。hide = 差引支給額を「？」に する。onPick = 行を 押す。 */
export function SlipView({
  slip,
  hideTedori = false,
  onPick,
  marks = {},
}: {
  slip: Payslip;
  hideTedori?: boolean;
  onPick?: (rowId: string) => void;
  marks?: Record<string, "ok" | "ng">;
}) {
  const myName = useGame((s) => s.profile.name);
  const tt = totals(slip);
  const name = slip.name ?? (myName || t("kyuryo.you"));
  return (
    <div
      className="print-sheet px-4 pt-4 pb-3"
      style={{ "--band": BAND } as CSSProperties}
      data-testid="slip"
    >
      <div className="mb-1 flex flex-wrap items-end gap-x-4 gap-y-1">
        <p className="text-2xl font-black text-[#2f6f5b]">
          <RubyText text={`${t("kyuryo.slipTitle")} ${slip.month}`} />
        </p>
        <p className="text-sm font-bold text-[#6b5a4a]">
          <RubyText text={slip.payday} />
        </p>
        <p className="ml-auto text-base font-extrabold">
          <RubyText text={`${name} ${t("kyuryo.sama")}`} />
        </p>
      </div>
      <p className="tag tag-teal mt-1 mb-1">
        <RubyText text={t("kyuryo.kintai")} />
      </p>
      <div className="grid grid-cols-3 gap-x-2 text-base max-sm:grid-cols-2">
        {slip.kintai.map((r) => (
          <SlipRow
            onPick={onPick}
            marks={marks}
            key={r.id}
            id={r.id}
            label={r.label}
            right={`${r.value}${r.unit}`}
          />
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-4 text-base max-sm:gap-1.5 max-sm:text-sm">
        <div>
          <p className="tag tag-green mb-1">
            <RubyText text={t("kyuryo.shikyu")} />
          </p>
          {slip.shikyu.map((r) => (
            <SlipRow
              onPick={onPick}
              marks={marks}
              key={r.id}
              id={r.id}
              label={r.label}
              right={yen(r.yen)}
            />
          ))}
          <div className="mt-1 rounded-xl bg-[#dff3e2]" data-hint-target="kyuryo-totals">
            <SlipRow
              onPick={onPick}
              marks={marks}
              id="total-shikyu"
              label={t("kyuryo.totalShikyu")}
              right={yen(tt.shikyu)}
            />
          </div>
        </div>
        <div>
          <p className="tag tag-coral mb-1">
            <RubyText text={t("kyuryo.kojo")} />
          </p>
          {slip.kojo.map((r) => (
            <SlipRow
              onPick={onPick}
              marks={marks}
              key={r.id}
              id={r.id}
              label={r.label}
              right={yen(r.yen)}
            />
          ))}
          <div className="mt-1 rounded-xl bg-[#ffe7da]" data-hint-target="kyuryo-totals">
            <SlipRow
              onPick={onPick}
              marks={marks}
              id="total-kojo"
              label={t("kyuryo.totalKojo")}
              right={yen(tt.kojo)}
            />
          </div>
        </div>
      </div>
      <div
        className="mt-2 flex items-center justify-between rounded-2xl px-4 pt-2 pb-1 text-white"
        style={{ background: BAND }}
        data-testid="slip-row-tedori"
      >
        <span className="text-lg font-extrabold">
          <RubyText text={t("kyuryo.tedori")} />
        </span>
        <span
          className="text-3xl leading-tight font-black whitespace-nowrap tabular-nums max-sm:text-xl"
          data-testid="slip-tedori"
        >
          {hideTedori ? t("kyuryo.hidden") : yen(tt.tedori)}
        </span>
      </div>
    </div>
  );
}

function SlipRow({
  id,
  label,
  right,
  onPick,
  marks,
}: {
  id: string;
  label: string;
  right: string;
  onPick?: (rowId: string) => void;
  marks: Record<string, "ok" | "ng">;
}) {
  const mark = marks[id];
  const cls = `flex w-full items-center justify-between gap-2 rounded-xl px-2.5 pt-2 pb-1 text-left leading-snug max-sm:gap-0.5 max-sm:px-1 ${
    mark === "ok"
      ? "bg-[#cdeedb]"
      : mark === "ng"
        ? "bg-[#ffdcd5]"
        : onPick
          ? "hover:outline-4 hover:-outline-offset-2 hover:outline-[#ffcf4a]"
          : ""
  }`;
  const inner = (
    <>
      <span className="font-bold">
        <RubyText text={label} />
      </span>
      <span className="shrink-0 font-extrabold whitespace-nowrap tabular-nums">{right}</span>
    </>
  );
  return onPick ? (
    <button type="button" className={cls} onClick={() => onPick(id)} data-testid={`slip-row-${id}`}>
      {inner}
    </button>
  ) : (
    <div className={cls} data-testid={`slip-row-${id}`}>
      {inner}
    </div>
  );
}

function Feedback({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className={`text-lg ${ok ? "say-ok" : "say-ng"}`}
      data-testid="meisai-fb"
      data-ok={ok ? "1" : "0"}
    >
      <RubyText text={`${t(ok ? "hud.correct" : "hud.wrong")}。${text}`} />
    </p>
  );
}

function DoneButton({ onDone, label = "kyuryo.next" }: { onDone: () => void; label?: UiKey }) {
  return (
    <button
      type="button"
      className="btn btn-primary min-h-14 self-end px-8 text-xl"
      onClick={onDone}
      data-testid="meisai-done"
    >
      <IconLabel label={label} />
    </button>
  );
}

/** 2つの 列（左に 明細・右に すること）。 */
function Columns({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-x-5 gap-y-3 overflow-y-auto px-4 pt-3 pb-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0">{left}</div>
      <div className="flex min-w-0 flex-col justify-center gap-3">{right}</div>
    </div>
  );
}

function Read({ onDone }: { onDone: () => void }) {
  const slip = slipOf("me");
  const [i, setI] = useState(0);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const q = KYURYO.quiz[i];
  const last = i >= KYURYO.quiz.length - 1;
  const answered = fb?.ok === true;
  return (
    <Columns
      left={<SlipView slip={slip} />}
      right={
        q ? (
          <>
            <MateAsk>
              <span className="tag tag-green mb-1" data-testid="meisai-count">
                {`${i + 1} / ${KYURYO.quiz.length}`}
              </span>
              <p
                className="text-2xl leading-relaxed font-black"
                data-testid="meisai-q"
                data-q={q.id}
              >
                <RubyText text={q.ask} />
              </p>
            </MateAsk>
            <div className="flex flex-col gap-3">
              {q.options.map((o, k) => {
                const row = rowOf(slip, o.row);
                const text = q.show === "yen" ? yen(row?.yen ?? 0) : (row?.label ?? o.row);
                return (
                  <button
                    key={o.row}
                    type="button"
                    className="opt text-xl"
                    disabled={answered}
                    onClick={() => {
                      const ok = Boolean(o.correct);
                      setFb({ ok, text: ok ? q.ok : q.ng });
                      playSfx(ok ? "ok" : "ng");
                    }}
                    data-testid={`meisai-opt-${k}`}
                    data-correct={o.correct ? "1" : undefined}
                  >
                    <OptHand />
                    <span className="min-w-0">
                      <RubyText text={text} />
                    </span>
                  </button>
                );
              })}
            </div>
            {q.show !== "yen" && (
              <GlossChips texts={q.options.map((o) => rowOf(slip, o.row)?.label)} ask={q.ask} />
            )}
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
                  data-testid="meisai-next"
                >
                  <RubyText text={t("kyuryo.nextQ")} />
                  <BtnIcon name="next" end />
                </button>
              ))}
          </>
        ) : (
          <DoneButton onDone={onDone} />
        )
      }
    />
  );
}

function Keisan({ onDone }: { onDone: () => void }) {
  const slip = slipOf(KYURYO.keisan.slip);
  const [text, setText] = useState("");
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const check = () => {
    const r = checkKeisan(slip, text);
    setFb({ ok: r.ok, text: r.ok ? KYURYO.keisan.ok : r.fix ? t(r.fix) : KYURYO.keisan.ng });
    playSfx(r.ok ? "ok" : "ng");
  };
  return (
    <Columns
      left={<SlipView slip={slip} hideTedori={!fb?.ok} />}
      right={
        <>
          <MateAsk pose="build">
            <p className="text-2xl leading-relaxed font-black">
              <RubyText text={t("kyuryo.keisan.ask")} />
            </p>
          </MateAsk>
          {/* 3段の ヒント（docs/design/12_1日目の流れ.md §3-3: 1 総支給額・控除 → 2 合計の 行が 光る → 3 式） */}
          {!fb?.ok && <HintLadder ladder={KYURYO.keisan.ladder} />}
          <div className="flex items-center gap-2">
            <input
              inputMode="numeric"
              className="input min-h-12 min-w-0 flex-1 text-right text-2xl font-extrabold tabular-nums"
              value={text}
              disabled={fb?.ok}
              onChange={(e) => {
                setText(e.target.value);
                if (fb && !fb.ok) setFb(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) check();
              }}
              aria-label={t("kyuryo.keisan.ask")}
              data-testid="meisai-keisan-input"
            />
            <span className="text-xl font-extrabold">
              <RubyText text={t("kyuryo.yen")} />
            </span>
          </div>
          {!fb?.ok && (
            <button
              type="button"
              className="btn btn-primary min-h-14 self-end px-8 text-xl"
              disabled={!text.trim()}
              onClick={check}
              data-testid="meisai-keisan-check"
            >
              <BtnIcon name="check" />
              <RubyText text={t("kyuryo.check")} />
            </button>
          )}
          {fb && <Feedback ok={fb.ok} text={fb.text} />}
          {fb?.ok && <DoneButton onDone={onDone} />}
        </>
      }
    />
  );
}

function Machigai({ onDone }: { onDone: () => void }) {
  const m = KYURYO.machigai;
  const slip = slipOf(m.slip);
  const [marks, setMarks] = useState<Record<string, "ok" | "ng">>({});
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const pick = (id: string) => {
    if (fb?.ok) return;
    const ok = m.rows.includes(id);
    setMarks((p) => ({ ...p, [id]: ok ? "ok" : "ng" }));
    setFb({ ok, text: ok ? m.ok : m.ng });
    playSfx(ok ? "ok" : "ng");
  };
  return (
    <Columns
      left={<SlipView slip={slip} onPick={pick} marks={marks} />}
      right={
        <>
          <div className="sticky-note px-5 pt-5 pb-4" data-testid="meisai-memo">
            <p className="mb-1 font-extrabold text-[#7a5418]">
              <RubyText text={t("kyuryo.machigai.memo")} />
            </p>
            {m.memo.map((x) => (
              <p key={x.label} className="text-xl font-bold">
                <RubyText text={`${x.label}：${x.value}`} />
              </p>
            ))}
          </div>
          <MateAsk pose="listen">
            <p className="text-2xl leading-relaxed font-black">
              <RubyText text={t("kyuryo.machigai.ask")} />
            </p>
          </MateAsk>
          {fb && <Feedback ok={fb.ok} text={fb.text} />}
          {fb?.ok && <DoneButton onDone={onDone} />}
        </>
      }
    />
  );
}

function Kakei({ onDone }: { onDone: () => void }) {
  const b = KYURYO.budget;
  const tedori = totals(slipOf(b.slip)).tedori;
  const [vals, setVals] = useState<Record<string, number>>(() =>
    Object.fromEntries(b.items.map((x) => [x.id, x.yen])),
  );
  const left = useMemo(() => budgetLeft(tedori, vals), [tedori, vals]);
  const over = left < 0;
  const [text, setText] = useState("");
  const [miss, setMiss] = useState<YosanMiss | null>(null);
  const [sent, setSent] = useState(false);
  const [hint, setHint] = useState(false);
  const send = () => {
    const m = yosanMiss(text);
    setMiss(m);
    setSent(!m);
    playSfx(m ? "ng" : "ok");
  };
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-x-5 gap-y-3 overflow-y-auto px-4 pt-3 pb-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section className="print-sheet flex flex-col gap-1.5 px-4 pt-4 pb-3">
        <p className="flex items-center justify-between text-lg font-extrabold">
          <RubyText text={t("kyuryo.tedoriShort")} />
          <span className="text-2xl font-black tabular-nums">{yen(tedori)}</span>
        </p>
        {b.items.map((x) => (
          <label
            key={x.id}
            className="grid grid-cols-[1.6rem_8.5rem_1fr_6.5rem] items-center gap-2"
          >
            <span aria-hidden className="text-xl">
              <EmojiText text={x.icon} />
            </span>
            <span className="text-base font-bold">
              <RubyText text={x.label} />
            </span>
            <input
              type="range"
              min={0}
              max={x.max}
              step={b.step}
              value={vals[x.id] ?? 0}
              onChange={(e) => setVals((p) => ({ ...p, [x.id]: Number(e.target.value) }))}
              className="h-6 w-full cursor-pointer accent-[#2aa06a]"
              aria-label={x.label}
              data-testid={`meisai-slider-${x.id}`}
            />
            <span className="text-right font-extrabold tabular-nums">{yen(vals[x.id] ?? 0)}</span>
          </label>
        ))}
        <p
          className="mt-1 rounded-2xl px-4 pt-3 pb-1.5 text-xl leading-snug font-extrabold text-white"
          style={{ background: over ? RED : BAND }}
          data-testid="meisai-left"
          data-over={over ? "1" : "0"}
        >
          <RubyText
            text={
              over
                ? t("kyuryo.kakei.over").replace("%n%", yen(-left))
                : t("kyuryo.kakei.left").replace("%n%", yen(left))
            }
          />
        </p>
      </section>
      <section className="flex flex-col justify-center gap-3">
        <MateAsk>
          <p className="text-2xl leading-relaxed font-black">
            <RubyText text={t("kyuryo.yosan.ask")} />
          </p>
        </MateAsk>
        <button
          type="button"
          className="btn btn-sub min-h-11 self-start px-4 text-base"
          onClick={() => setHint((h) => !h)}
          data-testid="meisai-hint"
        >
          <BtnIcon name="hint" />
          <RubyText text={t("kyuryo.hint")} />
        </button>
        {hint && (
          <p className="text-lg font-bold" data-testid="meisai-hint-text">
            <RubyText text={t("kyuryo.yosan.hintText")} />
          </p>
        )}
        <input
          type="text"
          lang="ja"
          className="input text-xl"
          value={text}
          disabled={sent}
          onChange={(e) => {
            setText(e.target.value);
            setMiss(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) send();
          }}
          aria-label={t("kyuryo.yosan.ask")}
          data-testid="meisai-yosan-input"
        />
        {!sent && (
          <button
            type="button"
            className="btn btn-primary min-h-14 self-end px-8 text-xl"
            disabled={!text.trim()}
            onClick={send}
            data-testid="meisai-yosan-send"
          >
            <BtnIcon name="check" />
            <RubyText text={t("kyuryo.check")} />
          </button>
        )}
        {miss && (
          <p className="say-ng text-lg" data-testid="meisai-yosan-miss">
            <RubyText text={t(YOSAN_MISS_KEY[miss])} />
          </p>
        )}
        {sent && (
          <p className="say-ok text-lg" data-testid="meisai-yosan-ok">
            <RubyText text={t("kyuryo.yosan.ok")} />
          </p>
        )}
        {sent && over && (
          <p className="say-ng text-lg" data-testid="meisai-over-note">
            <RubyText text={t("kyuryo.kakei.fix")} />
          </p>
        )}
        {sent && !over && <DoneButton onDone={onDone} label="kyuryo.done" />}
      </section>
    </div>
  );
}
