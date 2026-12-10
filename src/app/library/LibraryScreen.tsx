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

/** 本の 表紙の 色（うすい 色。字は こい 色の まま 読める）。 */
const BOOK_COVERS = [
  "linear-gradient(160deg,#ffe3ee,#ffd0e4)",
  "linear-gradient(160deg,#e2f1ff,#cfe6ff)",
  "linear-gradient(160deg,#e4f8ea,#cdf0da)",
  "linear-gradient(160deg,#fff3d6,#ffe6b0)",
] as const;

/**
 * ネクストメイクライブラリの 入口（docs/design/11_ネクストメイクライブラリ.md）。
 * 本だなが 3つ（まんが・読みもの・ゲームコーナー）。まんがと 読みものは academy から 写した もの。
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
            <div className="relative flex items-center justify-center">
              <img
                src={`${BASE}img/ui/ribbon-rainbow.webp`}
                alt=""
                className="h-[76px] w-auto max-w-[420px] drop-shadow-[0_4px_8px_rgba(74,52,38,0.16)]"
              />
              <h1 className="text-ink absolute top-[13px] text-[20px] leading-tight font-black whitespace-nowrap">
                📚 <RubyText text={t("library.title")} />
              </h1>
            </div>
          </div>
          <span className="glass z-10 hidden shrink-0 items-center rounded-full px-3.5 pt-2 pb-1 text-xs font-extrabold md:inline-flex">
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
        <Shelf icon="📖" label={t("library.shelf.manga")} count={LIBRARY.manga.length} tone="pink">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {LIBRARY.manga.map((m, i) => {
              const read = done[`manga:${m.id}`];
              const reading = !read && (bookmark[m.id] ?? 0) > 0;
              return (
                <Link
                  key={m.id}
                  href={`/library/manga/${m.id}`}
                  className="group relative flex flex-col overflow-hidden rounded-[18px] border-[3px] border-white bg-white shadow-[0_4px_0_#e2cfa9,0_10px_22px_rgba(74,52,38,0.16)] transition hover:-translate-y-1 hover:rotate-[-0.6deg]"
                  data-testid={`library-manga-${m.id}`}
                  onClick={(e) => {
                    playSfx("click");
                    // 本が たなから 出て 開く 動きの 出発点（MangaReader の BookOpen）
                    rememberBook(
                      m.id,
                      e.currentTarget.querySelector(`[data-testid="library-cover-${m.id}"]`),
                      BOOK_COVERS[i % BOOK_COVERS.length]!,
                    );
                  }}
                >
                  {/* 本の 背（左の 色の 帯） */}
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 z-10 w-2.5 bg-[linear-gradient(180deg,#ff9ec4,#c88cf5)]"
                  />
                  {/* 表紙は 題だけ（表紙の 絵は あとで 作る。まんがの コマを 切って 貼らない。docs/constraints.md 2026-12-11） */}
                  <div
                    className="relative flex aspect-[3/4] flex-col items-center justify-center gap-3 overflow-hidden px-5 pt-6 pb-9 text-center"
                    style={{ background: BOOK_COVERS[i % BOOK_COVERS.length] }}
                    data-testid={`library-cover-${m.id}`}
                  >
                    <span aria-hidden className="text-3xl">
                      📖
                    </span>
                    <span className="text-ink text-[17px] leading-relaxed font-black [overflow-wrap:anywhere] [word-break:keep-all]">
                      <RubyText text={m.title} own={m.furigana} />
                    </span>
                    <span className="absolute right-2 bottom-2 rounded-full bg-[#47352b]/85 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                      {t("library.panels", { n: m.panels })}
                    </span>
                    {read && (
                      <span className="absolute top-2 right-2">
                        <DoneMark label={t("library.read")} testId={`library-read-manga-${m.id}`} />
                      </span>
                    )}
                    {reading && (
                      <span className="absolute top-2 right-2 rounded-full border-2 border-white bg-[#f5a524] px-2.5 pt-1 pb-0.5 text-xs font-black text-white shadow">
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
                <div className="relative h-[86px] w-[112px] shrink-0 overflow-hidden rounded-xl bg-[#eef6fb]">
                  <span className="grid h-full place-items-center text-3xl" aria-hidden>
                    📰
                  </span>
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

        {/* ゲームコーナー */}
        <Shelf icon="🎮" label={t("library.shelf.games")} count={LIBRARY_GAMES.length} tone="mint">
          <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {LIBRARY_GAMES.map((g) => (
              <li key={g.id}>
                <Link
                  href={`/library/game/${g.id}`}
                  className="flex items-center gap-3.5 rounded-[20px] border-[3px] border-white bg-[linear-gradient(135deg,#fffdf5,#eafaf1)] p-3.5 shadow-[0_4px_0_#bfe3cf,0_8px_18px_rgba(31,120,80,0.14)] transition hover:-translate-y-0.5"
                  data-testid={`library-game-${g.id}`}
                  onClick={() => playSfx("click")}
                >
                  <span
                    aria-hidden
                    className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(180deg,#5ce0a8,#22a36d)] text-4xl shadow-[inset_0_3px_0_rgba(255,255,255,0.45),0_3px_0_#15734b]"
                  >
                    {g.icon}
                  </span>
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
        </Shelf>
      </div>
    </main>
  );
}

const SHELF_TONES = {
  pink: "from-[#ff9ec4] to-[#f472a8]",
  sky: "from-[#6ecbff] to-[#2687dc]",
  mint: "from-[#5ce0a8] to-[#22a36d]",
} as const;

/** 本だな 1つ（木の わくの 中に 本を 並べる）。 */
function Shelf({
  icon,
  label,
  count,
  tone,
  children,
}: {
  icon: string;
  label: string;
  count: number;
  tone: keyof typeof SHELF_TONES;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border-2 border-white bg-gradient-to-b ${SHELF_TONES[tone]} px-4 pt-1.5 pb-1 text-base font-black text-white shadow-[0_3px_8px_rgba(74,52,38,0.18)]`}
        >
          <span aria-hidden>{icon}</span>
          <RubyText text={label} />
        </span>
        <span className="text-cocoa rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-extrabold">
          {count}
        </span>
      </h2>
      {/* 木の 本だな（上の 板・中の 明るい 地・下の 厚い 板） */}
      <div className="rounded-[26px] border-[5px] border-[#c9a173] bg-[linear-gradient(180deg,#fffaf0,#fbf0dc)] p-3.5 shadow-[inset_0_3px_0_rgba(255,255,255,0.8),0_6px_0_#a77d52,0_14px_26px_rgba(74,52,38,0.16)] md:p-4">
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
