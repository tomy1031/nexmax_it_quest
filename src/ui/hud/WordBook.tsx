import { useState } from "react";
import type { WordEntry } from "@/content/schema";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";
import { KnowButtons, WordHints, WordPicture } from "@/ui/hud/WordCard";
import { WordQuiz } from "@/ui/hud/WordQuiz";
import { QUIZ_MIN } from "@/lib/word-quiz";

const KIND_LABEL: Record<WordEntry["kind"], UiKey> = {
  life: "words.kindLife",
  work: "words.kindWork",
  it: "words.kindIt",
};
const KIND_TONE: Record<WordEntry["kind"], string> = {
  life: "bg-[#2178b8]",
  work: "bg-[#b87320]",
  it: "bg-[#236b7e]",
};

/**
 * ことばノート（メニューから 開く。docs/design/04_ことばと読む補助.md §4）。
 * 押して 調べた ことば・予告や チェックで 出た ことばが 自動で 入る。新しい 順。
 * 1つ 押すと、絵と 意味が 出て、「知って いる」「知らない」を 付けなおせる。
 */
export function WordBook() {
  const notes = useGame((s) => s.words);
  const [filter, setFilter] = useState<"all" | "unknown" | "todo">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [quiz, setQuiz] = useState(false);

  const list = Object.entries(notes)
    .map(([id, note]) => ({ word: wordById(id), note }))
    .filter((x): x is { word: WordEntry; note: (typeof notes)[string] } => Boolean(x.word))
    .sort((a, b) => b.note.at.localeCompare(a.note.at));
  const star = list.filter((x) => x.note.ok).length;
  const shown =
    filter === "todo"
      ? list.filter((x) => !x.note.ok)
      : filter === "unknown"
        ? list.filter((x) => x.note.know === false)
        : list;
  const opened = open ? list.find((x) => x.word.id === open) : undefined;

  if (quiz) {
    return (
      <div data-testid="wordbook">
        <WordQuiz onClose={() => setQuiz(false)} />
      </div>
    );
  }

  // 1つ 開いて いる ときは、その ことばの 助けを 全部 出す（もどると 一覧）
  if (opened) {
    return (
      <div className="flex flex-col gap-3" data-testid="wordbook">
        <div
          className="cream-box pop mx-auto flex w-full max-w-lg flex-col gap-3 rounded-[24px] bg-white p-4"
          data-testid="wordbook-card"
          data-word={opened.word.id}
        >
          <WordHints word={opened.word} ok={opened.note.ok} />
          <KnowButtons
            know={opened.note.know}
            onMark={(know) => {
              useGame.getState().markWord(opened.word.id, know);
              setOpen(null);
            }}
          />
          <div className="flex justify-center">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setOpen(null)}
              data-testid="wordbook-back"
            >
              <RubyText text={t("hud.close")} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="wordbook">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-baseline gap-3 text-xl font-extrabold">
          <RubyText text={t("words.title")} />
          <span className="text-cocoa text-base" data-testid="wordbook-count">
            <RubyText text={t("words.count", { n: list.length, star })} />
          </span>
        </h3>
        <div className="flex gap-2">
          <Chip
            active={filter === "all"}
            onClick={() => setFilter("all")}
            label={t("words.filterAll")}
            testid="wordbook-filter-all"
          />
          <Chip
            active={filter === "unknown"}
            onClick={() => setFilter("unknown")}
            label={t("words.filterUnknown")}
            testid="wordbook-filter-unknown"
          />
          <Chip
            active={filter === "todo"}
            onClick={() => setFilter("todo")}
            label={t("words.filterTodo")}
            testid="wordbook-filter-todo"
          />
        </div>
      </div>

      <div className="cream-box flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <p className="text-base leading-loose font-bold">
          <RubyText text={t(list.length >= QUIZ_MIN ? "quiz.lead" : "quiz.need")} />
        </p>
        <button
          type="button"
          className="btn btn-primary min-h-12 px-6 text-lg"
          onClick={() => setQuiz(true)}
          disabled={list.length < QUIZ_MIN}
          data-testid="wordbook-quiz"
        >
          🎯 <RubyText text={t("quiz.start")} />
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="text-cocoa font-bold" data-testid="wordbook-empty">
          <RubyText text={t("words.empty")} />
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {shown.map(({ word, note }) => (
            <li key={word.id}>
              <button
                type="button"
                className="text-ink flex w-full items-center gap-3 rounded-2xl border-2 border-[#e6d4b3] bg-[#fffbf0] px-3 py-2 text-left hover:bg-[#f8efdc]"
                onClick={() => setOpen(word.id)}
                data-testid={`wordbook-row-${word.id}`}
              >
                <WordPicture word={word} size="sm" />
                <span className="min-w-0 flex-1 text-2xl leading-[1.9] font-extrabold">
                  <RubyText text={word.word} />
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white ${KIND_TONE[word.kind]}`}
                >
                  <RubyText text={t(KIND_LABEL[word.kind])} />
                </span>
                {note.know !== undefined && (
                  <span className="shrink-0 text-xl" data-testid={`wordbook-know-${word.id}`}>
                    {note.know ? "😀" : "🤔"}
                  </span>
                )}
                <span
                  className={`w-6 shrink-0 text-center text-xl ${note.ok ? "text-[#c47a14]" : "text-transparent"}`}
                  aria-hidden={!note.ok}
                >
                  ★
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("words.starHelp")} />
      </p>
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
  testid,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  testid: string;
}) {
  return (
    <button
      type="button"
      className={`rounded-full border-2 px-4 py-1 text-sm font-extrabold ${active ? "border-[#48362c] bg-[#6e5648] text-white" : "text-ink border-[#e6d4b3] bg-white"}`}
      onClick={onClick}
      aria-pressed={active}
      data-testid={testid}
    >
      <RubyText text={label} />
    </button>
  );
}
