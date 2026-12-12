import { useState } from "react";
import type { GrammarCategory, JlptLevel, WordEntry } from "@/content/schema";
import { GRAMMAR, jlptBadgeColor, kindBadgeColor, kindIcon } from "@/lib/grammar";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { wordById } from "@/lib/words";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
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
  byoin: "place.byoin",
  yakusho: "place.yakusho",
  ginko: "place.ginko",
  gomi: "place.gomi",
  bosai: "place.bosai",
  yubin: "place.yubin",
  kyoto: "place.kyoto",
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
  byoin: "🏥",
  yakusho: "🏛️",
  ginko: "🏦",
  gomi: "♻️",
  bosai: "⛑️",
  yubin: "📮",
  kyoto: "⛩️",
  other: "📒",
};

type LevelFilter = "all" | "N5" | "N4" | "N3" | "N2+";
type KindFilter = "all" | "it" | "work" | "life";

function matchLevel(level: JlptLevel | undefined, f: LevelFilter): boolean {
  if (f === "all") return true;
  if (!level) return false;
  if (f === "N2+") return level === "N2" || level === "N1";
  return level === f;
}

/**
 * ことばノート ＆ 文法ノート（メニューから 開く。docs/design/04_ことばと読む補助.md §4・tomy さん 2026-12-10）。
 * - ことばノート: 場所・JLPT レベル（N5〜N2+）・カテゴリ（IT用語／ビジネス用語／日本の生活）で 分けて 見られる。
 * - 文法ノート: N4 以上の 文法表現を、みんなの日本語の 課・実際に 使われた 文・例文・音声つきで 確認できる。
 */
export function WordBook() {
  const notes = useGame((s) => s.words);
  const [tab, setTab] = useState<"words" | "grammar">("words");
  const [filter, setFilter] = useState<"all" | "unknown" | "todo">("all");
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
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
  const shown = inPlace.filter((x) => {
    if (filter === "todo" && x.note.ok) return false;
    if (filter === "unknown" && x.note.know !== false) return false;
    if (!matchLevel(x.word.jlpt, levelFilter)) return false;
    if (kindFilter !== "all" && x.word.kind !== kindFilter) return false;
    return true;
  });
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
          className="cream-box pop mx-auto flex w-full max-w-lg flex-col gap-3 rounded-[26px] bg-white px-6 py-5"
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
      {/* 上部 モード切りかえ: ことばノート / 文法ノート（N4以上） */}
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "words"}
          onClick={() => setTab("words")}
          data-testid="wordbook-tab-words"
          className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 pt-2 pb-1 text-base leading-snug font-extrabold ${
            tab === "words"
              ? "border-[#146e48] bg-[#1f9b6c] text-white shadow-xs"
              : "text-ink border-[#e6d4b3] bg-white hover:bg-[#f8efdc]"
          }`}
        >
          <span aria-hidden>📖</span>
          <RubyText text={t("words.tabWords")} />
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "grammar"}
          onClick={() => setTab("grammar")}
          data-testid="wordbook-tab-grammar"
          className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 pt-2 pb-1 text-base leading-snug font-extrabold ${
            tab === "grammar"
              ? "border-[#155994] bg-[#1b74bc] text-white shadow-xs"
              : "text-ink border-[#e6d4b3] bg-white hover:bg-[#f8efdc]"
          }`}
        >
          <span aria-hidden>📝</span>
          <RubyText text={t("words.tabGrammar")} />
        </button>
      </div>

      {tab === "grammar" ? (
        <GrammarBook />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-baseline gap-3 text-xl font-extrabold">
              <RubyText text={t("words.title")} />
              <span className="text-cocoa text-base" data-testid="wordbook-count">
                <RubyText text={t("words.count", { n: list.length, star })} />
              </span>
            </h3>
            <div className="flex flex-wrap gap-2">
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

          {/* JLPT レベル ＆ カテゴリ（IT用語・ビジネス用語・日本の生活）絞り込み */}
          <div className="flex flex-wrap items-center gap-1.5" data-testid="wordbook-meta-filters">
            {(
              [
                ["all", t("word.allLevels")],
                ["N5", "N5"],
                ["N4", "N4"],
                ["N3", "N3"],
                ["N2+", t("word.levelN2Plus")],
              ] as const
            ).map(([lv, label]) => (
              <SmallChip
                key={lv}
                active={levelFilter === lv}
                onClick={() => setLevelFilter(lv)}
                label={label}
                testid={`wordbook-level-${lv}`}
              />
            ))}
            <span className="mx-1 h-4 w-px bg-[#e2d1b2]" aria-hidden />
            {(
              [
                ["all", t("word.allKinds")],
                ["it", `💻 ${t("word.kind.it")}`],
                ["work", `💼 ${t("word.kind.work")}`],
                ["life", `🏠 ${t("word.kind.life")}`],
              ] as const
            ).map(([k, label]) => (
              <SmallChip
                key={k}
                active={kindFilter === k}
                onClick={() => setKindFilter(k)}
                label={label}
                testid={`wordbook-kind-${k}`}
              />
            ))}
          </div>

          {places.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="tablist" data-testid="wordbook-places">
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
              className="flex items-center gap-2 rounded-2xl bg-[#235d6e] px-4 py-1.5 text-lg font-extrabold text-white"
              data-testid="wordbook-place-title"
              data-place={place}
            >
              <span aria-hidden>{PLACE_ICON[place]}</span>
              <RubyText text={t("place.found", { place: t(PLACE_LABEL[place]) })} />
            </p>
          )}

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

          <WeekLearned words={week} onOpen={setOpen} />

          {shown.length === 0 ? (
            <p className="text-cocoa font-bold" data-testid="wordbook-empty">
              <RubyText text={t("words.empty")} />
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {shown.map(({ word, note, place: wordPlace }) => (
                <li key={word.id}>
                  <button
                    type="button"
                    className="text-ink flex w-full items-center gap-3 rounded-2xl border-2 border-[#e6d4b3] bg-[#fffbf0] px-3 py-2 text-left hover:bg-[#f8efdc]"
                    onClick={() => setOpen(word.id)}
                    data-testid={`wordbook-row-${word.id}`}
                    data-place={wordPlace}
                  >
                    <WordPicture word={word} size="sm" />
                    <span className="min-w-0 flex-1 text-2xl leading-[1.9] font-extrabold">
                      <RubyText text={word.word} />
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {word.jlpt && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] leading-none font-black text-white ${jlptBadgeColor(word.jlpt)}`}
                        >
                          {word.jlpt}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs leading-none text-white ${kindBadgeColor(word.kind)}`}
                        title={t(`word.kind.${word.kind}` as UiKey)}
                      >
                        {kindIcon(word.kind)}
                      </span>
                    </span>
                    {/* ぜんぶの ときは、出会った 場所の 札（場所の タブの ときは 出さない） */}
                    {place === "all" && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#235d6e] px-2.5 pt-1.5 pb-0.5 text-xs leading-snug font-extrabold text-white">
                        <span aria-hidden>{PLACE_ICON[wordPlace]}</span>
                        <RubyText text={t(PLACE_LABEL[wordPlace])} />
                      </span>
                    )}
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
        </>
      )}
    </div>
  );
}

/** N4 以上の 文法ノート（みんなの日本語の 課・使われた 文・例文・音声つき）。 */
function GrammarBook() {
  const [jlpt, setJlpt] = useState<"all" | "N4" | "N3">("all");
  const [cat, setCat] = useState<"all" | GrammarCategory>("all");

  const items = GRAMMAR.filter((g) => {
    if (jlpt !== "all" && g.jlpt !== jlpt) return false;
    if (cat !== "all" && g.category !== cat) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-3" data-testid="grammar-book">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-baseline gap-3 text-xl font-extrabold">
          <RubyText text={t("grammar.title")} />
          <span className="text-cocoa text-base">
            <RubyText text={t("grammar.count", { n: items.length })} />
          </span>
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "N4", "N3"] as const).map((lv) => (
            <SmallChip
              key={lv}
              active={jlpt === lv}
              onClick={() => setJlpt(lv)}
              label={lv === "all" ? t("word.allLevels") : lv}
              testid={`grammar-level-${lv}`}
            />
          ))}
        </div>
      </div>

      <p className="text-cocoa text-sm leading-relaxed font-bold">
        <RubyText text={t("grammar.lead")} />
      </p>

      <div className="flex flex-wrap gap-1.5">
        {(["all", "polite", "work", "condition", "action", "state"] as const).map((c) => (
          <SmallChip
            key={c}
            active={cat === c}
            onClick={() => setCat(c)}
            label={t(`grammar.cat.${c}` as UiKey)}
            testid={`grammar-cat-${c}`}
          />
        ))}
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map((g) => (
          <li
            key={g.id}
            className="flex flex-col gap-2 rounded-2xl border-2 border-[#e6d4b3] bg-[#fffdf8] p-4 shadow-2xs"
            data-testid={`grammar-card-${g.id}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-ink text-xl leading-[1.8] font-black">
                <RubyText text={g.pattern} />
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs leading-none font-black text-white ${jlptBadgeColor(g.jlpt)}`}
                >
                  {g.jlpt}
                </span>
                {g.minna && (
                  <span className="inline-block rounded-full bg-[#5c463a] px-2.5 pt-2.5 pb-1 text-[11px] leading-snug font-extrabold text-white">
                    <RubyText text={t("word.minna", { n: g.minna })} />
                  </span>
                )}
              </div>
            </div>
            <div className="cream-box rounded-xl px-3 py-2">
              <p className="text-ink text-base leading-[1.9] font-bold">
                <RubyText text={g.easy} />
              </p>
              <p lang="en" className="text-cocoa text-xs font-extrabold">
                {g.en}
              </p>
            </div>
            <div className="flex flex-col gap-1.5 rounded-xl border border-[#efe2c8] bg-white px-3 py-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-1">
                    <span className="inline-block rounded-full bg-[#235d6e] px-2.5 pt-2.5 pb-0.5 text-[10px] leading-snug font-extrabold text-white">
                      <RubyText text={t("word.used")} />
                    </span>
                    <span className="inline-block rounded-full bg-[#6e5648] px-2.5 pt-2.5 pb-0.5 text-[10px] leading-snug font-extrabold text-white">
                      <RubyText text={g.used.where} />
                    </span>
                  </div>
                  <p className="text-ink text-sm leading-[1.95] font-bold">
                    <RubyText text={g.used.text} />
                  </p>
                </div>
                <SpeakButton text={g.used.text} who="nexmax" variant="icon" />
              </div>
              <div className="flex items-start justify-between gap-2 border-t border-[#f3e7d0] pt-1.5">
                <div className="min-w-0 flex-1">
                  <span className="mb-1 inline-block rounded-full bg-[#1f8a5e] px-2.5 pt-2.5 pb-0.5 text-[10px] leading-snug font-extrabold text-white">
                    <RubyText text={t("word.example")} />
                  </span>
                  <p className="text-ink text-sm leading-[1.95] font-bold">
                    <RubyText text={g.example} />
                  </p>
                </div>
                <SpeakButton text={g.example} who="nexmax" variant="icon" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 今週 おぼえた ことば（数と 一覧。押すと その ことばの カード）。 */
function WeekLearned({ words, onOpen }: { words: WordEntry[]; onOpen: (id: string) => void }) {
  return (
    <section
      className="flex flex-col gap-2 rounded-2xl border-2 border-[#f2d48a] bg-[#fff6dc] px-4 py-2.5"
      data-testid="wordbook-week"
      data-n={words.length}
    >
      <h4 className="flex items-center gap-2 text-lg font-extrabold">
        <span className="text-[#c47a14]" aria-hidden>
          ★
        </span>
        <RubyText text={t("words.week")} />
        <span
          className="rounded-full bg-[#b06d12] px-2.5 py-0.5 text-sm text-white"
          data-testid="wordbook-week-count"
        >
          {t("words.weekCount", { n: words.length })}
        </span>
      </h4>
      {words.length === 0 ? (
        <p className="text-cocoa text-sm leading-loose font-bold">
          <RubyText text={t("words.weekNone")} />
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {words.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                className="text-ink flex items-center gap-1.5 rounded-full border-2 border-[#e6d4b3] bg-white py-0.5 pr-3 pl-1 text-lg leading-[1.9] font-extrabold hover:bg-[#f8efdc]"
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
      className={`rounded-full border-2 px-4 pt-2 pb-1 text-sm leading-snug font-extrabold ${active ? "border-[#48362c] bg-[#6e5648] text-white" : "text-ink border-[#e6d4b3] bg-white"}`}
      onClick={onClick}
      aria-pressed={active}
      data-testid={testid}
    >
      <RubyText text={label} />
    </button>
  );
}

function SmallChip({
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
      className={`rounded-full border-2 px-3 pt-2.5 pb-1 text-xs leading-snug font-extrabold transition ${
        active
          ? "border-[#1b4a58] bg-[#235d6e] text-white"
          : "text-ink border-[#e6d4b3] bg-white hover:bg-[#f8efdc]"
      }`}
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
      className={`flex items-center gap-1.5 rounded-t-2xl rounded-b-md border-2 px-3 pt-2 pb-1 text-base leading-snug font-extrabold ${active ? "border-[#1b4a58] bg-[#235d6e] text-white" : "text-ink border-[#e6d4b3] bg-[#fffbf0] hover:bg-[#f8efdc]"}`}
      onClick={onClick}
      aria-selected={active}
      data-testid={testid}
    >
      <span aria-hidden>{icon}</span>
      <RubyText text={label} />
      <span
        className={`rounded-full px-1.5 text-xs ${active ? "bg-white/25 text-white" : "bg-[#efe2c8] text-[#6e5648]"}`}
      >
        {n}
      </span>
    </button>
  );
}
