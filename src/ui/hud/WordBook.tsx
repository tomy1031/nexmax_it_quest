import { useState } from "react";
import type { GrammarEntry, JlptLevel, WordEntry } from "@/content/schema";
import {
  type GrammarFilter,
  defaultGrammarFilter,
  selectGrammar,
  jlptBadgeColor,
  kindIcon,
} from "@/lib/grammar";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { wordById } from "@/lib/words";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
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
  fudosan: "place.fudosan",
  kenshin: "place.kenshin",
  yakusho: "place.yakusho",
  ginko: "place.ginko",
  hyakkin: "place.hyakkin",
  hanko: "place.hanko",
  gomi: "place.gomi",
  bosai: "place.bosai",
  yubin: "place.yubin",
  yubinkyoku: "place.yubinkyoku",
  kyoto: "place.kyoto",
  nara: "place.nara",
  hanami: "place.hanami",
  matsuri: "place.matsuri",
  jinja: "place.jinja",
  kobe: "place.kobe",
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
  fudosan: "🏘️",
  kenshin: "🩺",
  yakusho: "🏛️",
  ginko: "🏦",
  hyakkin: "🏪",
  hanko: "🔴",
  gomi: "♻️",
  bosai: "⛑️",
  yubin: "📮",
  yubinkyoku: "📦",
  kyoto: "⛩️",
  nara: "🦌",
  hanami: "🌸",
  matsuri: "🎆",
  jinja: "🎍",
  kobe: "⚓",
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
 * - 文法ノート: 文法表現を、みんなの日本語の 課・実際に 使われた 文・例文・音声つきで 確認できる。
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
          className="paper-card pop mx-auto flex w-full max-w-4xl flex-col gap-4 px-6 py-5"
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
              className="btn btn-sub"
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
      {/* 上の 段: 左は ことばノート / 文法ノート の 切りかえ、右は ことばの 絞り込み */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "words"}
            onClick={() => setTab("words")}
            data-testid="wordbook-tab-words"
            data-on={tab === "words"}
            className="pick-card items-center gap-2 rounded-full px-6 pt-2.5 pb-1.5 text-xl leading-snug"
          >
            <span aria-hidden>
              <EmojiPic ch="📖" />
            </span>
            <RubyText text={t("words.tabWords")} />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "grammar"}
            onClick={() => setTab("grammar")}
            data-testid="wordbook-tab-grammar"
            data-on={tab === "grammar"}
            className="pick-card items-center gap-2 rounded-full px-6 pt-2.5 pb-1.5 text-xl leading-snug"
          >
            <span aria-hidden>
              <EmojiPic ch="📝" />
            </span>
            <RubyText text={t("words.tabGrammar")} />
          </button>
        </div>
        {tab === "words" && (
          <div className="ml-auto flex flex-wrap gap-2">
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
        )}
      </div>

      {tab === "grammar" ? (
        <GrammarBook />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
            <h3 className="flex shrink-0 items-baseline gap-3 text-2xl leading-relaxed font-black">
              <RubyText text={t("words.title")} />
              <span className="text-cocoa text-base" data-testid="wordbook-count">
                <RubyText text={t("words.count", { n: list.length, star })} />
              </span>
            </h3>
            <p className="text-cocoa min-w-0 flex-1 text-right text-sm leading-loose font-bold">
              <RubyText text={t(list.length >= QUIZ_MIN ? "quiz.lead" : "quiz.need")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-12 shrink-0 px-5 text-lg"
              onClick={() => setQuiz(true)}
              disabled={list.length < QUIZ_MIN}
              data-testid="wordbook-quiz"
            >
              <EmojiPic ch="🎯" /> <RubyText text={t("quiz.start")} />
            </button>
          </div>

          {/* JLPT レベル ＆ カテゴリ（IT用語・ビジネス用語・日本の生活）絞り込み */}
          <div
            className="cream-box flex flex-wrap items-center gap-1 rounded-[var(--r-box)] px-2 py-2"
            data-testid="wordbook-meta-filters"
          >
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
            <span className="mx-1 h-6 w-0.5 rounded bg-[#e2d1b2]" aria-hidden />
            {(
              [
                ["all", t("word.allKinds"), ""],
                ["it", t("word.kind.it"), "💻"],
                ["work", t("word.kind.work"), "💼"],
                ["life", t("word.kind.life"), "🏠"],
              ] as const
            ).map(([k, label, icon]) => (
              <SmallChip
                key={k}
                icon={icon}
                active={kindFilter === k}
                onClick={() => setKindFilter(k)}
                label={label}
                testid={`wordbook-kind-${k}`}
              />
            ))}
          </div>

          {places.length > 0 && (
            <div className="flex flex-wrap gap-2" role="tablist" data-testid="wordbook-places">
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
              className="flex items-center gap-2 rounded-full bg-[#d6eef0] px-5 pt-2.5 pb-1 text-xl font-extrabold text-[#1a5560]"
              data-testid="wordbook-place-title"
              data-place={place}
            >
              <span aria-hidden>
                <EmojiPic ch={PLACE_ICON[place]} className="text-2xl" />
              </span>
              <RubyText text={t("place.found", { place: t(PLACE_LABEL[place]) })} />
            </p>
          )}

          <WeekLearned words={week} onOpen={setOpen} />

          {shown.length === 0 ? (
            <p className="text-cocoa font-bold" data-testid="wordbook-empty">
              <RubyText text={t("words.empty")} />
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {shown.map(({ word, note, place: wordPlace }) => (
                <li key={word.id}>
                  <button
                    type="button"
                    className="pick-card relative w-full items-center gap-3 rounded-[var(--r-box)] py-2 pr-3 pl-2 text-left"
                    onClick={() => setOpen(word.id)}
                    data-testid={`wordbook-row-${word.id}`}
                    data-place={wordPlace}
                  >
                    <WordPicture word={word} size="sm" />
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                      <span className="pt-1 text-2xl leading-[1.6] font-extrabold">
                        <RubyText text={word.word} />
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {word.jlpt && (
                          <span className={`tag ${jlptBadgeColor(word.jlpt)}`}>{word.jlpt}</span>
                        )}
                        <span title={t(`word.kind.${word.kind}` as UiKey)}>
                          <EmojiPic ch={kindIcon(word.kind)} className="text-2xl" />
                        </span>
                        {/* ぜんぶの ときは、出会った 場所の 札（場所の タブの ときは 出さない） */}
                        {place === "all" && (
                          <span className="tag tag-teal gap-1">
                            <EmojiPic ch={PLACE_ICON[wordPlace]} />
                            <RubyText text={t(PLACE_LABEL[wordPlace])} />
                          </span>
                        )}
                      </span>
                    </span>
                    {note.know !== undefined && (
                      <span className="shrink-0 text-3xl" data-testid={`wordbook-know-${word.id}`}>
                        <EmojiPic ch={note.know ? "😀" : "🤔"} />
                      </span>
                    )}
                    <span
                      className={`w-7 shrink-0 text-center text-2xl ${note.ok ? "text-[#e09a1c]" : "text-transparent"}`}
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

/** 選ぶ 欄の 右の 矢印。 */
const ARROW = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'><path d='M5 8l5 5 5-5' fill='none' stroke='#1a6b76' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/></svg>",
)}")`;

/** 教科書の課と JLPT は別の目安。新しい課を選ぶと、前の絞り込みを解除する。 */
const scopes = ["first", "second"] as const;
function GrammarBook() {
  const [filter, setFilter] = useState<GrammarFilter>(defaultGrammarFilter);
  const [showFilters, setShowFilters] = useState(false);
  const { matches, others } = selectGrammar(filter);
  const total = matches.length + others.length;

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="grammar-book">
      <div className="rounded-[var(--r-box)] bg-[#dcedf5] px-5 pt-3 pb-4">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <h3 className="text-2xl leading-loose font-black text-[#155994]">
            <RubyText text={t("grammar.title")} />
          </h3>
          <p className="text-cocoa hidden text-sm leading-loose font-bold sm:block">
            <RubyText text={t("grammar.lead")} />
          </p>
        </div>
        <div className="mt-1 flex flex-wrap items-end gap-2 text-sm font-extrabold">
          <label className="min-w-0 flex-1 basis-28 sm:basis-40">
            <RubyText text={t("grammar.select")} className="block leading-loose" />
            <select
              className="input h-12 w-full appearance-none pr-10 text-lg"
              style={{ background: `#fffefa ${ARROW} no-repeat right 0.8rem center / 1.4rem` }}
              data-testid="grammar-lesson"
              value={filter.scope}
              onChange={(event) => {
                const value = event.target.value;
                const scope =
                  value === "all" || value === "first" || value === "second" || value === "other"
                    ? value
                    : Number(value);
                setFilter({ ...defaultGrammarFilter, scope });
                setShowFilters(false);
              }}
            >
              <option value="all">{t("grammar.cat.all")}</option>
              {scopes.map((scope) => (
                <option key={scope} value={scope}>
                  {t(`grammar.${scope}`)}
                </option>
              ))}
              <option value="other">{t("grammar.otherOption")}</option>
              {scopes.map((scope, index) => (
                <optgroup key={scope} label={t(`grammar.${scope}`)}>
                  {Array.from({ length: 25 }, (_, i) => {
                    const n = index * 25 + i + 1;
                    return (
                      <option key={n} value={n}>
                        {t("grammar.byNumber", { n })}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="order-last min-w-0 flex-[2] basis-full sm:order-none sm:basis-44">
            <RubyText text={t("grammar.search")} className="block leading-loose" />
            <input
              type="search"
              className="input h-12 w-full text-lg"
              data-testid="grammar-search"
              placeholder={t("grammar.placeholder")}
              value={filter.query}
              onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            />
          </label>
          <button
            type="button"
            className="btn btn-sky min-h-12 rounded-full px-5 pt-1.5 text-base"
            data-testid="grammar-reset"
            onClick={() => {
              setFilter(defaultGrammarFilter);
              setShowFilters(false);
            }}
          >
            <RubyText text={t("grammar.reset")} />
          </button>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={showFilters}
        onClick={() => setShowFilters(!showFilters)}
        className="pick-card min-h-10 self-start rounded-full px-4 py-1 text-sm leading-loose sm:hidden"
        data-testid="grammar-toggle"
      >
        <span aria-hidden>{showFilters ? "− " : "+ "}</span>
        <RubyText text={t("grammar.filters")} />
        {filter.jlpt !== "all" && <span> / {filter.jlpt}</span>}
        {filter.category !== "all" && (
          <RubyText text={" / " + t(`grammar.cat.${filter.category}`)} />
        )}
      </button>
      <div className={`${showFilters ? "flex" : "hidden"} flex-col gap-2 sm:flex`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "N4", "N3"] as const).map((lv) => (
            <SmallChip
              key={lv}
              active={filter.jlpt === lv}
              onClick={() => setFilter({ ...filter, jlpt: lv })}
              label={lv === "all" ? t("word.allLevels") : lv}
              testid={`grammar-level-${lv}`}
            />
          ))}
          <span className="text-cocoa text-xs leading-loose font-bold">
            <RubyText text={t("grammar.levelHelp")} />
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "polite", "work", "condition", "action", "state"] as const).map((c) => (
            <SmallChip
              key={c}
              active={filter.category === c}
              onClick={() => setFilter({ ...filter, category: c })}
              label={t(`grammar.cat.${c}`)}
              testid={`grammar-cat-${c}`}
            />
          ))}
        </div>
      </div>
      <p
        role="status"
        className="text-cocoa text-sm leading-loose font-extrabold"
        data-testid="grammar-count"
      >
        {total ? (
          <span className="flex flex-wrap gap-x-4">
            {filter.scope !== "other" && (
              <RubyText text={t("grammar.matches", { n: matches.length })} />
            )}
            {others.length > 0 && <RubyText text={t("grammar.more", { n: others.length })} />}
          </span>
        ) : (
          <RubyText text={t("grammar.empty")} />
        )}
      </p>
      {matches.length > 0 && <GrammarCards items={matches} />}
      {others.length > 0 && (
        <section className="space-y-2" data-testid="grammar-references">
          <h4 className="rounded-full bg-[#795032] px-5 pt-1.5 text-base leading-loose font-black text-white">
            <RubyText text={t("grammar.more", { n: others.length })} />
          </h4>
          {typeof filter.scope === "number" && (
            <RubyText
              text={t("grammar.referenceLead")}
              className="block text-sm leading-loose font-bold"
            />
          )}
          <GrammarCards items={others} />
        </section>
      )}
    </div>
  );
}

function GrammarCards({ items }: { items: GrammarEntry[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((g) => (
        <li
          key={g.id}
          className="paper-card flex min-w-0 flex-col gap-2.5 px-5 pt-3 pb-4 [overflow-wrap:anywhere]"
          data-testid={`grammar-card-${g.id}`}
          data-lesson={g.minna}
          data-match={g.reference?.kind ?? "exact"}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-ink text-2xl leading-[1.8] font-black">
              <RubyText text={g.pattern} />
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {g.jlpt && <span className={`tag ${jlptBadgeColor(g.jlpt)}`}>{g.jlpt}</span>}
              <span className={`tag ${g.reference ? "bg-[#795032]" : "bg-[#155994]"}`}>
                <RubyText
                  text={
                    g.reference
                      ? t(`grammar.${g.reference.kind}`)
                      : t("grammar.lesson", { n: g.minna! })
                  }
                />
              </span>
            </div>
          </div>
          {g.reference && (
            <div className="rounded-[1.1rem] bg-[#fff0bd] px-4 pt-2 pb-1 text-sm leading-loose font-bold">
              {g.reference.kind === "unverified" ? (
                <RubyText text={t("grammar.unverifiedNote")} />
              ) : (
                <>
                  <RubyText
                    className="block font-black"
                    text={t("grammar.compare", {
                      lessons: g.reference.lessons
                        .map((n) => t("grammar.lesson", { n }))
                        .join(" / "),
                    })}
                  />
                  <RubyText text={g.reference.note} />
                </>
              )}
            </div>
          )}
          <div className="cream-box rounded-[1.1rem] px-4 pt-2 pb-2">
            <p className="text-ink text-lg leading-[1.9] font-bold">
              <RubyText text={g.easy} />
            </p>
            <p lang="en" className="text-cocoa text-sm font-extrabold">
              {g.en}
            </p>
          </div>
          <div className="flex flex-col gap-2 px-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1">
                  <span className="tag tag-teal">
                    <RubyText text={t("word.used")} />
                  </span>
                  <span className="tag bg-[#6e5648]">
                    <RubyText text={g.used.where} />
                  </span>
                </div>
                <p className="text-ink text-base leading-[1.95] font-bold">
                  <RubyText text={g.used.text} />
                </p>
              </div>
              <SpeakButton text={g.used.text} who="nexmax" variant="icon" />
            </div>
            <div className="flex items-start justify-between gap-2 border-t-2 border-dashed border-[#eadcc0] pt-2.5">
              <div className="min-w-0 flex-1">
                <span className="tag tag-green mb-1">
                  <RubyText text={t("word.example")} />
                </span>
                <p className="text-ink text-base leading-[1.95] font-bold">
                  <RubyText text={g.example} />
                </p>
              </div>
              <SpeakButton text={g.example} who="nexmax" variant="icon" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 今週 おぼえた ことば（数と 一覧。押すと その ことばの カード）。 */
function WeekLearned({ words, onOpen }: { words: WordEntry[]; onOpen: (id: string) => void }) {
  return (
    <section
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[var(--r-box)] bg-[#fff0bd] px-5 py-2"
      data-testid="wordbook-week"
      data-n={words.length}
    >
      <h4 className="flex items-center gap-2 text-lg font-extrabold">
        <span className="text-[#c47a14]" aria-hidden>
          ★
        </span>
        <RubyText text={t("words.week")} />
        <span className="tag tag-amber text-sm" data-testid="wordbook-week-count">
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
                className="pick-card items-center gap-2 py-1 pr-4 pl-1 text-lg leading-[1.7]"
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
      className="pick-card items-center rounded-full px-5 pt-2 pb-1 text-base leading-snug"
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
  icon = "",
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  testid: string;
  icon?: string;
}) {
  return (
    <button
      type="button"
      className="pick-card min-h-10 items-center gap-1 rounded-full px-2.5 pt-2 pb-1 text-sm leading-snug"
      onClick={onClick}
      aria-pressed={active}
      data-testid={testid}
    >
      {icon && <EmojiPic ch={icon} className="text-lg" />}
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
      data-on={active}
      className="pick-card items-center gap-1.5 rounded-full px-3.5 pt-2 pb-1 text-base leading-snug"
      onClick={onClick}
      aria-selected={active}
      data-testid={testid}
    >
      <span aria-hidden>
        <EmojiText text={icon} />
      </span>
      <RubyText text={label} />
      <span className="rounded-full bg-[#efe2c8] px-2 text-xs text-[#6e5648]">{n}</span>
    </button>
  );
}
