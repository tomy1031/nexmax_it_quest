import { useState } from "react";
import type { WordEntry } from "@/content/schema";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";
import { KnowButtons, WordHints, WordPicture } from "@/ui/hud/WordCard";
import { WordQuiz } from "@/ui/hud/WordQuiz";
import { QUIZ_MIN } from "@/lib/word-quiz";
import { PLACES, placeOfWord, type PlaceId } from "@/lib/word-places";
import { learnedThisWeek } from "@/lib/cheer";

/** 場所の タブ（ことばノートを 場所で 分ける。docs/design/04_ことばと読む補助.md §4-1）。 */
const PLACE_LABEL: Record<PlaceId, UiKey> = {
  town: "place.town",
  station: "place.station",
  office: "place.office",
  shokudo: "place.shokudo",
  izakaya: "place.izakaya",
  konbini: "place.konbini",
  supermarket: "place.supermarket",
  kusuri: "place.kusuri",
  yakusho: "place.yakusho",
  ginko: "place.ginko",
  other: "place.other",
};
const PLACE_ICON: Record<PlaceId, string> = {
  town: "🏠",
  station: "🚉",
  office: "🏢",
  shokudo: "🍱",
  izakaya: "🏮",
  konbini: "🏪",
  supermarket: "🛒",
  kusuri: "💊",
  yakusho: "🏛️",
  ginko: "🏦",
  other: "📒",
};

/**
 * ことばノート（メニューから 開く。docs/design/04_ことばと読む補助.md §4）。
 * 押して 調べた ことば・予告や チェックで 出た ことばが 自動で 入る。新しい 順。
 * 1つ 押すと、絵と 意味が 出て、「知って いる」「知らない」を 付けなおせる。
 * 上の タブで、出会った 場所（駅・会社・食堂・居酒屋・コンビニ など）ごとに 分けて 見られる。
 */
export function WordBook() {
  const notes = useGame((s) => s.words);
  const [filter, setFilter] = useState<"all" | "unknown" | "todo">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [quiz, setQuiz] = useState(false);
  const [place, setPlace] = useState<PlaceId | "all">("all");

  const list = Object.entries(notes)
    .map(([id, note]) => ({ word: wordById(id), note }))
    .filter((x): x is { word: WordEntry; note: (typeof notes)[string] } => Boolean(x.word))
    .sort((a, b) => b.note.at.localeCompare(a.note.at))
    .map((x) => ({ ...x, place: placeOfWord(x.word, x.note) }));
  const star = list.filter((x) => x.note.ok).length;
  // この 7日で ★が 付いた ことば（07 の G6。src/lib/cheer.ts）
  const week = learnedThisWeek(notes)
    .map((x) => wordById(x.id))
    .filter((w): w is WordEntry => Boolean(w));
  // 場所の タブ（ことばの ある 場所だけ）
  const placeCount = (p: PlaceId) => list.filter((x) => x.place === p).length;
  const places = PLACES.filter((p) => placeCount(p) > 0);
  const inPlace = place === "all" ? list : list.filter((x) => x.place === place);
  const shown =
    filter === "todo"
      ? inPlace.filter((x) => !x.note.ok)
      : filter === "unknown"
        ? inPlace.filter((x) => x.note.know === false)
        : inPlace;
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
          className="pop border-line bg-paper mx-auto flex w-full max-w-lg flex-col gap-3 rounded-[28px] border-2 p-5 shadow-[0_3px_0_var(--color-line-2)]"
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
              className="btn btn-ghost min-h-12 min-w-36 text-lg"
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
        <h3 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold">
          <span className="flex items-center gap-2">
            <span aria-hidden>📒</span>
            <RubyText text={t("words.title")} />
          </span>
          <span className="pill pill-cocoa px-3.5 py-1 text-base" data-testid="wordbook-count">
            <RubyText text={t("words.count", { n: list.length, star })} />
          </span>
        </h3>
        <div className="flex gap-2" role="group">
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

      {places.length > 0 && (
        <div
          className="soft-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2"
          role="tablist"
          data-testid="wordbook-places"
        >
          <PlaceTab
            active={place === "all"}
            onClick={() => setPlace("all")}
            icon="📚"
            label={t("place.all")}
            n={list.length}
            testid="wordbook-place-all"
          />
          {places.map((p) => (
            <PlaceTab
              key={p}
              active={place === p}
              onClick={() => setPlace(p)}
              icon={PLACE_ICON[p]}
              label={t(PLACE_LABEL[p])}
              n={placeCount(p)}
              testid={`wordbook-place-${p}`}
            />
          ))}
        </div>
      )}

      {place !== "all" && (
        <p
          className="border-teal-btn/40 bg-teal-soft text-teal-deep flex items-center gap-2 rounded-2xl border-2 px-4 py-1.5 text-lg font-extrabold"
          data-testid="wordbook-place-title"
          data-place={place}
        >
          <span aria-hidden>{PLACE_ICON[place]}</span>
          <RubyText text={t("place.found", { place: t(PLACE_LABEL[place]) })} />
        </p>
      )}

      <div className="cream-box flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <p className="text-lg leading-loose font-bold">
          <RubyText text={t(list.length >= QUIZ_MIN ? "quiz.lead" : "quiz.need")} />
        </p>
        <button
          type="button"
          className="btn btn-primary min-h-13 px-6 text-lg"
          onClick={() => setQuiz(true)}
          disabled={list.length < QUIZ_MIN}
          data-testid="wordbook-quiz"
        >
          🎯 <RubyText text={t("quiz.start")} />
        </button>
      </div>

      <WeekLearned words={week} onOpen={setOpen} />

      {shown.length === 0 ? (
        <p className="text-cocoa text-lg font-bold" data-testid="wordbook-empty">
          <RubyText text={t("words.empty")} />
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {shown.map(({ word, note, place: wordPlace }) => (
            <li key={word.id}>
              <button
                type="button"
                className="border-line bg-paper text-ink flex min-h-16 w-full items-center gap-3 rounded-[20px] border-2 px-3 py-1.5 text-left shadow-[0_3px_0_var(--color-line-2)] transition hover:-translate-y-0.5 hover:shadow-[0_5px_0_var(--color-line-2)]"
                onClick={() => setOpen(word.id)}
                data-testid={`wordbook-row-${word.id}`}
                data-place={wordPlace}
              >
                <WordPicture word={word} size="sm" />
                <span className="min-w-0 flex-1 text-[26px] leading-[1.9] font-extrabold break-keep">
                  <RubyText text={word.word} />
                </span>
                {/* ぜんぶの ときは、出会った 場所の 札（場所の タブの ときは 出さない） */}
                {place === "all" && (
                  <span className="pill pill-teal shrink-0 px-2.5 py-0.5 text-sm">
                    <span aria-hidden>{PLACE_ICON[wordPlace]}</span>
                    <RubyText text={t(PLACE_LABEL[wordPlace])} />
                  </span>
                )}
                {/* 「知って いる」「知らない」は 色と 字の 両方で */}
                {note.know !== undefined && (
                  <span
                    className={`pill shrink-0 px-2.5 py-0.5 text-sm ${note.know ? "pill-leaf" : "pill-amber"}`}
                    data-testid={`wordbook-know-${word.id}`}
                  >
                    <span aria-hidden>{note.know ? "😀" : "🤔"}</span>
                    <RubyText text={t(note.know ? "word.know" : "word.dontKnow")} />
                  </span>
                )}
                <span
                  className={`w-6 shrink-0 text-center text-2xl ${note.ok ? "text-amber-btn" : "text-transparent"}`}
                  aria-hidden={!note.ok}
                >
                  ★
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-cocoa text-base font-bold">
        <RubyText text={t("words.starHelp")} />
      </p>
    </div>
  );
}

/** 今週 おぼえた ことば（数と 一覧。押すと その ことばの カード）。 */
function WeekLearned({ words, onOpen }: { words: WordEntry[]; onOpen: (id: string) => void }) {
  return (
    <section
      className="border-amber-btn/35 bg-amber-soft flex flex-col gap-2 rounded-[20px] border-2 px-4 py-2.5"
      data-testid="wordbook-week"
      data-n={words.length}
    >
      <h4 className="flex items-center gap-2 text-lg font-extrabold">
        <span className="text-amber-btn" aria-hidden>
          ★
        </span>
        <RubyText text={t("words.week")} />
        <span className="pill pill-amber px-2.5 py-0.5 text-sm" data-testid="wordbook-week-count">
          {t("words.weekCount", { n: words.length })}
        </span>
      </h4>
      {words.length === 0 ? (
        <p className="text-amber-deep text-base leading-loose font-bold">
          <RubyText text={t("words.weekNone")} />
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {words.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                className="border-line bg-paper text-ink flex min-h-12 items-center gap-1.5 rounded-full border-2 py-0.5 pr-3.5 pl-1 text-lg leading-[1.9] font-extrabold break-keep shadow-[0_2px_0_var(--color-line-2)] transition hover:-translate-y-0.5"
                onClick={() => onOpen(w.id)}
                data-testid={`wordbook-week-${w.id}`}
              >
                <WordPicture word={w} size="sm" />
                <RubyText text={w.word} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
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
      className={`btn min-h-11 rounded-full px-4 py-1 text-base ${active ? "btn-teal" : "btn-ghost"}`}
      onClick={onClick}
      aria-pressed={active}
      data-testid={testid}
    >
      <RubyText text={label} />
    </button>
  );
}

/** 場所の タブ（絵・名前・ことばの 数）。 */
function PlaceTab({
  active,
  onClick,
  icon,
  label,
  n,
  testid,
}: {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: string;
  n: number;
  testid: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      className={`btn min-h-12 shrink-0 gap-1.5 rounded-2xl px-3.5 py-1 text-lg whitespace-nowrap ${active ? "btn-teal" : "btn-ghost"}`}
      onClick={onClick}
      aria-selected={active}
      data-testid={testid}
    >
      <span aria-hidden>{icon}</span>
      <RubyText text={label} />
      <span className="min-w-7 rounded-full bg-white/22 px-2 text-center text-sm text-white">
        {t("words.weekCount", { n })}
      </span>
    </button>
  );
}
