import { useMemo, useState } from "react";
import { Redirect, useLocation } from "wouter";
import { useSetupComplete } from "@/app/use-setup";
import type { WordEntry, WordSet } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { FURIGANA } from "@/lib/furigana-index";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { kanaOf } from "@/lib/text/furigana";
import {
  buildWordTest,
  needsRetry,
  scoreOf,
  setWords,
  WORD_SETS,
  wordSetById,
  type WordTestQuestion,
} from "@/lib/word-sets";
import { useWordTests } from "@/lib/word-test-store";
import { wordById } from "@/lib/words";
import { GameIcon } from "@/ui/GameIcon";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { WordPicture } from "@/ui/hud/WordCard";
import { IconCheck, IconClose } from "@/ui/icons";

const BASE = import.meta.env.BASE_URL;

/** ことばの 読み（ひらがな。読み方の データから。空白は 取る）。 */
function readingOf(id: string): string | null {
  const w = wordById(id);
  return w ? (kanaOf(w.word, FURIGANA)?.replace(/\s/g, "") ?? null) : null;
}

/** 漢字の 入って いる ことばか（読み方の 列を 出すか）。 */
const HAS_KANJI = /[㐀-鿿]/;

/**
 * 単語 セット（1週に 20語）と 単語 テスト（docs/design/04_ことばと読む補助.md §12）。
 * - /words/:set … 20語の 一覧。先生が 授業で 配る（印刷できる）。英語を かくして、自分で 覚えたか 確かめられる。
 * - /words/:set/test … 単語 テスト（10問。読み方 5問 ＋ 意味 5問）。1問ずつ すぐ 答え合わせ。さいごに 点と ○×の 一覧。
 * ステージ選択の「単語 セット」から 開く。設定が まだの 人（先生の 印刷）も 開ける。
 */
export default function WordSetsScreen({ setId, test = false }: { setId: string; test?: boolean }) {
  const set = wordSetById(setId);
  if (!set) return <Redirect to="/words" />;
  return test ? <TestPage key={set.id} set={set} /> : <ListPage key={set.id} set={set} />;
}

/** 上の 所（もどる・虹の リボンの 題）。 */
function Header({ onBack, title }: { onBack: () => void; title: string }) {
  return (
    <header className="relative flex min-h-[76px] flex-wrap items-center justify-between gap-3 print:hidden">
      <button
        type="button"
        className="btn btn-ghost z-10 shrink-0 self-start px-4 py-2 text-sm md:self-center"
        onClick={() => {
          playSfx("click");
          onBack();
        }}
        data-testid="wset-back"
      >
        ← <RubyText text={t("wset.back")} />
      </button>
      <div className="pointer-events-none order-last flex w-full justify-center md:absolute md:inset-x-0 md:top-0 md:order-none md:w-auto">
        <div className="relative flex items-center justify-center">
          <img
            src={`${BASE}img/ui/ribbon-rainbow.webp`}
            alt=""
            className="h-[76px] w-auto max-w-[420px] drop-shadow-[0_4px_8px_rgba(74,52,38,0.16)]"
          />
          <h1 className="text-ink absolute top-[13px] text-[20px] leading-tight font-black whitespace-nowrap">
            📒 <RubyText text={title} />
          </h1>
        </div>
      </div>
      <span className="hidden w-24 md:block" aria-hidden />
    </header>
  );
}

// ── 20語の 一覧 ─────────────────────────────────────

function ListPage({ set }: { set: WordSet }) {
  const [, navigate] = useLocation();
  const setupOk = useSetupComplete();
  const words = useMemo(() => setWords(set, wordById), [set]);
  const stars = useGame((s) => s.words);
  const last = useWordTests((s) => s.last[set.id]);
  const [hideEn, setHideEn] = useState(false);
  const [shown, setShown] = useState<Record<string, true>>({});

  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto print:h-auto print:overflow-visible print:bg-white print:bg-none"
      data-testid="wset-list"
      data-set={set.id}
    >
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6 print:max-w-none print:gap-2 print:p-0">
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

        {/* ネクマックスの ひとこと */}
        <div className="flex items-end gap-2 print:hidden">
          <img
            src={`${BASE}img/nexmax/book.webp`}
            alt=""
            className="bob h-20 w-20 shrink-0 drop-shadow-[0_6px_10px_rgba(74,52,38,0.2)]"
          />
          <p className="glass-rainbow text-ink mb-2 rounded-[22px] rounded-bl-md px-4 py-2.5 text-sm leading-relaxed font-extrabold sm:text-base">
            <RubyText text={t("wset.lead")} />
          </p>
        </div>

        {/* 週の タブ */}
        <div className="flex flex-wrap gap-3 print:hidden" role="tablist">
          {WORD_SETS.map((s) => {
            const on = s.id === set.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={`flex flex-col items-start gap-0.5 rounded-[22px] border-[3px] px-4 pt-2 pb-1.5 text-left transition ${on ? "border-[#e25884] bg-white shadow-[0_4px_0_#e9b3c8]" : "border-[#e6d4b3] bg-[#fffbf0]/90 hover:-translate-y-0.5"}`}
                onClick={() => {
                  playSfx("click");
                  navigate(`/words/${s.id}`);
                }}
                data-testid={`wset-tab-${s.id}`}
              >
                <span className="text-ink text-lg leading-snug font-black">
                  <RubyText text={t("wset.setName", { label: s.label, title: s.title })} />
                </span>
                <span className="text-cocoa text-xs leading-snug font-bold">
                  <RubyText text={t("wset.case", { case: s.case, n: s.words.length })} />
                </span>
              </button>
            );
          })}
        </div>

        {/* 道具: 英語を かくす・印刷・テスト */}
        <div className="glass flex flex-wrap items-center gap-3 rounded-[24px] px-4 py-3 print:hidden">
          <button
            type="button"
            className={`btn ${hideEn ? "btn-sky" : "btn-ghost"} px-4 py-2 text-base`}
            aria-pressed={hideEn}
            onClick={() => {
              playSfx("click");
              setHideEn((v) => !v);
              setShown({});
            }}
            data-testid="wset-hide-en"
          >
            <span aria-hidden>{hideEn ? "🙈" : "👀"}</span>
            <RubyText text={t(hideEn ? "wset.showEn" : "wset.hideEn")} />
          </button>
          <button
            type="button"
            className="btn btn-ghost px-4 py-2 text-base"
            onClick={() => {
              playSfx("click");
              window.print();
            }}
            data-testid="wset-print"
          >
            <span aria-hidden>🖨️</span>
            <RubyText text={t("wset.print")} />
          </button>
          <span className="flex-1" />
          {last && (
            <span
              className="text-ink rounded-full border-2 border-[#e6d4b3] bg-white px-3 pt-1.5 pb-1 text-sm font-extrabold"
              data-testid="wset-last"
            >
              <RubyText text={t("wset.last", { n: last.score })} />
            </span>
          )}
          <button
            type="button"
            className="btn btn-primary px-5 py-2.5 text-lg"
            onClick={() => {
              playSfx("click");
              navigate(`/words/${set.id}/test`);
            }}
            data-testid="wset-test-open"
          >
            <GameIcon name="trophy" className="h-5 w-5" />
            <span className="flex flex-col items-start leading-tight">
              <RubyText text={t("wset.test", { n: set.test })} />
              <span className="text-xs font-bold opacity-90">
                <RubyText text={t("wset.testLead")} />
              </span>
            </span>
          </button>
        </div>
        {hideEn && (
          <p className="text-cocoa -mt-2 text-sm font-bold print:hidden">
            <RubyText text={t("wset.tapEn")} />
          </p>
        )}

        {/* 20語（広い 画面と 印刷は 2列） */}
        <ol
          className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 print:grid-cols-2 print:gap-x-4 print:gap-y-1"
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
      </div>
    </main>
  );
}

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
      className="flex items-center gap-3 rounded-[20px] border-2 border-[#e6d4b3] bg-[#fffdf7] px-3 py-2 shadow-[0_3px_0_#ead9bb] print:break-inside-avoid print:gap-2 print:rounded-lg print:border print:bg-white print:px-2 print:py-1 print:shadow-none"
      data-testid={`wset-word-${word.id}`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#5c463a] text-sm font-black text-white print:h-6 print:w-6 print:border print:border-[#4a3426] print:bg-transparent print:text-xs print:text-[#4a3426]">
        {n}
      </span>
      <span className="print:hidden">
        <WordPicture word={word} size="sm" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-ink flex items-center gap-1.5 text-2xl leading-[1.9] font-extrabold print:text-base print:leading-[1.8]">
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
          <span className="text-cocoa text-sm leading-snug font-bold print:text-[10px] print:whitespace-nowrap">
            {kana}
          </span>
        )}
      </span>
      <span className="flex w-[38%] shrink-0 justify-end text-right print:w-[36%]">
        {hideEn ? (
          <button
            type="button"
            className="rounded-full border-2 border-dashed border-[#c9b08a] bg-white px-4 py-1 text-lg font-black text-[#8a6a48] hover:bg-[#fff6e2] print:invisible"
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
            className="text-ink text-sm leading-snug font-bold print:text-[11px]"
            data-testid={`wset-en-${word.id}`}
          >
            {word.en}
          </span>
        )}
      </span>
      <span className="print:hidden">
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

interface Answered {
  q: WordTestQuestion;
  picked: string;
}

/** 選んだ もの・正しい ものを 画面に 出す 文（read は 読み、mean は 英語）。 */
function optionText(q: WordTestQuestion, value: string): string {
  return q.type === "read" ? value : (wordById(value)?.en ?? value);
}

function TestPage({ set }: { set: WordSet }) {
  const [round, setRound] = useState(0);
  return <TestRound key={round} set={set} onAgain={() => setRound((n) => n + 1)} />;
}

function TestRound({ set, onAgain }: { set: WordSet; onAgain: () => void }) {
  const [, navigate] = useLocation();
  // 開いた ときに 1度だけ 作る（「もう 一度」で 作り直す）
  const questions = useMemo(() => buildWordTest(set, readingOf), [set]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answered[]>([]);
  const total = questions.length;
  const q = questions[index];
  const toList = () => navigate(`/words/${set.id}`);

  if (!q) return <TestResult set={set} answers={answers} onAgain={onAgain} onList={toList} />;

  const word = wordById(q.id);
  const answered = picked !== null;
  const ok = picked === q.answer;

  const choose = (value: string) => {
    if (answered) return;
    setPicked(value);
    const right = value === q.answer;
    // 先生の 画面へ（ステージの 外なので 置き場を 書く）
    logAnswer({
      kind: "word",
      itemId: `wtest:${set.id}:${q.type}:${q.id}`,
      label: word?.word ?? q.id,
      answer: optionText(q, value),
      result: right ? "ok" : "ng",
      where: { stageId: "words", sectionId: `test-${set.id}` },
    });
    // 正解は ことばノートに ★、まちがいは ことばノートに 入れる（今日の 5問に 出る）
    if (right) useGame.getState().passWord(q.id);
    else useGame.getState().noteWord(q.id);
    playSfx(right ? "ok" : "ng");
  };

  const next = () => {
    const done = [...answers, { q, picked: picked! }];
    setAnswers(done);
    setPicked(null);
    if (index + 1 >= total) {
      const okN = done.filter((a) => a.picked === a.q.answer).length;
      const score = scoreOf(okN, total);
      useWordTests.getState().record(set.id, score);
      logAnswer({
        kind: "word",
        itemId: `free:wtest:${set.id}:score`,
        label: t("wset.test", { n: set.test }),
        answer: t("wtest.score", { n: score }),
        result: needsRetry(score) ? "ng" : "ok",
        where: { stageId: "words", sectionId: `test-${set.id}` },
      });
    }
    setIndex((i) => i + 1);
  };

  const stateOf = (v: string) =>
    !answered ? "" : v === q.answer ? "answer" : v === picked ? "wrong" : "rest";
  const isRead = q.type === "read";

  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="wtest">
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-4 pt-3 pb-10">
        <Header onBack={toList} title={t("wset.test", { n: set.test })} />
        <div
          className="glass-rainbow flex flex-col gap-3 rounded-[30px] p-5"
          data-testid="wtest-q"
          data-type={q.type}
          data-answer={q.answer}
          data-word={q.id}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`rounded-full px-3.5 pt-3 pb-1 text-sm leading-tight font-extrabold text-white ${isRead ? "bg-[#2d6fb0]" : "bg-[#b0487a]"}`}
            >
              <RubyText text={t(isRead ? "wtest.readTag" : "wtest.meanTag")} />
            </span>
            <span
              className="text-ink rounded-full border border-[#e3d1b2] bg-[#fff6e2] px-3 py-0.5 text-sm font-extrabold"
              data-testid="wtest-count"
            >
              ✨ {t("check.count", { n: index + 1, total })}
            </span>
          </div>
          {/* 進み具合の バー */}
          <div
            className="h-2.5 w-full overflow-hidden rounded-full border border-[#e3d1b2] bg-[#f7efe0]"
            aria-hidden
          >
            <div
              className="h-full rounded-full bg-[linear-gradient(90deg,#36c78d,#39a8f0,#c88cf5)] transition-all duration-300"
              style={{ width: `${Math.round(((index + (answered ? 1 : 0)) / total) * 100)}%` }}
            />
          </div>

          <p className="text-center text-lg font-extrabold">
            <RubyText text={t(isRead ? "wtest.readAsk" : "wtest.meanAsk")} />
          </p>
          <p
            className="text-ink text-center text-5xl leading-[1.8] font-extrabold"
            data-testid="wtest-word"
          >
            {/* 読み方の 問題は、答えるまで ふりがなを 出さない（読み方を 聞く 問題なので） */}
            {isRead && !answered ? (
              <span lang="ja">{word?.word}</span>
            ) : (
              <RubyText text={word?.word ?? ""} />
            )}
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {q.options.map((v) => {
              const state = stateOf(v);
              const color =
                state === "answer"
                  ? "border-[#18825a] bg-[#1f9b6c] text-white shadow-[0_4px_0_#136848]"
                  : state === "wrong"
                    ? "border-[#b83a4b] bg-[#d94f61] text-white shadow-[0_4px_0_#9c2f3e]"
                    : state === "rest"
                      ? "btn-ghost opacity-80"
                      : "btn-ghost";
              return (
                <button
                  key={v}
                  type="button"
                  className={`btn ${color} justify-between px-4 pt-3 pb-2 ${isRead ? "text-2xl" : "text-lg"}`}
                  onClick={() => choose(v)}
                  aria-disabled={answered}
                  data-testid={`wtest-option-${v}`}
                  data-state={state}
                >
                  <span className="flex-1 text-center leading-snug" lang={isRead ? "ja" : "en"}>
                    {optionText(q, v)}
                  </span>
                  {state === "answer" && <IconCheck className="h-6 w-6 shrink-0" />}
                  {state === "wrong" && <IconClose className="h-5 w-5 shrink-0" />}
                </button>
              );
            })}
          </div>

          {answered && (
            <div
              className={`pop flex items-center gap-3 rounded-[22px] border-4 px-4 py-2 ${ok ? "border-[#23a86b] bg-[#ecfdf3] text-[#115235]" : "border-[#e25868] bg-[#fff2f2] text-[#7a1e28]"}`}
              data-testid="wtest-verdict"
              data-ok={ok}
            >
              <span
                className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white ${ok ? "bg-[#1f9b6c]" : "bg-[#d94f61]"}`}
              >
                {ok ? <IconCheck className="h-7 w-7" /> : <IconClose className="h-6 w-6" />}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-lg font-extrabold">
                  <RubyText text={t(ok ? "hud.correct" : "hud.wrong")} />
                </span>
                <span className="text-base leading-loose font-bold">
                  <RubyText
                    text={
                      ok ? t("wtest.okNext") : t("wtest.wrongNext", { a: optionText(q, q.answer) })
                    }
                  />
                </span>
              </span>
              <button
                type="button"
                className="btn btn-primary min-w-32 py-2 text-xl"
                onClick={next}
                data-testid="wtest-next"
              >
                <RubyText text={t("hud.next")} /> ▶
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function TestResult({
  set,
  answers,
  onAgain,
  onList,
}: {
  set: WordSet;
  answers: Answered[];
  onAgain: () => void;
  onList: () => void;
}) {
  const total = answers.length;
  const okN = answers.filter((a) => a.picked === a.q.answer).length;
  const score = scoreOf(okN, total);
  const retry = needsRetry(score);
  const all = okN === total;
  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto"
      data-testid="wtest-result"
    >
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-4 pt-3 pb-10">
        <Header onBack={onList} title={t("wset.test", { n: set.test })} />
        <div
          className="glass-rainbow flex flex-col items-center gap-3 rounded-[30px] p-5 text-center"
          data-score={score}
          data-ok={okN}
          data-retry={retry ? "1" : "0"}
        >
          <div className="flex items-center gap-4">
            <img
              src={`${BASE}img/nexmax/${retry ? "guide" : "cheer"}.webp`}
              alt=""
              className="bob h-24 w-24"
            />
            {/* 先生の 赤ペンの 点（100点は はなまる） */}
            <span
              className="pop relative grid h-32 w-32 rotate-[-8deg] place-items-center rounded-full border-[5px] border-[#d94f61] bg-white text-[#d94f61] shadow-[0_6px_14px_rgba(217,79,97,0.25)]"
              data-testid="wtest-score"
            >
              <span className="text-4xl leading-none font-black">
                <RubyText text={t("wtest.score", { n: score })} />
              </span>
              {all && (
                <span className="absolute -top-3 -right-3 text-5xl" aria-hidden>
                  💮
                </span>
              )}
            </span>
          </div>
          <p className="text-2xl font-extrabold">
            <RubyText text={t("check.result", { ok: okN, total })} />
          </p>
          <div
            className={`flex flex-col gap-1 rounded-[22px] border-4 px-5 py-2.5 ${retry ? "border-[#e25868] bg-[#fff2f2] text-[#7a1e28]" : "border-[#23a86b] bg-[#ecfdf3] text-[#115235]"}`}
            data-testid="wtest-message"
          >
            <p className="text-xl leading-loose font-extrabold">
              <RubyText text={t(retry ? "wtest.retry" : all ? "check.allOk" : "wtest.pass")} />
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
              className={`btn ${retry ? "btn-primary" : "btn-sub"} min-w-44 py-3 text-xl`}
              onClick={() => {
                playSfx("click");
                onList();
              }}
              data-testid="wtest-to-list"
            >
              <RubyText text={t("wtest.toList")} />
            </button>
            <button
              type="button"
              className={`btn ${retry ? "btn-sub" : "btn-primary"} min-w-44 py-3 text-xl`}
              onClick={() => {
                playSfx("click");
                onAgain();
              }}
              data-testid="wtest-again"
            >
              <RubyText text={t("wtest.again")} />
            </button>
          </div>
        </div>

        {/* 答え合わせ（○×） */}
        <section className="glass flex flex-col gap-2 rounded-[26px] p-4" data-testid="wtest-check">
          <h2 className="text-ink text-lg font-black">
            <RubyText text={t("wtest.check")} />
          </h2>
          <ol className="flex flex-col gap-1.5">
            {answers.map(({ q, picked }, i) => {
              const right = picked === q.answer;
              const w = wordById(q.id);
              return (
                <li
                  key={`${q.type}-${q.id}`}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-2 px-3 py-1.5 ${right ? "border-[#bfe8d2] bg-[#f3fcf7]" : "border-[#f3c2c8] bg-[#fff6f6]"}`}
                  data-testid={`wtest-row-${i}`}
                  data-ok={right}
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl font-black text-white ${right ? "bg-[#1f9b6c]" : "bg-[#d94f61]"}`}
                    aria-label={right ? t("hud.correct") : t("hud.wrong")}
                  >
                    {right ? "○" : "×"}
                  </span>
                  <span
                    className={`rounded-full px-2 pt-2 pb-0.5 text-[11px] leading-tight font-extrabold text-white ${q.type === "read" ? "bg-[#2d6fb0]" : "bg-[#b0487a]"}`}
                  >
                    <RubyText text={t(q.type === "read" ? "wtest.readTag" : "wtest.meanTag")} />
                  </span>
                  <span className="text-ink min-w-24 text-xl leading-[1.9] font-extrabold">
                    <RubyText text={w?.word ?? q.id} />
                  </span>
                  <span className="flex flex-1 flex-wrap items-center justify-end gap-x-3 text-sm font-bold">
                    {!right && (
                      <span className="text-[#9c2f3e]">
                        <RubyText text={t("wtest.yours")} />
                        <span className="line-through" lang={q.type === "read" ? "ja" : "en"}>
                          {optionText(q, picked)}
                        </span>
                      </span>
                    )}
                    <span className="text-[#136848]">
                      <RubyText text={t("wtest.right")} />
                      <span lang={q.type === "read" ? "ja" : "en"}>{optionText(q, q.answer)}</span>
                    </span>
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
