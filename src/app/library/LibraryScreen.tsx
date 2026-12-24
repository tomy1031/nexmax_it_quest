import { useEffect, type ReactNode } from "react";
import { Link, useLocation, useRoute, useSearch } from "wouter";
import { LIBRARY_GAMES } from "@/app/library/games";
import { rememberBook } from "@/app/library/book-open";
import { LIBRARY_PATH, LIBRARY_SHELVES_PATH } from "@/app/library/paths";
import { DoneMark } from "@/app/library/parts";
import { playSfx } from "@/lib/audio";
import { LIBRARY, libraryBack, rememberLibraryBack, useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/** ゲームごとの アーケードきょう体の 絵。 */
const GAME_CABINET_ART: Record<string, string> = {
  "kuuki-yomi": "img/ui/lib-arcade-kuuki.webp",
  "waterfall-quest": "img/ui/lib-arcade-quest.webp",
};

/**
 * ネクストメイクライブラリの 入口（docs/design/11_ネクストメイクライブラリ.md）。
 * 本だなが 3つ（まんが・読みもの・ゲームコーナー）。まんがと 読みものは academy から 写した もの。
 * 表紙の 絵と 本だな・ゲームコーナーの かざりは nanobanana 3 で 作成（docs/gemini/ライブラリの見た目の相談.md）。
 * 読んだ・遊んだ の しるしは 端末に 残す（useLibrary）。設定が まだの 人も 開ける。
 */
export default function LibraryScreen() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const done = useLibrary((s) => s.done);
  const bookmark = useLibrary((s) => s.bookmark);
  // 3D の 図書館の 案内の 板から 開いた（/library/shelf）ときは、もどると 図書館の 中へ
  const [fromWorld] = useRoute(LIBRARY_SHELVES_PATH);
  const lowQuality = useSettings((s) => s.quality) === "low";
  useEffect(() => {
    rememberLibraryBack(new URLSearchParams(search).get("from"));
  }, [search]);

  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="library">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 px-4 pt-3 pb-10 md:px-6">
        {/* 上: もどる・題（虹の リボン）・どこの 本か */}
        <header className="relative flex min-h-[76px] flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="btn btn-ghost z-10 shrink-0 self-start px-4 py-2 text-sm md:self-center"
            onClick={() => {
              playSfx("click");
              navigate(fromWorld && !lowQuality ? LIBRARY_PATH : libraryBack());
            }}
            data-testid="library-back"
          >
            ← <RubyText text={t("library.back")} />
          </button>
          {/* せまい 画面では リボンを「もどる」の 下の 行に 置く（重ならない ように） */}
          <div className="pointer-events-none order-last flex w-full justify-center md:absolute md:inset-x-0 md:top-0 md:order-none md:w-auto">
            <div className="relative flex h-[76px] min-w-[300px] items-start justify-center px-12 sm:px-[72px]">
              <img
                src={`${BASE}img/ui/ribbon-rainbow.webp`}
                alt=""
                className="absolute inset-0 h-full w-full drop-shadow-[0_4px_8px_rgba(74,52,38,0.16)]"
              />
              <h1 className="text-ink relative mt-[13px] text-[17px] leading-tight font-black whitespace-nowrap sm:text-[20px]">
                📚 <RubyText text={t("library.title")} />
              </h1>
            </div>
          </div>
          <span className="glass z-10 hidden shrink-0 items-center rounded-full px-3.5 pt-2.5 pb-1 text-xs font-extrabold md:inline-flex">
            <RubyText text={t("library.from")} />
          </span>
        </header>

        {/* ネクマックスの ひとこと */}
        <div className="flex items-end gap-2">
          <img
            src={`${BASE}img/nexmax/book.webp`}
            alt=""
            className="bob h-20 w-20 shrink-0 drop-shadow-[0_6px_10px_rgba(74,52,38,0.2)]"
          />
          <p className="glass-rainbow text-ink mb-2 rounded-[22px] rounded-bl-md px-4 py-2.5 text-sm leading-relaxed font-extrabold sm:text-base">
            <RubyText text={t("library.welcome")} />
          </p>
        </div>

        {/* まんがの たな */}
        <Shelf
          icon="📖"
          label={t("library.shelf.manga")}
          count={LIBRARY.manga.length}
          tone="pink"
          props={
            <div className="pointer-events-none hidden items-end gap-2 sm:flex">
              <img
                src={`${BASE}img/ui/lib-bookend.webp`}
                alt=""
                className="h-12 w-auto drop-shadow-[0_3px_4px_rgba(74,52,38,0.18)]"
              />
              <img
                src={`${BASE}img/ui/lib-lamp.webp`}
                alt=""
                className="h-14 w-auto drop-shadow-[0_3px_6px_rgba(245,180,60,0.28)]"
              />
            </div>
          }
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {LIBRARY.manga.map((m) => {
              const read = done[`manga:${m.id}`];
              const reading = !read && (bookmark[m.id] ?? 0) > 0;
              return (
                <Link
                  key={m.id}
                  href={`/library/manga/${m.id}`}
                  className="group relative flex flex-col overflow-hidden rounded-[18px] border-[3px] border-white bg-[#fffdf8] shadow-[0_4px_0_#d8be96,0_10px_22px_rgba(74,52,38,0.18)] transition hover:-translate-y-1 hover:rotate-[-0.6deg]"
                  data-testid={`library-manga-${m.id}`}
                  onClick={(e) => {
                    playSfx("click");
                    // 本が たなから 出て 開く 動きの 出発点（MangaReader の BookOpen）
                    rememberBook(
                      m.id,
                      e.currentTarget.querySelector(`[data-testid="library-cover-${m.id}"]`),
                      `${BASE}library/covers/${m.id}.webp`,
                    );
                  }}
                >
                  {/* 本の 背（左の 色の 帯） */}
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 z-20 w-2.5 bg-[linear-gradient(180deg,#ff9ec4,#c88cf5)] shadow-[inset_-1px_0_0_rgba(255,255,255,0.45)]"
                  />
                  {/* 表紙の 絵（上 1/3 の 静かな 空に ふりがな付きの 題を 重ねる） */}
                  <div
                    className="relative aspect-[3/4] overflow-hidden bg-[#f8f0e4]"
                    data-testid={`library-cover-${m.id}`}
                  >
                    <img
                      src={`${BASE}library/covers/${m.id}.webp`}
                      alt=""
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 top-0 z-10 bg-[linear-gradient(180deg,rgba(255,253,248,0.95)_0%,rgba(255,253,248,0.88)_64%,rgba(255,253,248,0)_100%)] pt-3 pr-3 pb-7 pl-4 text-center">
                      <span className="text-ink block text-[15px] leading-snug font-black [overflow-wrap:anywhere] [word-break:keep-all] sm:text-[16px]">
                        <RubyText text={m.title} own={m.furigana} />
                      </span>
                    </div>
                    <span className="absolute right-2 bottom-2 z-10 rounded-full bg-[#47352b]/88 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
                      {t("library.panels", { n: m.panels })}
                    </span>
                    {read && (
                      <span className="absolute bottom-2 left-3.5 z-10">
                        <DoneMark label={t("library.read")} testId={`library-read-manga-${m.id}`} />
                      </span>
                    )}
                    {reading && (
                      <span className="absolute bottom-2 left-3.5 z-10 inline-flex items-center gap-0.5 rounded-full border-2 border-white bg-[#d97706] px-2.5 pt-2 pb-1 text-xs font-black text-white shadow">
                        🔖 <RubyText text={t("library.reading")} />
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </Shelf>

        {/* 読みものの たな */}
        <Shelf
          icon="📰"
          label={t("library.shelf.articles")}
          count={LIBRARY.articles.length}
          tone="sky"
          props={
            <div className="pointer-events-none hidden items-end gap-2 sm:flex">
              <img
                src={`${BASE}img/ui/lib-plant.webp`}
                alt=""
                className="h-14 w-auto drop-shadow-[0_3px_5px_rgba(74,52,38,0.16)]"
              />
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {LIBRARY.articles.map((a) => (
              <Link
                key={a.id}
                href={`/library/article/${a.id}`}
                className="group relative flex gap-3 overflow-hidden rounded-[18px] border-[3px] border-white bg-white p-2 shadow-[0_4px_0_#cfe3ef,0_8px_18px_rgba(38,95,140,0.13)] transition hover:-translate-y-0.5"
                data-testid={`library-article-${a.id}`}
                onClick={() => playSfx("click")}
              >
                <div className="relative h-[88px] w-[118px] shrink-0 overflow-hidden rounded-xl border border-[#e7dac5] bg-[#eef6fb]">
                  <img
                    src={`${BASE}library/covers/${a.id}.webp`}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 pr-1">
                  <span className="text-ink text-[15px] leading-snug font-black">
                    <RubyText text={a.title} own={a.furigana} />
                  </span>
                  {done[`article:${a.id}`] && (
                    <span>
                      <DoneMark label={t("library.read")} testId={`library-read-article-${a.id}`} />
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </Shelf>

        {/* ゲームコーナー（看板 ＋ のれん ＋ ゲーム機の 絵） */}
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="relative inline-flex items-center justify-center">
              <img
                src={`${BASE}img/ui/lib-game-sign.webp`}
                alt=""
                className="h-[62px] w-auto max-w-[330px] drop-shadow-[0_4px_8px_rgba(40,34,78,0.22)]"
              />
              <h2 className="absolute inset-0 flex items-center justify-center gap-1.5 px-6 pt-1 text-base font-black whitespace-nowrap text-white [&_rt]:text-white">
                <span aria-hidden>🎮</span>
                <RubyText text={t("library.shelf.games")} />
                <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-xs font-extrabold text-white">
                  {LIBRARY_GAMES.length}
                </span>
              </h2>
            </div>
            <img
              src={`${BASE}img/ui/lib-game-noren.webp`}
              alt=""
              className="pointer-events-none hidden h-[58px] w-auto drop-shadow-[0_3px_6px_rgba(74,52,38,0.16)] sm:block"
            />
          </div>
          <div className="rounded-[26px] border-[5px] border-[#b794d4] bg-[linear-gradient(180deg,#fdfaff,#f3ecff)] p-3.5 shadow-[inset_0_3px_0_rgba(255,255,255,0.85),0_6px_0_#8e6eb0,0_14px_26px_rgba(52,36,88,0.16)] md:p-4">
            <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {LIBRARY_GAMES.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/library/game/${g.id}`}
                    className="group flex items-center gap-3.5 rounded-[20px] border-[3px] border-white bg-[linear-gradient(135deg,#fffdf8,#f0f9ff)] p-3.5 shadow-[0_4px_0_#c6d8ef,0_8px_18px_rgba(38,76,120,0.14)] transition hover:-translate-y-0.5"
                    data-testid={`library-game-${g.id}`}
                    onClick={() => playSfx("click")}
                  >
                    <div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl border-2 border-[#eadbc4] bg-[linear-gradient(180deg,#fff9ef,#f6ead8)] p-1 shadow-inner">
                      {GAME_CABINET_ART[g.id] ? (
                        <img
                          src={`${BASE}${GAME_CABINET_ART[g.id]}`}
                          alt=""
                          className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(74,52,38,0.18)] transition group-hover:scale-105"
                        />
                      ) : (
                        <span aria-hidden className="text-4xl">
                          {g.icon}
                        </span>
                      )}
                    </div>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-ink text-base font-black">
                        <RubyText text={t(g.title)} />
                      </span>
                      <span className="text-cocoa text-sm leading-relaxed font-bold">
                        <RubyText text={t(g.desc)} />
                      </span>
                      {done[`game:${g.id}`] && (
                        <span>
                          <DoneMark label={t("library.played")} testId={`library-played-${g.id}`} />
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}

const SHELF_TONES = {
  pink: "from-[#ff9ec4] to-[#f472a8]",
  sky: "from-[#6ecbff] to-[#2687dc]",
  mint: "from-[#5ce0a8] to-[#22a36d]",
} as const;

/** 本だな 1つ（木の わくの 中に 本を 並べる。上の ふちに 図書館の 小物を 置く）。 */
function Shelf({
  icon,
  label,
  count,
  tone,
  props,
  children,
}: {
  icon: string;
  label: string;
  count: number;
  tone: keyof typeof SHELF_TONES;
  props?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-end justify-between gap-2">
        <h2 className="flex items-center gap-2 pb-0.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-white bg-gradient-to-b ${SHELF_TONES[tone]} px-4 pt-2.5 pb-1 text-base font-black text-white shadow-[0_3px_8px_rgba(74,52,38,0.18)] [&_rt]:text-white`}
          >
            <span aria-hidden>{icon}</span>
            <RubyText text={label} />
          </span>
          <span className="text-cocoa rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-extrabold shadow-xs">
            {count}
          </span>
        </h2>
        {props}
      </div>
      {/* 木の 本だな（はちみつ色の 木目・中の 明るい 地・下の 厚い 板） */}
      <div className="rounded-[26px] border-[5px] border-[#c49764] bg-[repeating-linear-gradient(180deg,rgba(196,151,100,0.05)_0px,rgba(196,151,100,0.05)_2px,transparent_2px,transparent_18px),linear-gradient(180deg,#fffaf0,#f8ebd3)] p-3.5 shadow-[inset_0_3px_0_rgba(255,255,255,0.85),0_6px_0_#9f7447,0_14px_26px_rgba(74,52,38,0.16)] md:p-4">
        {children}
      </div>
    </section>
  );
}

/** ゲームの 画面（/library/game/:id）。一覧に 無い id は 入口に もどす。開いたら「遊んだ」の しるしを 付ける。 */
export function LibraryGameScreen({ id }: { id: string }) {
  const game = LIBRARY_GAMES.find((g) => g.id === id);
  const markDone = useLibrary((s) => s.markDone);
  useEffect(() => {
    if (game) markDone(`game:${game.id}`);
  }, [game, markDone]);
  if (!game) return <LibraryScreen />;
  const Screen = game.screen;
  return <Screen />;
}
