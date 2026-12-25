import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation, useRoute, useSearch } from "wouter";
import { LIBRARY_GAMES } from "@/app/library/games";
import { rememberBook } from "@/app/library/book-open";
import { LIBRARY_PATH, LIBRARY_SHELVES_PATH } from "@/app/library/paths";
import { DoneMark } from "@/app/library/parts";
import { GuideSay, ScreenHead } from "@/app/screen-parts";
import { playSfx } from "@/lib/audio";
import { LIBRARY, libraryBack, rememberLibraryBack, useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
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
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6">
        <ScreenHead
          back="library.back"
          testid="library-back"
          onBack={() => navigate(fromWorld && !lowQuality ? LIBRARY_PATH : libraryBack())}
          icon="📚"
          title={t("library.title")}
          right={
            <span className="tag hidden md:inline-flex">
              <RubyText text={t("library.from")} />
            </span>
          }
        />
        <GuideSay text={t("library.welcome")} />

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
          <div className="grid grid-cols-2 gap-x-6 gap-y-12 px-2 pt-2 sm:grid-cols-3 lg:grid-cols-4">
            {LIBRARY.manga.map((m) => {
              const read = done[`manga:${m.id}`];
              const reading = !read && (bookmark[m.id] ?? 0) > 0;
              return (
                <Link
                  key={m.id}
                  href={`/library/manga/${m.id}`}
                  className="group relative flex flex-col after:absolute after:-inset-x-6 after:-bottom-[1.15rem] after:h-[1.05rem] after:bg-[linear-gradient(180deg,#e9c48f,#c08d54_70%,#a87541)] after:shadow-[0_6px_8px_rgb(110_70_30/0.22)] after:content-[''] focus-visible:outline-none"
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
                  {/* 本（左に 背、右に 紙の 束。下の 板の 上に 立つ） */}
                  <span className="relative z-10 block origin-bottom rounded-[0.35rem_0.8rem_0.8rem_0.35rem] shadow-[3px_1px_0_#fffaf0,5px_2px_0_#e2d2b0,7px_3px_0_#fffaf0,9px_4px_0_#d8c49c,12px_8px_14px_rgb(110_70_30/0.28)] transition duration-200 group-hover:-translate-y-2 group-hover:-rotate-1 group-focus-visible:-translate-y-2 group-focus-visible:outline-4 group-focus-visible:outline-[#ffd873]">
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 z-20 w-3 rounded-l-[0.35rem] bg-[linear-gradient(90deg,rgb(71_53_43/0.28),rgb(255_255_255/0.35)_55%,rgb(71_53_43/0.18))]"
                    />
                    {/* 表紙の 絵（上 1/3 の 静かな 空に ふりがな付きの 題を 重ねる） */}
                    <div
                      className="relative aspect-[3/4] overflow-hidden rounded-[0.35rem_0.8rem_0.8rem_0.35rem] bg-[#f8f0e4]"
                      data-testid={`library-cover-${m.id}`}
                    >
                      <img
                        src={`${BASE}library/covers/${m.id}.webp`}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-x-0 top-0 z-10 bg-[linear-gradient(180deg,rgba(255,253,248,0.95)_0%,rgba(255,253,248,0.88)_64%,rgba(255,253,248,0)_100%)] pt-3 pr-3 pb-7 pl-4 text-center">
                        <span className="text-ink block text-[17px] leading-snug font-black [overflow-wrap:anywhere] [word-break:keep-all] sm:text-[19px]">
                          <RubyText text={m.title} own={m.furigana} />
                        </span>
                      </div>
                      <span className="absolute right-2 bottom-2 z-10 rounded-full bg-[#47352b]/88 px-3 py-1 text-xs font-extrabold text-white">
                        {t("library.panels", { n: m.panels })}
                      </span>
                      {read && (
                        <span className="absolute bottom-2 left-3.5 z-10">
                          <DoneMark
                            label={t("library.read")}
                            testId={`library-read-manga-${m.id}`}
                          />
                        </span>
                      )}
                      {reading && (
                        <span className="tag tag-amber absolute bottom-2 left-3.5 z-10">
                          <EmojiPic ch="🔖" /> <RubyText text={t("library.reading")} />
                        </span>
                      )}
                    </div>
                  </span>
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
          <div className="grid grid-cols-1 gap-x-5 gap-y-9 px-1 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            {LIBRARY.articles.map((a) => (
              <Link
                key={a.id}
                href={`/library/article/${a.id}`}
                className="group relative flex after:absolute after:-inset-x-6 after:-bottom-[1.15rem] after:h-[1.05rem] after:bg-[linear-gradient(180deg,#e9c48f,#c08d54_70%,#a87541)] after:shadow-[0_6px_8px_rgb(110_70_30/0.22)] after:content-[''] focus-visible:outline-none"
                data-testid={`library-article-${a.id}`}
                onClick={() => playSfx("click")}
              >
                <span className="relative z-10 flex w-full gap-3 rounded-[0.5rem] bg-[#fffefa] p-2 shadow-[2px_-2px_0_#efe2c8,4px_-4px_0_#fffaf0,0_6px_12px_rgb(110_70_30/0.2)] transition duration-200 group-hover:-translate-y-1.5 group-focus-visible:-translate-y-1.5 group-focus-visible:outline-4 group-focus-visible:outline-[#ffd873]">
                  <div className="relative h-[104px] w-[132px] shrink-0 overflow-hidden rounded-[0.35rem] bg-[#eef6fb]">
                    <img
                      src={`${BASE}library/covers/${a.id}.webp`}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 pr-1">
                    <span className="text-ink text-[17px] leading-snug font-black">
                      <RubyText text={a.title} own={a.furigana} />
                    </span>
                    {done[`article:${a.id}`] && (
                      <span>
                        <DoneMark
                          label={t("library.read")}
                          testId={`library-read-article-${a.id}`}
                        />
                      </span>
                    )}
                  </div>
                </span>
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
              <h2 className="absolute inset-0 flex items-center justify-center gap-1.5 px-6 pt-1 text-lg font-black whitespace-nowrap text-white [&_rt]:text-white">
                <span aria-hidden>
                  <EmojiPic ch="🎮" />
                </span>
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
          <div className="rounded-[var(--r-card)] bg-[#e8dcf6] p-4 shadow-[var(--lift-s)] md:p-5">
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {LIBRARY_GAMES.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/library/game/${g.id}`}
                    className="pick-card group items-center gap-4 rounded-[var(--r-box)] p-4"
                    data-testid={`library-game-${g.id}`}
                    onClick={() => playSfx("click")}
                  >
                    <div className="grid h-28 w-28 shrink-0 place-items-center rounded-[var(--r-box)] bg-[#fdf0d3] p-1">
                      {GAME_CABINET_ART[g.id] ? (
                        <img
                          src={`${BASE}${GAME_CABINET_ART[g.id]}`}
                          alt=""
                          className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(74,52,38,0.18)] transition group-hover:scale-105"
                        />
                      ) : (
                        <span aria-hidden className="text-4xl">
                          <EmojiText text={g.icon} />
                        </span>
                      )}
                    </div>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-ink text-xl font-black">
                        <RubyText text={t(g.title)} />
                      </span>
                      <span className="text-cocoa text-base leading-relaxed font-bold">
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
  pink: "bg-[#c4577a]",
  sky: "bg-[#1b74a8]",
  mint: "bg-[#23875f]",
} as const;

/** 本だなの 木（わくは 木目、おくの 板は 明るい クリーム）。 */
const SHELF_WOOD: CSSProperties = {
  border: "0.95rem solid transparent",
  borderBottomWidth: "0.5rem",
  borderRadius: "1.5rem",
  background: [
    "linear-gradient(180deg, rgb(150 104 52 / 0.2), transparent 1.1rem) padding-box",
    "repeating-linear-gradient(90deg, transparent 0 8.6rem, rgb(150 104 52 / 0.1) 8.6rem 8.75rem) padding-box",
    "linear-gradient(#fbf0d9, #f6e6c8) padding-box",
    "repeating-linear-gradient(91deg, rgb(120 72 30 / 0.08) 0 2px, transparent 2px 13px) border-box",
    "linear-gradient(100deg, #e2ba85, #d2a26a 45%, #dfb27b 70%, #cc9860) border-box",
  ].join(", "),
  boxShadow: "0 0.35rem 0 #a77842, 0 1.1rem 1.6rem rgb(60 50 100 / 0.16)",
};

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
          <span className={`name-tag inline-flex! items-center gap-2 text-xl ${SHELF_TONES[tone]}`}>
            <span aria-hidden>
              <EmojiText text={icon} />
            </span>
            <RubyText text={label} />
          </span>
          <span className="text-cocoa rounded-full bg-white/85 px-3 py-0.5 text-base font-extrabold">
            {count}
          </span>
        </h2>
        {props}
      </div>
      {/* 木の 本だな（木目の わく・おくの 板・下の 厚い 板） */}
      <div className="overflow-hidden px-4 pt-5 pb-[1.05rem] sm:px-6" style={SHELF_WOOD}>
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
