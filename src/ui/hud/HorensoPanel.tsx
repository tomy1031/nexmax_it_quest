import { useEffect, useState } from "react";
import type { HorensoBoxId } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { logAnswer } from "@/lib/answers";
import {
  boxOf,
  fudaCards,
  HORENSO,
  judgeKotoba,
  loadPast,
  missText,
  type KotobaMiss,
  type PastCard,
} from "@/lib/horenso";
import { t, type UiKey } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { HintLadder } from "@/ui/hud/HintLadder";

/** 見出しの 帯（こい 青。字は 白）。 */
const BAND = "#2f5f8f";
const RED = "#b03a2e";
const GREEN = "#1f7a4d";

type Mode = "wakeru" | "namae" | "matome" | "kotoba";
const MODES: readonly Mode[] = ["wakeru", "namae", "matome", "kotoba"];
const ICON: Record<Mode, string> = { wakeru: "🗂️", namae: "🏷️", matome: "📌", kotoba: "✍️" };

/**
 * 3つの 伝え方（台本の panel "horenso"。docs/design/19_案件の構成.md §5）。データは content/horenso.json。
 * 先生が 教室の 大きい 画面に 映すので、字を 大きく、1つの 画面に 1つの ことだけ 出す。
 * - wakeru: 前に 書いた 文の カードを 1枚ずつ、3つの 箱に 分ける（読む 確認なので 選ぶ 形）。名前は まだ 出さない。
 * - namae: 箱の 札を 押して めくると、名前（報告・連絡・相談）が 出る。3つ めくると「報連相」。
 * - matome: 第2週の 先生の まとめの 3文を もう一度。
 * - kotoba: 場面の カードで どれを するか 選び（行動の 判断）、最初の 1文を 自分で 書く。
 *   おわりに、前の 週と 今日の 自分の 文を 押して、名前の 札を 付ける（docs/design/24_レクチャーの時間.md §12-1）。
 */
export function HorensoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const m: Mode = MODES.includes(mode as Mode) ? (mode as Mode) : "wakeru";
  // おわりの 1枚の 間は、書く 所の 題と 説明を 出さない
  const [fuda, setFuda] = useState(false);
  return (
    <div
      className="pop text-ink flex max-h-[min(96vh,var(--panel-h))] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#cddcf0] bg-[#fffdf7] shadow-2xl"
      data-testid="horenso"
      data-mode={m}
    >
      <header className="flex items-center gap-3 px-4 py-2 text-white" style={{ background: BAND }}>
        <span aria-hidden className="text-2xl">
          {ICON[m]}
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t(fuda ? "horenso.fuda.title" : (`horenso.title.${m}` as UiKey))} />
        </span>
      </header>
      {!fuda && (
        <p className="border-b border-[#d6e2f0] bg-[#eef4fb] px-4 py-1 text-lg font-extrabold">
          <RubyText text={t(`horenso.help.${m}` as UiKey)} />
        </p>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        {m === "wakeru" && <Wakeru onDone={onDone} />}
        {m === "namae" && <Namae onDone={onDone} />}
        {m === "matome" && <Matome onDone={onDone} />}
        {m === "kotoba" && <Kotoba onDone={onDone} onFuda={() => setFuda(true)} />}
      </div>
    </div>
  );
}

// ── 共通の 部品 ──

function NextButton({
  onClick,
  testid = "horenso-next",
}: {
  onClick: () => void;
  testid?: string;
}) {
  return (
    <button
      type="button"
      className="btn btn-primary pop min-h-12 self-end px-6 text-lg"
      onClick={onClick}
      data-testid={testid}
    >
      <RubyText text={t("horenso.next")} /> ▶
    </button>
  );
}

function Verdict({ ok, lines }: { ok: boolean; lines: string[] }) {
  return (
    <div
      className="pop rounded-xl border-2 bg-white px-4 py-2"
      style={{ borderColor: ok ? GREEN : RED }}
      role="status"
      data-testid="horenso-fb"
      data-ok={ok ? "1" : "0"}
    >
      <p className="text-xl font-extrabold" style={{ color: ok ? GREEN : RED }}>
        {ok ? "✓ " : "✕ "}
        <RubyText text={t(ok ? "horenso.ok" : "horenso.ng")} />
      </p>
      {lines.map((l) => (
        <p key={l} className="text-lg leading-[2.1] font-bold" style={{ color: ok ? GREEN : RED }}>
          <RubyText text={l} />
        </p>
      ))}
    </div>
  );
}

/** 3つの 箱の ボタン（named = 名前も 出す。場面3より 後だけ）。 */
function BoxButtons({
  named,
  picked,
  locked,
  onPick,
  testid,
}: {
  named: boolean;
  picked: HorensoBoxId | null;
  locked: boolean;
  onPick: (id: HorensoBoxId) => void;
  testid: string;
}) {
  return (
    <div className="grid grid-cols-3 gap-3" data-hint-target="horenso-boxes">
      {HORENSO.boxes.map((b) => (
        <button
          key={b.id}
          type="button"
          disabled={locked}
          onClick={() => onPick(b.id)}
          className="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-[3px] bg-white px-2 py-2 text-center transition enabled:hover:-translate-y-0.5 disabled:opacity-90"
          style={{
            borderColor: b.color,
            background: picked === b.id ? `${b.color}22` : "#ffffff",
          }}
          data-testid={`${testid}-${b.id}`}
        >
          <span aria-hidden className="text-4xl">
            {b.icon}
          </span>
          {named && (
            <span className="text-2xl font-black" style={{ color: b.color }}>
              <RubyText text={b.name} />
            </span>
          )}
          <span className="text-lg leading-[2] font-extrabold">
            <RubyText text={b.label} />
          </span>
        </button>
      ))}
      <GlossChips className="col-span-3 justify-center" texts={HORENSO.boxes.map((b) => b.label)} />
    </div>
  );
}

// ── wakeru: 前に 書いた 文を 分ける ──

function Wakeru({ onDone }: { onDone: () => void }) {
  const [cards, setCards] = useState<PastCard[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<HorensoBoxId | null>(null);
  const [placed, setPlaced] = useState<Record<string, HorensoBoxId>>({});

  useEffect(() => {
    let live = true;
    void loadPast().then((c) => {
      if (live) setCards(c);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!cards)
    return (
      <p className="text-center text-xl font-extrabold" data-testid="horenso-loading">
        <RubyText text={t("horenso.loading")} />
      </p>
    );

  const done = i >= cards.length;
  if (done) {
    return (
      <>
        <p className="text-center text-2xl font-black" style={{ color: GREEN }}>
          <RubyText text={t("horenso.sorted")} />
        </p>
        <div className="grid grid-cols-3 gap-3" data-testid="horenso-sorted">
          {HORENSO.boxes.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border-[3px] bg-white p-2"
              style={{ borderColor: b.color }}
            >
              <p className="text-center text-lg leading-[2] font-extrabold">
                <span aria-hidden>{b.icon} </span>
                <RubyText text={b.label} />
              </p>
              {cards
                .filter((c) => placed[c.card.id] === b.id)
                .map((c) => (
                  <p
                    key={c.card.id}
                    className="mt-1 rounded-lg bg-[#f5f7fa] px-2 py-1 text-base leading-[2] font-bold"
                  >
                    <RubyText text={t("horenso.week", { n: c.card.week })} />{" "}
                    <RubyText text={c.card.where} />
                  </p>
                ))}
            </div>
          ))}
        </div>
        <NextButton onClick={onDone} />
      </>
    );
  }

  const c = cards[i]!;
  const ok = picked === c.card.box;
  const pick = (id: HorensoBoxId) => {
    if (ok) return;
    setPicked(id);
    const right = id === c.card.box;
    logAnswer({
      kind: "choice",
      itemId: `horenso:wakeru:${c.card.id}`,
      label: c.text,
      answer: boxOf(id).label,
      result: right ? "ok" : "ng",
    });
    playSfx(right ? "ok" : "ng");
    if (right) setPlaced((p) => ({ ...p, [c.card.id]: id }));
  };
  const next = () => {
    setPicked(null);
    setI((n) => n + 1);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#eef4fb] px-3 py-0.5 text-lg font-extrabold">
          <RubyText text={t("horenso.week", { n: c.card.week })} /> <RubyText text={c.card.where} />
        </span>
        <span className="text-lg font-extrabold" data-testid="horenso-count">
          {i + 1} / {cards.length}
        </span>
      </div>
      <div
        className="rounded-2xl border-[3px] border-dashed bg-white px-4 py-3"
        style={{ borderColor: c.mine ? "#2f6aa3" : "#9aa5b1" }}
        data-testid="horenso-card"
        data-card={c.card.id}
        data-mine={c.mine ? "1" : "0"}
      >
        <p className="text-base font-extrabold" style={{ color: c.mine ? "#2f6aa3" : "#6b7684" }}>
          <RubyText text={t(c.mine ? "horenso.mine" : "horenso.sample")} />
        </p>
        <p className="text-2xl leading-[2.2] font-black" data-testid="horenso-card-text">
          <GlossText text={`「${c.text}」`} />
        </p>
      </div>
      <BoxButtons named={false} picked={picked} locked={ok} onPick={pick} testid="horenso-box" />
      {picked && (
        <Verdict
          ok={ok}
          lines={ok ? [c.card.reason] : [boxOf(picked).not, t("horenso.again")]}
          key={`${i}-${picked}`}
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <HintLadder ladder={HORENSO.wakeruLadder} />
        {ok && <NextButton onClick={next} />}
      </div>
    </>
  );
}

// ── namae: 箱の 札を めくって 名前を 知る ──

function Namae({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState<HorensoBoxId[]>([]);
  const all = open.length === HORENSO.boxes.length;
  const flip = (id: HorensoBoxId) => {
    if (open.includes(id)) return;
    playSfx("ok");
    setOpen((o) => [...o, id]);
  };
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        {HORENSO.boxes.map((b) => {
          const shown = open.includes(b.id);
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => flip(b.id)}
              className="flex min-h-56 flex-col items-center justify-center gap-1 rounded-2xl border-[3px] px-2 py-3 text-center"
              style={{
                borderColor: b.color,
                background: shown ? "#ffffff" : `${b.color}14`,
              }}
              data-testid={`horenso-flip-${b.id}`}
              data-open={shown ? "1" : "0"}
            >
              <span aria-hidden className="text-4xl">
                {b.icon}
              </span>
              <span className="text-lg leading-[2] font-extrabold">
                <RubyText text={b.label} />
              </span>
              {shown ? (
                <span className="pop flex flex-col items-center">
                  <span className="text-5xl leading-[1.9] font-black" style={{ color: b.color }}>
                    <RubyText text={b.name} />
                  </span>
                  <span className="text-base font-bold text-[#5b6470]">{b.en}</span>
                  <span className="text-lg leading-[2] font-bold">
                    <GlossText text={b.desc} />
                  </span>
                </span>
              ) : (
                <span
                  className="mt-2 rounded-full px-4 py-1 text-lg font-extrabold text-white"
                  style={{ background: b.color }}
                >
                  <RubyText text={t("horenso.tapBox")} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <GlossChips
        className="justify-center"
        texts={HORENSO.boxes.flatMap((b) => [b.label, open.includes(b.id) ? b.desc : ""])}
      />
      {all && (
        <div
          className="pop flex flex-col items-center gap-1 rounded-2xl bg-[#1d3557] px-4 py-3 text-white"
          data-testid="horenso-all"
        >
          <p className="text-5xl leading-[1.9] font-black">
            <RubyText text={t("horenso.hourensou")} />
          </p>
          <p className="text-xl font-extrabold">
            <RubyText text={t("horenso.allNames")} />
          </p>
          <p className="text-base font-bold">ho-ren-so: report, inform, consult</p>
        </div>
      )}
      {/* 6枚の 下に かくれない ように、いつも 下に 見せる */}
      {all && (
        <div className="sticky bottom-0 flex justify-end">
          <NextButton onClick={onDone} />
        </div>
      )}
    </>
  );
}

// ── matome: 第2週の まとめの 3文 ──

function Matome({ onDone }: { onDone: () => void }) {
  return (
    <>
      <ol className="flex flex-col gap-3" data-testid="horenso-matome">
        {HORENSO.matome.map((x) => (
          <li
            key={x.text}
            className="flex items-center gap-3 rounded-2xl border-2 border-[#cddcf0] bg-white px-4 py-2"
          >
            <span aria-hidden className="text-4xl">
              {x.icon}
            </span>
            <span className="min-w-0 flex-1 text-2xl leading-[2.2] font-black">
              <GlossText text={x.text} />
            </span>
            <SpeakButton text={x.text} who="hendy" variant="icon" />
          </li>
        ))}
      </ol>
      <NextButton onClick={onDone} />
    </>
  );
}

// ── kotoba: 場面で 選んで、最初の 1文を 書く ──

/** 最初の 1文を 必ず 書く 場面の 数（残りは 選ぶだけで 進める）。 */
const REQUIRED_WRITES = 2;

function Kotoba({ onDone, onFuda }: { onDone: () => void; onFuda: () => void }) {
  const scenes = HORENSO.scenes;
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<HorensoBoxId | null>(null);
  const [text, setText] = useState("");
  const [misses, setMisses] = useState<KotobaMiss[] | null>(null);
  const [fails, setFails] = useState(0);
  const [written, setWritten] = useState<Record<string, string>>({});
  if (i >= scenes.length) return <Fuda written={written} onDone={onDone} />;
  const s = scenes[i]!;
  const right = picked === s.box;
  const passed = misses !== null && misses.length === 0;
  // 書くのは 最初の 2つだけ 必ず。あとの 2つは 選ぶだけで 進める（時間が ある 人は 書く）。
  const writeOptional = i >= REQUIRED_WRITES;
  // 3回 合わなかったら、見本を 見て 次へ 進める
  const stuck = !passed && fails >= 3;
  const canNext = passed || writeOptional || stuck;

  const pick = (id: HorensoBoxId) => {
    if (right) return;
    setPicked(id);
    const ok = id === s.box;
    logAnswer({
      kind: "choice",
      itemId: `horenso:kotoba:${s.id}:pick`,
      label: s.text,
      answer: boxOf(id).name,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "ng");
  };
  const check = () => {
    if (passed || !text.trim()) return;
    const m = judgeKotoba(text, s.box, s.keys);
    setMisses(m);
    if (m.length > 0) setFails((n) => n + 1);
    else setWritten((w) => ({ ...w, [s.id]: text.trim() }));
    logAnswer({
      kind: "write",
      itemId: `horenso:kotoba:${s.id}:text`,
      label: s.text,
      answer: text.trim(),
      result: m.length === 0 ? "ok" : "ng",
    });
    playSfx(m.length === 0 ? "ok" : "ng");
  };
  const next = () => {
    setPicked(null);
    setText("");
    setMisses(null);
    setFails(0);
    if (i + 1 >= scenes.length) onFuda();
    setI((n) => n + 1);
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span />
        <span className="text-lg font-extrabold" data-testid="horenso-count">
          {i + 1} / {scenes.length}
        </span>
      </div>
      <div
        className="flex items-center gap-3 rounded-2xl border-[3px] border-[#cddcf0] bg-white px-4 py-3"
        data-testid="horenso-scene"
        data-scene={s.id}
      >
        <span aria-hidden className="text-5xl">
          {s.icon}
        </span>
        <p className="min-w-0 flex-1 text-2xl leading-[2.2] font-black">
          <GlossText text={s.text} />
        </p>
      </div>
      {!right && (
        <>
          <BoxButtons named picked={picked} locked={false} onPick={pick} testid="horenso-pick" />
          {picked && (
            <Verdict ok={false} lines={[boxOf(picked).not, t("horenso.again")]} key={picked} />
          )}
        </>
      )}
      {right && (
        <>
          <Verdict ok lines={[s.reason]} />
          <div className="flex flex-col gap-2 rounded-2xl bg-[#eef4fb] px-4 py-2">
            <p className="text-lg font-extrabold">
              <RubyText text={t(writeOptional ? "horenso.writeLater" : "horenso.write")} />
            </p>
            <p className="text-lg leading-[2.1] font-bold text-[#5b6470]">
              <RubyText text={t("horenso.mihon", { text: HORENSO.mihon })} />
            </p>
            <p className="text-xl leading-[2.1] font-black" data-hint-target="horenso-frame">
              <RubyText text={t("horenso.frame", { frame: s.frame })} />
            </p>
            <textarea
              className="min-h-20 rounded-xl border-2 border-[#9fb8d6] bg-white px-3 py-2 text-xl font-bold"
              value={text}
              disabled={passed}
              onChange={(e) => {
                setText(e.target.value);
                if (misses && misses.length > 0) setMisses(null);
              }}
              aria-label={t("horenso.write")}
              data-testid="horenso-text"
            />
            {!passed && (
              <button
                type="button"
                className="btn btn-primary min-h-12 self-end px-6 text-lg"
                onClick={check}
                disabled={!text.trim()}
                data-testid="horenso-check"
              >
                <RubyText text={t("horenso.check")} />
              </button>
            )}
          </div>
          {misses && misses.length > 0 && (
            <Verdict ok={false} lines={misses.map((x) => missText(x, s.box))} />
          )}
          {stuck && (
            <p className="text-lg font-extrabold text-[#b45a0c]" data-testid="horenso-stuck">
              <RubyText text={t("horenso.stuck")} />
            </p>
          )}
          {passed && (
            <p
              className="pop text-xl font-extrabold"
              style={{ color: GREEN }}
              data-testid="horenso-pass"
            >
              ✓ <RubyText text={t("horenso.pass")} />
            </p>
          )}
        </>
      )}
      <div className="flex items-center justify-between gap-2">
        <HintLadder ladder={HORENSO.kotobaLadder} />
        {canNext && <NextButton onClick={next} />}
      </div>
    </>
  );
}

// ── おわりの 1枚: 自分の 文に 名前の 札を 付ける ──

function Fuda({ written, onDone }: { written: Record<string, string>; onDone: () => void }) {
  const [past, setPast] = useState<PastCard[] | null>(null);
  const [open, setOpen] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void loadPast().then((c) => {
      if (live) setPast(c);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!past) return null;
  const cards = fudaCards(past, written);
  const all = cards.every((c) => open.includes(c.id));
  return (
    <>
      <p className="text-center text-xl leading-[2] font-black" data-testid="horenso-fuda-lead">
        <RubyText text={t(all ? "horenso.fuda.done" : "horenso.fuda.lead")} />
      </p>
      <div className="grid gap-2 sm:grid-cols-2" data-testid="horenso-fuda">
        {cards.map((c) => {
          const b = boxOf(c.box);
          const shown = open.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                if (shown) return;
                playSfx("ok");
                setOpen((o) => [...o, c.id]);
              }}
              className="flex flex-col gap-1 rounded-2xl border-[3px] bg-white px-3 py-2 text-left"
              style={{ borderColor: shown ? b.color : "#cddcf0" }}
              data-testid={`horenso-fuda-${c.id}`}
              data-open={shown ? "1" : "0"}
              data-mine={c.mine ? "1" : "0"}
            >
              <span className="flex min-h-11 items-center justify-between gap-2">
                <span className="text-base font-extrabold text-[#5b6470]">
                  <RubyText
                    text={
                      c.week === null
                        ? t("horenso.fuda.today")
                        : c.mine
                          ? t("horenso.week", { n: c.week })
                          : t("horenso.fuda.sample")
                    }
                  />
                </span>
                {shown ? (
                  <span
                    className="pop rounded-full px-4 text-xl leading-[1.9] font-black text-white"
                    style={{ background: b.color }}
                  >
                    {b.icon} <RubyText text={b.name} />
                  </span>
                ) : (
                  <span className="rounded-full border-2 border-dashed border-[#9fb8d6] px-3 text-base font-extrabold text-[#2f5f8f]">
                    <RubyText text={t("horenso.tapBox")} />
                  </span>
                )}
              </span>
              <span className="text-lg leading-[2.1] font-black">
                <RubyText text={`「${c.text}」`} />
              </span>
            </button>
          );
        })}
      </div>
      {all && <NextButton onClick={onDone} />}
    </>
  );
}
