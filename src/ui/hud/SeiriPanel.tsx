import { useEffect, useMemo, useState } from "react";
import type { SeiriColumn, SeiriSize } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { loadStage3 } from "@/lib/miseru-store";
import {
  amountOf,
  boardSummary,
  daysOf,
  dropSeiriCard,
  formatYen,
  heardByOf,
  initialSeiri,
  judgeBoard,
  judgeReason,
  parseNumber,
  pickSeiriCard,
  SEIRI,
  SEIRI_CARDS,
  SEIRI_PAGES,
  SIZE_ORDER,
  totalDays,
  useSeiri,
} from "@/lib/seiri";
import { ensureTeam } from "@/lib/team/store";
import { t, type UiKey } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * 整理と 見積もり（台本の panel "seiri"。docs/design/19_案件の構成.md §15）。
 * - board: 会議室の ホワイトボード（3D）が 見える ように 画面の 下に 出す。カードを 押して 列を 押す（3D の 板でも 同じ）。
 *   「決める」で「必ず」だけ 判定。通ったら「必ず」の カードを 1枚 選んで、理由を 1文で 書く。
 * - kazoeru: かべの 画面（3D）の 基準の ページを 見ながら、ページを 押して 数える → 大きさを 選ぶ → 合計の 日数 → 金額。
 */
export function SeiriPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-2 sm:p-4"
      data-testid="seiri"
      data-mode={mode}
    >
      <div className="glass-rainbow pop text-ink relative flex max-h-[66vh] w-full max-w-6xl flex-col gap-1.5 overflow-y-auto rounded-[2.2rem] px-4 pt-2 pb-4 sm:px-6 [&>*]:shrink-0">
        {mode === "kazoeru" ? <Kazoeru onDone={onDone} /> : <Board onDone={onDone} />}
      </div>
    </div>
  );
}

const COL_STYLE: Record<SeiriColumn, string> = {
  must: "bg-[#ffdcd5]",
  nice: "bg-[#ffeeb8]",
  later: "bg-[#d6eef7]",
};
const COL_HEAD: Record<SeiriColumn, string> = {
  must: "bg-[#c14a38]",
  nice: "bg-[#8d6100]",
  later: "bg-[#17697a]",
};

function Board({ onDone }: { onDone: () => void }) {
  const placed = useSeiri((s) => s.placed);
  const selected = useSeiri((s) => s.selected);
  const marks = useSeiri((s) => s.marks);
  const heard = useSeiri((s) => s.heard);
  const [phase, setPhase] = useState<"sort" | "reason" | "done">("sort");
  const [fix, setFix] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [kakunin, setKakunin] = useState(false);

  useEffect(() => {
    const team = ensureTeam();
    const me = team[0]!;
    const members = team.map((m) => ({ id: m.id, name: m.name || t("seiri.me") }));
    const hendy = t("speaker.hendy");
    useSeiri.setState({
      ...initialSeiri,
      active: true,
      heard: heardByOf(null, members, me.id, hendy, t("seiri.san")),
    });
    let alive = true;
    void loadStage3(SEIRI.board.meeting).then((saved) => {
      if (!alive || !saved) return;
      useSeiri.setState({ heard: heardByOf(saved, members, me.id, hendy, t("seiri.san")) });
    });
    return () => {
      alive = false;
      useSeiri.setState({ active: false, selected: null });
    };
  }, []);

  const pool = SEIRI_CARDS.filter((c) => !placed[c.id]);
  const mada = SEIRI_CARDS.some((c) => heard[c.id] === null);
  const decide = () => {
    const j = judgeBoard(placed);
    if (j.missing) {
      setMissing(true);
      return;
    }
    setMissing(false);
    useSeiri.setState({ marks: j.marks });
    logAnswer({
      kind: "task",
      itemId: "seiri:board",
      label: t("seiri.boardTitle"),
      answer: boardSummary(placed),
      result: j.ok ? "ok" : "ng",
    });
    if (j.ok) {
      setFix(null);
      useSeiri.setState({ sorted: true, active: false, selected: null });
      playSfx("ok");
      setKakunin(j.kakunin.length > 0);
      setPhase("reason");
    } else {
      setFix(j.first?.fix ?? null);
      playSfx("ng");
    }
  };

  return (
    <>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-[2] font-extrabold sm:text-2xl">
            <span aria-hidden>
              <EmojiPic ch="🗂️" />{" "}
            </span>
            <GlossText text={phase === "sort" ? t("seiri.boardAsk") : SEIRI.board.reason.ask} />
          </p>
          {phase === "sort" && (
            <div className="flex flex-wrap items-center gap-2" data-testid="seiri-replay">
              <span className="text-cocoa text-base font-bold">
                <RubyText text={t("seiri.replay")} />
              </span>
              {SEIRI.board.replay.map((r, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-2 rounded-full rounded-tl-sm bg-white pt-1 pr-1 pb-0.5 pl-4 text-lg font-bold shadow-[var(--lift-s)]"
                >
                  <GlossText text={r.text} />
                  <SpeakButton
                    text={r.text}
                    who="yamamoto"
                    variant="icon"
                    testid={`seiri-replay-${i}`}
                  />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {/* 💡 は 1行 使う（「ヒントが あります」が 出ても 消えても、カードの 場所が 動かない ように） */}
      {phase === "sort" && <HintLadder ladder={SEIRI.board.ladder} />}

      {phase === "sort" && (
        <>
          {/* まだ 置いて いない カード */}
          <div
            className="cream-box flex min-h-14 flex-wrap items-center gap-1.5 rounded-[1.4rem] p-2"
            data-testid="seiri-pool"
          >
            {pool.length === 0 ? (
              <span className="text-cocoa px-2 font-bold">
                <RubyText text={t("seiri.poolEmpty")} />
              </span>
            ) : (
              pool.map((c) => (
                <CardChip
                  key={c.id}
                  id={c.id}
                  selected={selected === c.id}
                  heardName={heard[c.id]?.mine ? t("seiri.me") : (heard[c.id]?.name ?? null)}
                  mine={Boolean(heard[c.id]?.mine)}
                />
              ))
            )}
          </div>
          {mada && <HendyLine text={t("seiri.madaHendy")} testid="seiri-mada" />}
          <GlossChips texts={(pool.length ? pool : SEIRI_CARDS).map((c) => c.label)} />
          {/* 3つの 列 */}
          <div className="grid grid-cols-3 gap-2" data-hint-target="seiri-columns">
            {SEIRI.board.columns.map((col) => (
              <div
                key={col.id}
                className={`flex min-h-28 flex-col gap-1.5 rounded-[1.4rem] p-2 ${COL_STYLE[col.id]}`}
                data-testid={`seiri-colbox-${col.id}`}
              >
                <button
                  type="button"
                  className={`flex min-h-12 items-center justify-between rounded-full px-4 pt-2.5 pb-1 text-white transition ${COL_HEAD[col.id]} ${selected ? "ring-4 ring-[#f0b44c] hover:-translate-y-0.5" : ""}`}
                  onClick={() => dropSeiriCard(col.id)}
                  data-testid={`seiri-col-${col.id}`}
                >
                  <span className="text-xl leading-snug font-extrabold">
                    <span aria-hidden>
                      <EmojiText text={col.icon} />{" "}
                    </span>
                    <RubyText text={col.label} />
                  </span>
                  <span className="text-sm leading-snug font-bold">
                    <RubyText text={selected ? t("seiri.putHere") : col.sub} />
                  </span>
                </button>
                {SEIRI_CARDS.filter((c) => placed[c.id] === col.id).map((c) => (
                  <CardChip
                    key={c.id}
                    id={c.id}
                    selected={selected === c.id}
                    mark={marks?.[c.id]}
                    heardName={heard[c.id]?.mine ? t("seiri.me") : (heard[c.id]?.name ?? null)}
                    mine={Boolean(heard[c.id]?.mine)}
                    inColumn
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1" aria-live="polite">
              {missing && (
                <p className="font-extrabold text-[#b45a0c]" data-testid="seiri-missing">
                  <RubyText text={t("seiri.missing")} />
                </p>
              )}
              {fix && (
                <>
                  <p
                    className="text-lg font-extrabold text-[#b03a2e]"
                    data-testid="seiri-verdict"
                    data-ok="false"
                  >
                    <RubyText text={t("seiri.boardNg")} />
                  </p>
                  <p className="font-extrabold text-[#b45a0c]" data-testid="seiri-fix">
                    <RubyText text={t("renraku.fixLead")} /> <GlossText text={fix} />
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-xl"
              disabled={pool.length > 0}
              onClick={decide}
              data-testid="seiri-decide"
            >
              <RubyText text={t("seiri.decide")} />
            </button>
          </div>
        </>
      )}

      {phase !== "sort" && kakunin && (
        <HendyLine text={t("seiri.kakunin")} testid="seiri-kakunin" />
      )}
      {phase !== "sort" && <Reason done={phase === "done"} onPass={() => setPhase("done")} />}
      {phase === "done" && (
        <div className="flex justify-end">
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            onClick={onDone}
            data-testid="seiri-next"
          >
            <RubyText text={t("hud.next")} /> ▶
          </button>
        </div>
      )}
    </>
  );
}

/** ヘンディさんの 一言（カードの 下）。 */
function HendyLine({ text, testid }: { text: string; testid: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 font-bold" data-testid={testid}>
      <span className="rounded-full bg-[#b5482a] px-4 pt-2 pb-0.5 text-base font-extrabold text-white [&_rt]:text-white">
        <RubyText text={t("speaker.hendy")} />
      </span>
      <span className="text-lg">
        <GlossText text={text} />
      </span>
    </p>
  );
}

function CardChip({
  id,
  selected,
  mark,
  heardName,
  mine,
  inColumn = false,
}: {
  id: string;
  selected: boolean;
  mark?: "ok" | "ng";
  /** null = まだ だれも 聞いて いない。 */
  heardName: string | null;
  mine: boolean;
  inColumn?: boolean;
}) {
  const c = SEIRI_CARDS.find((x) => x.id === id)!;
  const ring = mark === "ng" ? "bg-[#ffdcd5]!" : mark === "ok" ? "bg-[#cdeedb]!" : "";
  return (
    <button
      type="button"
      className={`pick-card min-h-0! items-center gap-1.5 px-2.5 pt-1.5 pb-0.5 text-left ${ring} ${inColumn ? "w-full" : ""}`}
      onClick={() => pickSeiriCard(id)}
      data-testid={`seiri-card-${id}`}
      data-selected={String(selected)}
      data-on={selected}
      data-mark={mark ?? ""}
    >
      <span aria-hidden className="text-2xl">
        <EmojiText text={c.icon} />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-base leading-tight font-extrabold">
          <RubyText text={c.label} />
        </span>
        <span
          className={`text-sm font-bold ${mine ? "text-[#1f7a4d]" : "text-[#6e5648]"}`}
          data-testid={`seiri-heard-${id}`}
          data-mine={String(mine)}
        >
          <RubyText
            text={heardName === null ? t("seiri.mada") : t("seiri.heardBy", { name: heardName })}
          />
        </span>
      </span>
      {mark && (
        <span
          className={`ml-auto text-xl font-extrabold ${mark === "ok" ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
        >
          {mark === "ok" ? "○" : "✕"}
        </span>
      )}
    </button>
  );
}

/** 「必ず」の カードを 1枚 選んで、理由を 1文で 書く。 */
function Reason({ done, onPass }: { done: boolean; onPass: () => void }) {
  const placed = useSeiri((s) => s.placed);
  const musts = SEIRI_CARDS.filter((c) => placed[c.id] === "must");
  const [card, setCard] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [ng, setNg] = useState(false);
  // 3回 続けて 合格できない と、見本と「つぎへ」が 出る
  const [fails, setFails] = useState(0);
  const model = card ? SEIRI.board.reason.model?.[card] : undefined;
  const skip = () => {
    logAnswer({
      kind: "write",
      itemId: "seiri:reason",
      label: `${SEIRI.board.reason.ask} (${t("seiri.skip")})`,
      answer: "(model)",
      result: "ng",
    });
    setNg(false);
    onPass();
  };
  const send = () => {
    const ok = judgeReason(text, card);
    const c = musts.find((x) => x.id === card);
    logAnswer({
      kind: "write",
      itemId: "seiri:reason",
      label: `${SEIRI.board.reason.ask} (${c?.label ?? ""})`,
      answer: text,
      result: ok ? "ok" : "ng",
    });
    if (ok) {
      playSfx("ok");
      setNg(false);
      onPass();
    } else {
      playSfx("ng");
      setNg(true);
      setFails((n) => n + 1);
    }
  };
  return (
    <div className="cream-box flex flex-col gap-2 rounded-[1.6rem] p-4" data-testid="seiri-reason">
      <div className="flex flex-wrap gap-1.5">
        {musts.map((c) => (
          <button
            key={c.id}
            type="button"
            className="pick-card px-4 pt-2.5 pb-1.5 text-lg leading-snug"
            aria-pressed={card === c.id}
            disabled={done}
            onClick={() => setCard(c.id)}
            data-testid={`seiri-reason-card-${c.id}`}
          >
            <span aria-hidden>
              <EmojiText text={c.icon} />{" "}
            </span>
            <RubyText text={c.label} />
          </button>
        ))}
      </div>
      <GlossChips texts={musts.map((c) => c.label)} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input min-w-0 flex-1"
          maxLength={80}
          value={text}
          disabled={!card || done}
          onChange={(e) => {
            setText(e.target.value);
            setNg(false);
          }}
          data-testid="seiri-reason-input"
        />
        <button
          type="button"
          className="btn btn-primary min-h-14 px-7 text-xl"
          disabled={!card || done || !text.trim()}
          onClick={send}
          data-testid="seiri-reason-send"
        >
          <RubyText text={t("seiri.write")} />
        </button>
      </div>
      <p className="text-cocoa text-base font-bold">
        <RubyText text={t("mail.frame")} />
        {"："}
        <RubyText text={SEIRI.board.reason.frame} />
      </p>
      {ng && (
        <p
          className="font-extrabold text-[#b03a2e]"
          data-testid="seiri-reason-verdict"
          data-ok="false"
        >
          <RubyText text={t("seiri.reasonNg")} /> <GlossText text={SEIRI.board.reason.fix} />
        </p>
      )}
      {ng && fails >= 3 && model && (
        <div
          className="flex flex-col gap-1 rounded-[1.4rem] rounded-tl-sm bg-white px-4 pt-3 pb-2 shadow-[var(--lift-s)]"
          data-testid="seiri-reason-model"
        >
          <p className="text-base font-extrabold text-[#7a3f10]">
            <RubyText text={t("seiri.modelHead")} />
          </p>
          <p className="text-lg font-bold">
            <RubyText text={model} />
          </p>
          <button
            type="button"
            className="btn btn-sub self-start px-5"
            onClick={skip}
            data-testid="seiri-reason-skip"
          >
            <RubyText text={t("seiri.skip")} /> ▶
          </button>
        </div>
      )}
      {done && (
        <p
          className="font-extrabold text-[#1f7a4d]"
          data-testid="seiri-reason-verdict"
          data-ok="true"
        >
          <GlossText text={SEIRI.board.reason.ok} />
        </p>
      )}
    </div>
  );
}

// ── ページを 数えて 金額を 見る ─────────────────────────────

export const SIZE_KEY: Record<SeiriSize, UiKey> = {
  big: "seiri.big",
  same: "seiri.same",
  small: "seiri.small",
};

/** ページの 絵（段の 数で 長さが 分かる）。 */
export function PageThumb({ blocks, accent }: { blocks: number; accent: string }) {
  return (
    <span className="paper-card flex w-12 flex-col gap-0.5 rounded-md p-1">
      <span className="h-1.5 rounded-sm" style={{ background: accent }} />
      {Array.from({ length: blocks }, (_, i) => (
        <span key={i} className="h-2 rounded-sm bg-[#dfe7ef]" />
      ))}
    </span>
  );
}

function Kazoeru({ onDone }: { onDone: () => void }) {
  const counted = useSeiri((s) => s.counted);
  const sizes = useSeiri((s) => s.sizes);
  const [step, setStep] = useState<"count" | "size" | "total" | "done">("count");
  const [sizeNg, setSizeNg] = useState<string | null>(null);
  const [days, setDays] = useState("");
  const [yen, setYen] = useState("");
  const [totalNote, setTotalNote] = useState<string | null>(null);
  const [daysOk, setDaysOk] = useState(false);
  const est = SEIRI.estimate;
  const total = useMemo(() => totalDays(), []);
  const amount = amountOf(total);

  useEffect(() => {
    useSeiri.setState({ counted: [], sizes: {} });
  }, []);

  const count = (id: string) => {
    if (step !== "count" || counted.includes(id)) return;
    const next = [...counted, id];
    useSeiri.setState({ counted: next });
    if (next.length === SEIRI_PAGES.length) {
      logAnswer({
        kind: "task",
        itemId: "seiri:count",
        label: t("seiri.countAsk"),
        answer: String(next.length),
        result: "ok",
      });
      playSfx("ok");
      setStep("size");
    }
  };
  const chooseSize = (pageId: string, size: SeiriSize) => {
    const page = SEIRI_PAGES.find((p) => p.id === pageId)!;
    const ok = page.size === size;
    logAnswer({
      kind: "choice",
      itemId: `seiri:size:${pageId}`,
      label: `${page.label} (${t("seiri.sizeAsk")})`,
      answer: t(SIZE_KEY[size]),
      result: ok ? "ok" : "ng",
    });
    if (!ok) {
      setSizeNg(pageId);
      playSfx("ng");
      return;
    }
    setSizeNg(null);
    const next = { ...sizes, [pageId]: size };
    useSeiri.setState({ sizes: next });
    playSfx("ok");
    if (SEIRI_PAGES.every((p) => next[p.id])) setStep("total");
  };
  const checkTotal = () => {
    if (!daysOk) {
      const n = parseNumber(days);
      const ok = n === total;
      logAnswer({
        kind: "write",
        itemId: "seiri:days",
        label: t("seiri.daysLabel"),
        answer: days,
        result: ok ? "ok" : "ng",
      });
      if (!ok) {
        setTotalNote(t("seiri.daysNg"));
        playSfx("ng");
        return;
      }
      setDaysOk(true);
      setTotalNote(null);
      playSfx("ok");
      return;
    }
    const n = parseNumber(yen);
    const ok = n === amount;
    logAnswer({
      kind: "write",
      itemId: "seiri:amount",
      label: t("seiri.amountLabel"),
      answer: yen,
      result: ok ? "ok" : "ng",
    });
    if (!ok) {
      setTotalNote(n === "man" ? t("seiri.manNg") : t("seiri.amountNg"));
      playSfx("ng");
      return;
    }
    setTotalNote(null);
    playSfx("ok");
    setStep("done");
  };

  const ask =
    step === "count"
      ? t("seiri.countAsk")
      : step === "size"
        ? t("seiri.sizeAsk")
        : step === "total"
          ? daysOk
            ? t("seiri.amountAsk", { yen: formatYen(est.perDay) })
            : t("seiri.daysAsk")
          : t("seiri.doneLead");

  return (
    <>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-lg leading-[2] font-extrabold sm:text-2xl">
          <span aria-hidden>
            <EmojiPic ch="🧮" />{" "}
          </span>
          <GlossText text={ask} />
        </p>
      </div>
      {step === "size" && <HintLadder ladder={est.ladder} />}
      {step === "total" && <HintLadder ladder={est.ladderTotal} />}
      <div className="grid grid-cols-[auto_1fr] gap-3">
        {/* 左: 基準の ページ */}
        <div
          className="cream-box flex w-36 flex-col items-center gap-1.5 rounded-[1.4rem] p-2"
          data-hint-target="seiri-base"
          data-testid="seiri-base"
        >
          <span className="text-center text-sm font-extrabold text-[#17697a]">
            <RubyText text={t("seiri.base")} />
          </span>
          <PageThumb blocks={est.base.blocks} accent="#8c959f" />
          <span className="text-center text-sm leading-snug font-bold">
            <RubyText text={est.base.label} />
          </span>
          <span className="rounded-full bg-[#1d7a86] px-4 pt-3 pb-1 text-xl leading-snug font-extrabold text-white">
            <RubyText text={t("seiri.daysN", { n: est.base.days })} />
          </span>
        </div>
        {/* 右: 作る ページの 表 */}
        <div className="flex min-w-0 flex-col gap-1" data-hint-target="seiri-table">
          <p className="text-base font-extrabold text-[#17697a]" data-testid="seiri-count">
            <RubyText text={t("seiri.counted", { n: counted.length })} />
          </p>
          {SEIRI_PAGES.map((p) => {
            const isCounted = counted.includes(p.id);
            const sz = sizes[p.id];
            return (
              <div
                key={p.id}
                className={`flex flex-wrap items-center gap-2 rounded-[1.2rem] px-3 pt-1.5 pb-1 ${sizeNg === p.id ? "bg-[#ffdcd5]" : isCounted ? "bg-[#d3f0df]" : "bg-white shadow-[var(--lift-s)]"}`}
                data-testid={`seiri-page-${p.id}`}
                data-counted={String(isCounted)}
                data-size={sz ?? ""}
              >
                <button
                  type="button"
                  className="flex items-center gap-2 text-left disabled:cursor-default"
                  disabled={step !== "count" || isCounted}
                  onClick={() => count(p.id)}
                  data-testid={`seiri-page-count-${p.id}`}
                >
                  <PageThumb blocks={p.blocks} accent="#2f7a52" />
                  <span className="font-extrabold">
                    <span aria-hidden>
                      <EmojiText text={p.icon} />{" "}
                    </span>
                    <RubyText text={p.label} />
                  </span>
                  {isCounted && (
                    <span className="rounded-full bg-[#1f7a4d] px-3 pt-0.5 text-base font-extrabold text-white">
                      {counted.indexOf(p.id) + 1}
                    </span>
                  )}
                </button>
                <span className="ml-auto flex items-center gap-1">
                  {step === "size" &&
                    !sz &&
                    SIZE_ORDER.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="btn btn-sub min-h-11 px-4 text-base"
                        onClick={() => chooseSize(p.id, s)}
                        data-testid={`seiri-size-${p.id}-${s}`}
                      >
                        <RubyText text={t(SIZE_KEY[s])} />
                      </button>
                    ))}
                  {sz && (
                    <span className="font-extrabold text-[#1f7a4d]">
                      <RubyText text={t(SIZE_KEY[sz])} />
                      {" → "}
                      <RubyText text={t("seiri.daysN", { n: daysOf(sz) })} />
                    </span>
                  )}
                </span>
              </div>
            );
          })}
          {sizeNg && (
            <p className="font-extrabold text-[#b03a2e]" data-testid="seiri-size-verdict">
              <RubyText text={t("seiri.sizeNg")} />
            </p>
          )}
          {(step === "total" || step === "done") && (
            <div
              className="flex flex-wrap items-center gap-2 rounded-[1.2rem] bg-[#d6eef7] px-3 pt-1.5 pb-1"
              data-testid="seiri-total"
            >
              <span className="font-extrabold">
                <RubyText text={t("seiri.daysLabel")} />
              </span>
              <input
                className="input w-24! !py-1"
                inputMode="numeric"
                value={days}
                disabled={daysOk}
                onChange={(e) => setDays(e.target.value)}
                data-testid="seiri-days-input"
              />
              <RubyText text={t("seiri.dayUnit")} />
              {daysOk && (
                <>
                  <span className="font-extrabold">
                    {"× "}
                    {formatYen(est.perDay)}
                    <RubyText text={t("seiri.yen")} />
                    {" ＝ "}
                  </span>
                  <input
                    className="input w-36! !py-1"
                    inputMode="numeric"
                    value={yen}
                    disabled={step === "done"}
                    onChange={(e) => setYen(e.target.value)}
                    data-testid="seiri-amount-input"
                  />
                  <RubyText text={t("seiri.yen")} />
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          {totalNote && (
            <p className="font-extrabold text-[#b03a2e]" data-testid="seiri-total-verdict">
              <RubyText text={totalNote} />
            </p>
          )}
          {step === "done" && (
            <p
              className="text-lg font-extrabold text-[#1f7a4d]"
              data-testid="seiri-total-verdict"
              data-ok="true"
            >
              <RubyText
                text={t("seiri.doneLine", {
                  pages: SEIRI_PAGES.length,
                  days: total,
                  yen: formatYen(amount),
                })}
              />
            </p>
          )}
        </div>
        {step === "total" && (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={daysOk ? !yen.trim() : !days.trim()}
            onClick={checkTotal}
            data-testid="seiri-total-check"
          >
            <RubyText text={t("seiri.check")} />
          </button>
        )}
        {step === "done" && (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            onClick={onDone}
            data-testid="seiri-next"
          >
            <RubyText text={t("hud.next")} /> ▶
          </button>
        )}
      </div>
    </>
  );
}
