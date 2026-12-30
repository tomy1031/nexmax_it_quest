import { useEffect, useMemo, useRef, useState } from "react";
import { Redirect, useLocation } from "wouter";
import { GuideSay, ScreenHead } from "@/app/screen-parts";
import { Thumb } from "@/app/thumbs";
import { useSetupComplete } from "@/app/use-setup";
import type { WordEntry, WordSet } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import {
  buildSummaryTest,
  codeMatches,
  isTestOpen,
  localDay,
  markTestOpen,
  SUMMARIES,
  summaryById,
  type Summary,
} from "@/lib/homework";
import { playSfx } from "@/lib/audio";
import { FURIGANA } from "@/lib/furigana-index";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { kanaOf } from "@/lib/text/furigana";
import { inspectReadingInput, readingMatches } from "@/lib/text/normalize";
import {
  buildWordTest,
  countOk,
  HAS_KANJI,
  MEAN_SECONDS,
  needsRetry,
  PASS_SCORE,
  pointsToPass,
  READ_SECONDS,
  readingOf,
  scoreOf,
  setWords,
  WORD_SETS,
  wordSetById,
  type WordTestAnswer,
  type WordTestQuestion,
} from "@/lib/word-sets";
import { useWordTests } from "@/lib/word-test-store";
import { wordById } from "@/lib/words";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { WordPicture } from "@/ui/hud/WordCard";
import { IconCheck, IconClose } from "@/ui/icons";
import { ReadingInput } from "@/ui/ReadingInput";

const BASE = import.meta.env.BASE_URL;

/**
 * 単語 セット（1週に 12語）と 単語 テスト（docs/design/04_ことばと読む補助.md §12）。
 * - /words/:set … 12語の 一覧。先生が 授業で 配る（印刷できる）。英語を かくして、自分で 覚えたか 確かめられる。
 * - /words/:set/test … 単語 テスト（academy と 同じ 形。5語 × 「読みを ひらがなで 打つ」→「意味を 4つから 選ぶ」）。
 *   1語ずつ すぐ 答え合わせ。さいごに 合格・不合格と 点と ○×の 一覧。
 * - /words/m1/test … まとめの テスト（4週に 1回。今までの セットから 10語 × 読みと 意味。§13）。
 * テストは 教室で する 物なので、先生が 言う「テストの 番号」を 入れた 日だけ 受けられる（§13）。
 * ステージ選択の「単語 セット」から 開く。設定が まだの 人（先生の 印刷）も 開ける。
 */
export default function WordSetsScreen({ setId, test = false }: { setId: string; test?: boolean }) {
  const summary = summaryById(setId);
  if (summary) {
    const last = summary.sets[summary.sets.length - 1] ?? "w1";
    return test ? (
      <TestPage key={summary.id} spec={summarySpec(summary)} />
    ) : (
      <Redirect to={`/words/${last}`} />
    );
  }
  const set = wordSetById(setId);
  if (!set) return <Redirect to="/words" />;
  return test ? <TestPage key={set.id} spec={setSpec(set)} /> : <ListPage key={set.id} set={set} />;
}

/** テストの 中身（単語 テスト・まとめの テスト）。 */
interface TestSpec {
  /** 前の 点・答えの 記録・テストの 番号に 使う id（w3・m1 など）。 */
  id: string;
  /** 「単語 テスト 3」「まとめの テスト 1」。 */
  title: string;
  /** もどる 先（単語 セットの 一覧）。 */
  listPath: string;
  /** 問題を 作る（開く たびに 変わる）。 */
  build: () => WordTestQuestion[];
}

const setSpec = (set: WordSet): TestSpec => ({
  id: set.id,
  title: t("wset.test", { n: set.test }),
  listPath: `/words/${set.id}`,
  build: () => buildWordTest(set),
});

const summarySpec = (m: Summary): TestSpec => ({
  id: m.id,
  title: t("wset.summaryTest", { n: m.test }),
  listPath: `/words/${m.sets[m.sets.length - 1] ?? "w1"}`,
  build: () => buildSummaryTest(m),
});

/** 上の 所（もどる・題の 札）。 */
function Header({ onBack, title }: { onBack: () => void; title: string }) {
  return <ScreenHead onBack={onBack} testid="wset-back" icon="📒" title={title} />;
}

// ── 12語の 一覧 ─────────────────────────────────────

function ListPage({ set }: { set: WordSet }) {
  const [, navigate] = useLocation();
  const setupOk = useSetupComplete();
  const words = useMemo(() => setWords(set, wordById), [set]);
  const stars = useGame((s) => s.words);
  const last = useWordTests((s) => s.last[set.id]);
  const [hideEn, setHideEn] = useState(false);
  const [shown, setShown] = useState<Record<string, true>>({});
  // 左の 週の 一覧で、開いた 週が 見える 所まで 送る
  const tab = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    tab.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);

  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto lg:overflow-hidden print:h-auto print:overflow-visible print:bg-white print:bg-none"
      data-testid="wset-list"
      data-set={set.id}
    >
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-3 px-4 pt-3 pb-10 md:px-6 lg:h-full lg:pb-5 print:h-auto print:max-w-none print:gap-2 print:p-0">
        <Header onBack={() => navigate(setupOk ? "/stages" : "/")} title={t("wset.title")} />

        {/* 印刷の ときだけ: 題と 名前の 欄 */}
        <div className="hidden items-end justify-between gap-4 border-b-2 border-[#4a3426] pb-1 print:flex">
          <p className="text-xl font-black">
            <RubyText text={t("wset.printTitle", { label: set.label, title: set.title })} />
          </p>
          <p className="text-base font-bold">
            <RubyText text={t("wset.printName")} />
            <span className="inline-block w-48 border-b border-[#4a3426]" />
          </p>
        </div>
        <p className="hidden text-sm font-bold print:block">
          <RubyText text={t("wset.printHow")} />
        </p>

        <GuideSay text={t("wset.lead")} />

        <div className="grid grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[19.5rem_1fr] print:block">
          {/* 週の タブ */}
          <div
            className="pretty-scroll -mx-1 flex gap-2.5 overflow-x-auto p-1.5 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto print:hidden"
            role="tablist"
          >
            {WORD_SETS.map((s) => {
              const on = s.id === set.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  ref={on ? tab : undefined}
                  className={WEEK_CARD}
                  onClick={() => {
                    playSfx("click");
                    navigate(`/words/${s.id}`);
                  }}
                  data-testid={`wset-tab-${s.id}`}
                >
                  <Thumb of="weeks" id={s.id} />
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                    <span className="tag tag-teal px-2.5 text-xs">
                      <RubyText text={s.label} />
                    </span>
                    <span className="text-base leading-[1.75] font-black">
                      <RubyText text={s.title} />
                    </span>
                  </span>
                </button>
              );
            })}
            {/* まとめの テスト（4週に 1回。§13） */}
            {SUMMARIES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={WEEK_CARD}
                onClick={() => {
                  playSfx("click");
                  navigate(`/words/${m.id}/test`);
                }}
                data-testid={`wset-summary-${m.id}`}
              >
                <Thumb of="weeks" id="summary" />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                  <span className="tag tag-amber px-2.5 text-xs">
                    <RubyText text={m.label} />
                  </span>
                  <span className="text-base leading-[1.75] font-black">
                    <RubyText text={t("wset.summaryTest", { n: m.test })} />
                  </span>
                  <span className="text-cocoa text-xs leading-[1.7] font-bold">
                    <RubyText
                      text={t("wset.summaryCase", {
                        from: m.sets.length,
                        n: m.sets.length * 20,
                        q: m.words * 2,
                      })}
                    />
                  </span>
                </span>
              </button>
            ))}
          </div>

          {/* 開いた 週の ことば帳 */}
          <section className="glass-rainbow flex min-w-0 flex-col overflow-hidden rounded-[var(--r-card)] lg:min-h-0 print:block print:rounded-none print:border-0 print:bg-white print:shadow-none">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 pt-4 pb-1 print:hidden">
              <p className="text-ink text-2xl leading-[1.7] font-black">
                <RubyText text={set.title} />
              </p>
              <p className="text-cocoa text-sm leading-[1.8] font-bold">
                <RubyText text={t("wset.case", { case: set.case, n: set.words.length })} />
              </p>
              {last && (
                <span className="tag tag-amber ml-auto text-sm" data-testid="wset-last">
                  <RubyText text={t("wset.last", { n: last.score })} />
                </span>
              )}
            </div>

            {/* 12語（広い 画面と 印刷は 2列） */}
            <ol
              className="pretty-scroll fade-bottom grid grid-cols-1 gap-2.5 px-4 pt-2 pb-8 sm:grid-cols-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto print:grid-cols-2 print:gap-x-4 print:gap-y-1 print:mask-none print:p-0"
              data-testid="wset-words"
            >
              {words.map((w, i) => (
                <WordRow
                  key={w.id}
                  n={i + 1}
                  word={w}
                  star={Boolean(stars[w.id]?.ok)}
                  hideEn={hideEn && !shown[w.id]}
                  onReveal={() => setShown((m) => ({ ...m, [w.id]: true }))}
                />
              ))}
            </ol>

            {/* 道具: 英語を かくす・印刷・スキット・テスト（いちばん する ことは 右下） */}
            <div className="flex flex-wrap items-center gap-2.5 bg-[var(--paper-2)] px-4 py-3 print:hidden">
              <button
                type="button"
                data-on={hideEn}
                className={`btn btn-sub px-4 pt-2.5 pb-1.5 text-base leading-snug`}
                aria-pressed={hideEn}
                onClick={() => {
                  playSfx("click");
                  setHideEn((v) => !v);
                  setShown({});
                }}
                data-testid="wset-hide-en"
              >
                <BtnIcon name="eyes" />
                <RubyText text={t(hideEn ? "wset.showEn" : "wset.hideEn")} />
              </button>
              <button
                type="button"
                className="btn btn-sub px-4 pt-2.5 pb-1.5 text-base leading-snug"
                onClick={() => {
                  playSfx("click");
                  window.print();
                }}
                data-testid="wset-print"
              >
                <BtnIcon name="print" />
                <RubyText text={t("wset.print")} />
              </button>
              <button
                type="button"
                className="btn btn-sub px-4 pt-2.5 pb-1.5 text-base leading-snug"
                onClick={() => {
                  playSfx("click");
                  navigate("/skits");
                }}
                data-testid="wset-skits"
              >
                <BtnIcon name="chat" />
                <RubyText text={t("skit.open")} />
              </button>
              {hideEn && (
                <p className="text-cocoa text-sm font-bold">
                  <RubyText text={t("wset.tapEn")} />
                </p>
              )}
              <button
                type="button"
                className="btn btn-primary ml-auto px-6 pt-3 pb-2 text-lg"
                onClick={() => {
                  playSfx("click");
                  navigate(`/words/${set.id}/test`);
                }}
                data-testid="wset-test-open"
              >
                <BtnIcon name="pencil" />
                <span className="flex flex-col items-start leading-snug">
                  <RubyText text={t("wset.test", { n: set.test })} />
                  <span className="pt-1 text-xs font-bold">
                    <RubyText text={t("wset.testLead")} />
                  </span>
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

/** 左の 週の 札。 */
const WEEK_CARD =
  "pick-card w-[16.5rem] shrink-0 items-center py-2 pr-2 pl-2 text-left lg:w-full lg:scale-100";

function WordRow({
  n,
  word,
  star,
  hideEn,
  onReveal,
}: {
  n: number;
  word: WordEntry;
  star: boolean;
  hideEn: boolean;
  onReveal: () => void;
}) {
  const kana = kanaOf(word.word, FURIGANA);
  return (
    <li
      className="grid grid-cols-[4rem_1fr_auto] items-center gap-x-3 rounded-[var(--r-box)] bg-[#fffefa] py-2 pr-3 pl-2 shadow-[var(--lift-s)] print:flex print:break-inside-avoid print:gap-2 print:rounded-lg print:border print:border-[#e6d4b3] print:bg-white print:px-2 print:py-1 print:shadow-none"
      data-testid={`wset-word-${word.id}`}
    >
      <span className="hidden h-6 w-6 shrink-0 place-items-center rounded-full border border-[#4a3426] text-xs font-black text-[#4a3426] print:grid">
        {n}
      </span>
      <span className="relative row-span-2 grid h-16 place-items-center print:hidden">
        <WordPicture word={word} size="sm" />
        <span className="absolute -top-1.5 -left-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-[var(--c-brown)] text-xs font-black text-white">
          {n}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 print:flex-col print:items-start">
        <span className="text-ink flex items-center gap-1.5 text-2xl leading-[1.75] font-extrabold print:text-base print:leading-[1.8]">
          {/* 分かち書きの 空白の 所だけで 折る（「お願い／します」の ように 言葉の 途中で 折らない） */}
          <span className="flex flex-wrap gap-x-[0.3em]">
            {word.word.split(" ").map((part, i) => (
              <span key={i} className="whitespace-nowrap">
                <RubyText text={part} />
              </span>
            ))}
          </span>
          {star && (
            <span className="text-base text-[#e0a400] print:hidden" aria-hidden>
              ★
            </span>
          )}
        </span>
        {kana && HAS_KANJI.test(word.word) && (
          <span className="text-cocoa text-xs leading-snug font-bold print:text-[10px] print:whitespace-nowrap">
            {kana}
          </span>
        )}
      </span>
      <span className="col-start-2 row-start-2 flex min-h-7 items-center print:w-[36%] print:shrink-0 print:justify-end print:text-right">
        {hideEn ? (
          <button
            type="button"
            className="slot-empty h-8 w-full max-w-40 rounded-full border-2 bg-white text-lg leading-none hover:bg-[#fff6e2] print:invisible"
            onClick={() => {
              playSfx("click");
              onReveal();
            }}
            data-testid={`wset-reveal-${word.id}`}
          >
            ？
          </button>
        ) : (
          <span
            lang="en"
            className="text-sm leading-snug font-bold text-[var(--c-teal)] print:text-[11px] print:text-[#4a3426]"
            data-testid={`wset-en-${word.id}`}
          >
            {word.en}
          </span>
        )}
      </span>
      <span className="col-start-3 row-span-2 row-start-1 print:hidden">
        <SpeakButton text={kana ?? word.word} variant="icon" testid={`wset-speak-${word.id}`} />
      </span>
      {/* 印刷の ときだけ: 覚えたら ✓ を 入れる 四角 */}
      <span
        className="hidden h-5 w-5 shrink-0 rounded border-2 border-[#4a3426] print:inline-block"
        aria-hidden
      />
    </li>
  );
}

// ── 単語 テスト ─────────────────────────────────────
// academy の 単語テスト（src/components/arcade/arcade-reducer.ts・reading-input.tsx・meaning-choice.tsx・arcade-result.tsx）と
// 同じ 流れ: 1語ごとに 読みを 打つ → 同じ ことばの 意味を 4つから 選ぶ → 答え合わせ。

/** 1語の 中の 段。 */
type Phase =
  | {
      kind: "reading";
      shakeKey: number;
      issue: "kanji" | "latin" | null;
      /** 最後に 打って 外した 読み（時間ぎれの とき 答え合わせに 出す）。 */
      last: string | null;
    }
  | { kind: "meaning"; readOk: boolean; typed: string | null }
  | { kind: "explain"; readOk: boolean; typed: string | null; picked: string | null };

const READING: Phase = { kind: "reading", shakeKey: 0, issue: null, last: null };

/** ことばの 英語（意味の 選ぶ もの）。 */
const enOf = (id: string) => wordById(id)?.en ?? id;

/** のこりの 時間の バー。出て いる 間だけ 数え、0に なったら onEnd を 1度 呼ぶ。 */
function TimerBar({ seconds, onEnd }: { seconds: number; onEnd: () => void }) {
  const [left, setLeft] = useState(1);
  const endRef = useRef(onEnd);
  useEffect(() => {
    endRef.current = onEnd;
  });
  useEffect(() => {
    const end = performance.now() + seconds * 1000;
    const id = setInterval(() => {
      const r = (end - performance.now()) / (seconds * 1000);
      if (r <= 0) {
        clearInterval(id);
        setLeft(0);
        endRef.current();
      } else setLeft(r);
    }, 100);
    return () => clearInterval(id);
  }, [seconds]);
  return (
    <div
      className="h-3 w-full overflow-hidden rounded-full border-2 border-[#e3d1b2] bg-[#f7efe0]"
      role="timer"
      aria-label={t("wtest.timer")}
      data-testid="wtest-timer"
    >
      <div
        className="h-full rounded-full transition-[width] duration-100"
        style={{ width: `${left * 100}%`, background: left < 0.25 ? "#e25868" : "#f2b632" }}
      />
    </div>
  );
}

function TestPage({ spec }: { spec: TestSpec }) {
  const [round, setRound] = useState(0);
  // 先生が 開いた 時だけ（その 日の テストの 番号を 入れた 端末だけ）受けられる
  const [open, setOpen] = useState(() => isTestOpen(spec.id, new Date()));
  if (!open) return <TestGate spec={spec} onOpen={() => setOpen(true)} />;
  return <TestRound key={round} spec={spec} onAgain={() => setRound((n) => n + 1)} />;
}

/**
 * テストの 前の 画面: 先生が 言う 4けたの 番号を 入れる（docs/design/04_ことばと読む補助.md §13）。
 * 単語 テストは 教室で 何も 見ないで する 物。家で する 練習（今日の 5問）とは 分ける。
 */
function TestGate({ spec, onOpen }: { spec: TestSpec; onOpen: () => void }) {
  const [, navigate] = useLocation();
  const [code, setCode] = useState("");
  const [miss, setMiss] = useState(0);
  const submit = () => {
    const now = new Date();
    if (codeMatches(code, spec.id, localDay(now))) {
      playSfx("ok");
      markTestOpen(spec.id, now);
      onOpen();
      return;
    }
    setMiss((n) => n + 1);
    setCode("");
  };
  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="wtest-gate">
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-4 pt-3 pb-10">
        <Header onBack={() => navigate(spec.listPath)} title={spec.title} />
        <div className="glass-rainbow flex flex-col items-center gap-3 rounded-[var(--r-card)] px-5 pt-6 pb-7 text-center">
          <img src={`${BASE}img/nexmax/guide.webp`} alt="" className="bob h-36 w-36" />
          <p className="text-ink text-2xl leading-loose font-extrabold">
            <RubyText text={t("wtest.gateLead")} />
          </p>
          <p className="text-cocoa text-base leading-loose font-bold">
            <RubyText text={t("wtest.gateHow")} />
          </p>
          <form
            className="flex flex-wrap items-center justify-center gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label={t("wtest.gateLabel")}
              className="input w-52 rounded-[1.4rem] border-4 px-4 py-2 text-center text-4xl font-black tracking-[0.3em]"
              data-testid="wtest-gate-input"
              autoFocus
            />
            <button
              type="submit"
              className="btn btn-primary min-w-36 pt-4 pb-2.5 text-xl"
              data-testid="wtest-gate-go"
            >
              <BtnIcon name="play" />
              <RubyText text={t("wtest.gateGo")} />
            </button>
          </form>
          {miss > 0 && (
            <p
              className="rounded-[var(--r-box)] bg-[#ffe3e3] px-5 py-1.5 text-base leading-loose font-bold text-[#8a2433]"
              data-testid="wtest-gate-miss"
            >
              <RubyText text={t("wtest.gateMiss")} />
            </p>
          )}
          <button
            type="button"
            className="btn btn-sub pt-2.5 pb-1.5 text-base"
            onClick={() => {
              playSfx("click");
              navigate(spec.listPath);
            }}
            data-testid="wtest-gate-list"
          >
            <BtnIcon name="list" />
            <RubyText text={t("wtest.toList")} />
          </button>
        </div>
      </div>
    </main>
  );
}

function TestRound({ spec, onAgain }: { spec: TestSpec; onAgain: () => void }) {
  const [, navigate] = useLocation();
  // 開いた ときに 1度だけ 作る（「もう 一度」で 作り直す）
  const [questions] = useState(() => spec.build());
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>(READING);
  const [answers, setAnswers] = useState<WordTestAnswer[]>([]);
  const total = questions.length;
  const q = questions[index];
  const toList = () => navigate(spec.listPath);

  if (!q) return <TestResult spec={spec} answers={answers} onAgain={onAgain} onList={toList} />;

  const word = wordById(q.id);
  const where = { stageId: "words", sectionId: `test-${spec.id}` };

  /** 読みが 決まった（当たり・時間ぎれ）。先生の 画面へ 送って、意味の 段へ。 */
  const endReading = (readOk: boolean, typed: string | null) => {
    logAnswer({
      kind: "word",
      itemId: `wtest:${spec.id}:read:${q.id}`,
      label: word?.word ?? q.id,
      answer: typed ?? t("wtest.noAnswer"),
      result: readOk ? "ok" : "ng",
      where,
    });
    playSfx(readOk ? "ok" : "ng");
    setPhase({ kind: "meaning", readOk, typed });
  };

  const submitReading = (input: string) => {
    if (phase.kind !== "reading") return;
    // 漢字・英字が まざった 入力は 答えに 数えない（注意だけ。academy と 同じ）
    const issue = inspectReadingInput(input);
    if (issue === "kanji" || issue === "latin") {
      setPhase({ ...phase, issue });
      return;
    }
    if (!input.trim()) return;
    if (readingMatches(input, q.reading)) {
      endReading(true, input.trim());
      return;
    }
    // 外しても 読みの 番は 終わらない。欄が ゆれて 空に なり、打ち直せる（文は 出さない）
    setPhase({ ...phase, shakeKey: phase.shakeKey + 1, issue: null, last: input.trim() });
  };

  const choose = (picked: string | null) => {
    if (phase.kind !== "meaning") return;
    const right = picked === q.id;
    logAnswer({
      kind: "word",
      itemId: `wtest:${spec.id}:mean:${q.id}`,
      label: word?.word ?? q.id,
      answer: picked ? enOf(picked) : t("wtest.noAnswer"),
      result: right ? "ok" : "ng",
      where,
    });
    // 読みも 意味も 当たれば ことばノートに ★、どちらかを 落とせば ことばノートに 入れる（今日の 5問に 出る）
    if (right && phase.readOk) useGame.getState().passWord(q.id);
    else useGame.getState().noteWord(q.id);
    playSfx(right ? "ok" : "ng");
    setPhase({ kind: "explain", readOk: phase.readOk, typed: phase.typed, picked });
  };

  const next = () => {
    if (phase.kind !== "explain") return;
    const done = [
      ...answers,
      { id: q.id, readOk: phase.readOk, typed: phase.typed, picked: phase.picked },
    ];
    setAnswers(done);
    setPhase(READING);
    if (index + 1 >= total) {
      const score = scoreOf(done);
      useWordTests.getState().record(spec.id, score);
      logAnswer({
        kind: "word",
        itemId: `free:wtest:${spec.id}:score`,
        label: spec.title,
        answer: t("wtest.score", { n: score }),
        result: needsRetry(score) ? "ng" : "ok",
        where,
      });
    }
    setIndex((i) => i + 1);
  };

  const isRead = phase.kind === "reading";
  const meanOk = phase.kind === "explain" && phase.picked === q.id;
  // 問題の 数は 読み・意味で 1語 2問（1 / 10 …）
  const step = index * 2 + (isRead ? 1 : 2);

  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="wtest">
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-4 pt-3 pb-10">
        <Header onBack={toList} title={spec.title} />
        <div
          className="glass-rainbow flex flex-col gap-4 rounded-[var(--r-card)] px-6 pt-5 pb-6"
          data-testid="wtest-q"
          data-phase={phase.kind}
          data-word={q.id}
          data-reading={q.reading}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`tag px-4 text-base ${isRead ? "tag-teal" : "tag-coral"}`}>
              <RubyText text={t(isRead ? "wtest.readTag" : "wtest.meanTag")} />
            </span>
            <span
              className="text-cocoa flex items-center gap-1.5 text-lg font-black tabular-nums"
              data-testid="wtest-count"
            >
              <EmojiPic ch="✨" className="text-base" />{" "}
              {t("check.count", { n: step, total: total * 2 })}
            </span>
          </div>

          <p
            className="text-ink text-center text-6xl leading-[1.8] font-black"
            data-testid="wtest-word"
          >
            {/* 読みの 段は ふりがなを 出さない（読みを 聞く 問題なので。academy の テストと 同じ） */}
            {isRead ? <span lang="ja">{word?.word}</span> : <RubyText text={word?.word ?? ""} />}
          </p>

          {phase.kind === "reading" && (
            <>
              <p className="text-center text-xl leading-relaxed font-extrabold">
                <RubyText text={t("wtest.readAsk")} />
              </p>
              <TimerBar
                key={`r-${index}`}
                seconds={READ_SECONDS}
                onEnd={() => endReading(false, phase.last)}
              />
              <ReadingInput
                key={`i-${index}`}
                onSubmit={submitReading}
                shakeKey={phase.shakeKey}
                accepts={(kana) => readingMatches(kana, q.reading)}
              />
              <p
                className={`text-center text-sm leading-loose font-bold ${phase.issue ? "text-[#9c2f3e]" : "text-cocoa"}`}
                data-testid="wtest-read-help"
                data-issue={phase.issue ?? ""}
                data-miss={phase.last ? "1" : "0"}
              >
                {phase.last && !phase.issue && <EmojiPic ch="❌" className="mr-1" />}
                <RubyText
                  text={
                    phase.issue === "kanji"
                      ? t("wtest.hasKanji")
                      : phase.issue === "latin"
                        ? t("wtest.hasLatin")
                        : t("wtest.readHow")
                  }
                />
              </p>
            </>
          )}

          {phase.kind !== "reading" && (
            <p
              className={`flex items-center justify-center gap-2 rounded-[var(--r-box)] px-3 pt-2 pb-1 text-center text-base leading-loose font-bold ${phase.readOk ? "bg-[#d9f3e4] text-[#14523a]" : "bg-[#ffe3e3] text-[#8a2433]"}`}
              data-testid="wtest-read-result"
              data-ok={phase.readOk}
            >
              {phase.readOk ? (
                <IconCheck className="h-5 w-5 shrink-0" />
              ) : (
                <EmojiPic ch="⏰" className="text-xl" />
              )}
              <RubyText
                text={phase.readOk ? t("wtest.readOk") : t("wtest.readTimeup", { a: q.reading })}
              />
            </p>
          )}

          {phase.kind !== "reading" && (
            <>
              <p className="text-center text-xl leading-relaxed font-extrabold">
                <RubyText text={t("wtest.meanAsk")} />
              </p>
              {phase.kind === "meaning" && (
                <TimerBar key={`m-${index}`} seconds={MEAN_SECONDS} onEnd={() => choose(null)} />
              )}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {q.choices.map((v) => {
                  const state =
                    phase.kind !== "explain"
                      ? ""
                      : v === q.id
                        ? "answer"
                        : v === phase.picked
                          ? "wrong"
                          : "rest";
                  // まだ: 白い 札。答えた あと: 正しい 物は 緑・まちがえて 選んだ 物は 赤（どちらも 白い 字）
                  const color =
                    state === "answer"
                      ? "btn btn-primary"
                      : state === "wrong"
                        ? "btn btn-coral"
                        : `pick-card ${state === "rest" ? "opacity-60" : ""}`;
                  return (
                    <button
                      key={v}
                      type="button"
                      className={`${color} min-h-16 items-center justify-between rounded-[1.6rem] px-5 py-2 text-lg`}
                      onClick={() => choose(v)}
                      aria-disabled={phase.kind === "explain"}
                      data-testid={`wtest-option-${v}`}
                      data-state={state}
                    >
                      <span className="flex-1 text-center leading-snug" lang="en">
                        {enOf(v)}
                      </span>
                      {state === "answer" && <IconCheck className="h-6 w-6 shrink-0" />}
                      {state === "wrong" && <IconClose className="h-5 w-5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {phase.kind === "explain" && (
            <div
              className={`pop flex flex-wrap items-center gap-3 rounded-[var(--r-card)] px-5 py-3 ${meanOk ? "bg-[#d9f3e4] text-[#14523a]" : "bg-[#ffe3e3] text-[#8a2433]"}`}
              data-testid="wtest-verdict"
              data-ok={meanOk}
            >
              <span
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-full border-4 border-white text-white ${meanOk ? "bg-[var(--c-green)]" : "bg-[var(--c-coral)]"}`}
              >
                {meanOk ? <IconCheck className="h-7 w-7" /> : <IconClose className="h-6 w-6" />}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-xl font-black">
                  <RubyText text={t(meanOk ? "hud.correct" : "hud.wrong")} />
                </span>
                <span className="text-base leading-loose font-bold">
                  <RubyText
                    text={
                      meanOk
                        ? t("wtest.okNext")
                        : phase.picked
                          ? t("wtest.wrongNext", { a: enOf(q.id) })
                          : t("wtest.meanTimeup", { a: enOf(q.id) })
                    }
                  />
                </span>
              </span>
              <button
                type="button"
                className="btn btn-primary min-w-32 pt-3 pb-2 text-xl"
                onClick={next}
                data-testid="wtest-next"
              >
                <RubyText text={t("hud.next")} />
                <BtnIcon name="next" end />
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function TestResult({
  spec,
  answers,
  onAgain,
  onList,
}: {
  spec: TestSpec;
  answers: WordTestAnswer[];
  onAgain: () => void;
  onList: () => void;
}) {
  const total = answers.length;
  const ok = countOk(answers);
  const score = scoreOf(answers);
  const retry = needsRetry(score);
  const all = ok.read + ok.mean === total * 2;
  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto"
      data-testid="wtest-result"
    >
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-4 pt-3 pb-10">
        <Header onBack={onList} title={spec.title} />
        <div
          className="glass-rainbow relative isolate flex flex-col items-center gap-3 overflow-hidden rounded-[var(--r-card)] px-5 pt-6 pb-7 text-center"
          data-score={score}
          data-read={ok.read}
          data-mean={ok.mean}
          data-retry={retry ? "1" : "0"}
        >
          {!retry && (
            <img
              src={`${BASE}img/ui/celebrate.webp`}
              alt=""
              className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto w-full max-w-[52rem]"
            />
          )}
          {/* 合格・不合格を はっきり 出す（必ず守るルール1。academy の 結果と 同じ） */}
          <p
            className={`pop flex items-center gap-2 rounded-full border-4 border-white px-8 pt-4 pb-2 text-3xl leading-snug font-black text-white shadow-[var(--lift-s)] ${retry ? "bg-[var(--c-coral)]" : "bg-[var(--c-green)]"}`}
            data-testid="wtest-pass"
          >
            <span className="-mt-1 grid h-10 w-10 place-items-center rounded-full bg-white">
              <EmojiPic ch={retry ? "❌" : "⭕"} className="text-xl" />
            </span>
            <RubyText text={t(retry ? "wtest.fail" : "wtest.pass")} />
          </p>
          <div className="flex items-center gap-4">
            <img
              src={`${BASE}img/nexmax/${retry ? "guide" : "cheer"}.webp`}
              alt=""
              className="bob h-36 w-36"
            />
            {/* 先生の 赤ペンの 点（100点は はなまる） */}
            <span
              className="pop relative grid h-40 w-40 rotate-[-6deg] place-items-center rounded-full border-[7px] border-[#e0697a] bg-white text-[#cf4a5e] shadow-[var(--lift)] outline-4 -outline-offset-[15px] outline-[#f6c9cf] outline-dotted"
              data-testid="wtest-score"
            >
              <span className="text-5xl leading-none font-black">
                <RubyText text={t("wtest.score", { n: score })} />
              </span>
              {all && (
                <span className="absolute -top-3 -right-3 text-5xl" aria-hidden>
                  <EmojiPic ch="💮" />
                </span>
              )}
            </span>
          </div>
          <p className="flex flex-wrap justify-center gap-2 [&>span]:rounded-full [&>span]:bg-[var(--paper-2)] [&>span]:px-4 [&>span]:pt-3.5 [&>span]:pb-1 [&>span]:text-lg [&>span]:leading-snug [&>span]:font-extrabold">
            <RubyText text={t("wtest.line", { n: PASS_SCORE })} />
            <RubyText text={t("wtest.readCount", { ok: ok.read, total })} />
            <RubyText text={t("wtest.meanCount", { ok: ok.mean, total })} />
          </p>
          <div
            className={`flex flex-col rounded-[var(--r-box)] px-7 pt-3 pb-2 ${retry ? "bg-[#ffe3e3] text-[#8a2433]" : "bg-[#d9f3e4] text-[#14523a]"}`}
            data-testid="wtest-message"
          >
            <p className="text-xl leading-loose font-extrabold">
              <RubyText
                text={
                  retry
                    ? `${t("wtest.toPass", { n: pointsToPass(score) })} ${t("wtest.retry")}`
                    : all
                      ? t("check.allOk")
                      : t("wtest.okNext")
                }
              />
            </p>
            <p className="text-base leading-loose font-bold">
              <RubyText
                text={t(retry ? "wtest.retryNext" : all ? "wtest.allNext" : "wtest.passNext")}
              />
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className={`btn ${retry ? "btn-primary" : "btn-sub"} min-w-44 pt-4 pb-2.5 text-xl leading-snug`}
              onClick={() => {
                playSfx("click");
                onList();
              }}
              data-testid="wtest-to-list"
            >
              <BtnIcon name="list" />
              <RubyText text={t("wtest.toList")} />
            </button>
            <button
              type="button"
              className={`btn ${retry ? "btn-sub" : "btn-primary"} min-w-44 pt-4 pb-2.5 text-xl leading-snug`}
              onClick={() => {
                playSfx("click");
                onAgain();
              }}
              data-testid="wtest-again"
            >
              <BtnIcon name="again" />
              <RubyText text={t("wtest.again")} />
            </button>
          </div>
        </div>

        {/* 答え合わせ（1語ごとに 読み・意味の ○×） */}
        <section
          className="glass flex flex-col gap-3 rounded-[var(--r-card)] p-5"
          data-testid="wtest-check"
        >
          <h2 className="text-ink text-xl font-black">
            <RubyText text={t("wtest.check")} />
          </h2>
          <ol className="flex flex-col gap-2">
            {answers.map((a, i) => {
              const w = wordById(a.id);
              const meanRight = a.picked === a.id;
              return (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--r-box)] bg-[#fffefa] px-3 py-2 shadow-[var(--lift-s)]"
                  data-testid={`wtest-row-${i}`}
                  data-read-ok={a.readOk}
                  data-mean-ok={meanRight}
                >
                  {w && <WordPicture word={w} size="sm" />}
                  <span className="text-ink min-w-32 text-2xl leading-[1.9] font-extrabold">
                    <RubyText text={w?.word ?? a.id} />
                  </span>
                  <span className="flex flex-1 flex-col gap-1">
                    <CheckLine
                      tag="wtest.readTag"
                      right={a.readOk}
                      yours={a.readOk ? null : (a.typed ?? t("wtest.noAnswer"))}
                      answer={readingOf(a.id) ?? ""}
                      lang="ja"
                    />
                    <CheckLine
                      tag="wtest.meanTag"
                      right={meanRight}
                      yours={meanRight ? null : a.picked ? enOf(a.picked) : t("wtest.noAnswer")}
                      answer={enOf(a.id)}
                      lang="en"
                    />
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </main>
  );
}

/** 答え合わせの 1行（読み か 意味）。 */
function CheckLine({
  tag,
  right,
  yours,
  answer,
  lang,
}: {
  tag: "wtest.readTag" | "wtest.meanTag";
  right: boolean;
  yours: string | null;
  answer: string;
  lang: "ja" | "en";
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 text-sm font-bold">
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-base font-black text-white ${right ? "bg-[var(--c-green)]" : "bg-[var(--c-coral)]"}`}
        aria-label={right ? t("hud.correct") : t("hud.wrong")}
      >
        {right ? "○" : "×"}
      </span>
      <span className={`tag px-2.5 text-xs ${tag === "wtest.readTag" ? "tag-teal" : ""}`}>
        <RubyText text={t(tag)} />
      </span>
      {yours !== null && (
        <span className="text-[#9c2f3e]">
          <RubyText text={t("wtest.yours")} />
          <span className="line-through" lang={lang}>
            {yours}
          </span>
        </span>
      )}
      <span className="text-[#136848]">
        <RubyText text={t("wtest.right")} />
        <span lang={lang}>{answer}</span>
      </span>
    </span>
  );
}
