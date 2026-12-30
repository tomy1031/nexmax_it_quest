import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { NotFound } from "@/app/library/MangaReader";
import { DoneMark, R, ReadingsProvider, Zoom } from "@/app/library/parts";
import type { LibraryArticle, LibraryBlock } from "@/content/schema";
import { libraryImg, loadArticle, useLibrary, useLibraryContent } from "@/lib/library";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { LoadingScreen } from "@/ui/LoadingMeter";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * 読みもの（/library/article/:id）。academy の 記事（article-view.tsx）を、IT Quest の 見た目で 出す。
 * ブロックは 写す ときに しぼって ある（書きこみ・AI判定・動画は 写さない。scripts/sync_academy.mjs）。
 * さいごまで スクロールしたら「読んだ」に する。
 */
export default function ArticleView({ id }: { id: string }) {
  const article = useLibraryContent(id, loadArticle);
  if (article === undefined) return <LoadingScreen />;
  if (article === null) return <NotFound />;
  return (
    <ReadingsProvider readings={article.furigana}>
      <Article key={article.id} article={article} />
    </ReadingsProvider>
  );
}

function Article({ article }: { article: LibraryArticle }) {
  const [, navigate] = useLocation();
  const markDone = useLibrary((s) => s.markDone);
  const read = useLibrary((s) => Boolean(s.done[`article:${article.id}`]));
  const endRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  // さいごまで 来たら 読んだ ことに する
  useEffect(() => {
    const el = endRef.current;
    if (!el) return;
    const io = new IntersectionObserver((list) => {
      if (list.some((e) => e.isIntersecting)) markDone(`article:${article.id}`);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [article.id, markDone]);

  const hasHero = article.blocks[0]?.kind === "hero";

  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto"
      data-testid="article-view"
      data-article={article.id}
    >
      <header className="sticky top-0 z-20 bg-[var(--paper)] shadow-[0_4px_14px_rgb(84_66_130/0.12)]">
        <div className="mx-auto flex max-w-[960px] items-center gap-2.5 px-3 py-2 md:px-5">
          <button
            type="button"
            className="btn btn-sub shrink-0 px-3.5 py-1.5 text-sm"
            onClick={() => navigate("/library")}
            data-testid="article-back"
          >
            <BtnIcon name="book" />
            <RubyText text={t("library.toShelf")} />
          </button>
          <p className="text-ink min-w-0 flex-1 truncate pt-1.5 text-base leading-snug font-black md:text-lg">
            <EmojiPic ch="📰" /> <R text={article.title} />
          </p>
          {read && <DoneMark label={t("library.read")} />}
        </div>
      </header>

      <article className="mx-auto flex max-w-[960px] flex-col gap-4 px-3 pt-4 pb-12 md:px-5">
        {/* 読みものの 見出しの 飾り（新聞・ノートの 切れはし＋マスキングテープ） */}
        <div className="relative mx-auto flex h-28 w-full max-w-[780px] items-center justify-center">
          <img
            src={`${BASE}img/ui/lib-article-header.webp`}
            alt=""
            className="h-full w-full object-fill drop-shadow-[0_4px_8px_rgba(84,66,130,0.14)]"
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center px-10 py-3 text-center sm:px-16">
            <h1 className="text-ink pt-1 text-xl leading-snug font-black sm:text-[2rem]">
              <R text={article.title} />
            </h1>
            {!hasHero && (
              <p className="text-cocoa mt-1 line-clamp-2 text-xs font-bold sm:text-sm">
                <R text={article.description} />
              </p>
            )}
          </div>
          <img
            src={`${BASE}img/ui/lib-note-ornament.webp`}
            alt=""
            className="pointer-events-none absolute -right-2 -bottom-4 hidden h-14 w-auto drop-shadow-[0_3px_5px_rgba(74,52,38,0.16)] md:block"
          />
        </div>
        <div className="glass-rainbow flex flex-col gap-5 rounded-[var(--r-card)] px-4 py-6 md:px-9">
          {article.blocks.map((b, i) => (
            <Block key={i} block={b} onZoom={setZoom} />
          ))}
        </div>
        <div
          ref={endRef}
          className="flex flex-col items-center gap-2 pt-2 text-center"
          data-testid="article-end"
        >
          <img src={`${BASE}img/nexmax/cheer.webp`} alt="" className="bob h-28 w-28" />
          <p className="text-ink font-black">
            <RubyText text={t("library.articleEnd")} />
          </p>
          <button
            type="button"
            className="btn btn-primary px-8 py-2 text-xl"
            onClick={() => navigate("/library")}
          >
            <BtnIcon name="book" />
            <RubyText text={t("library.toShelf")} />
          </button>
        </div>
      </article>
      {zoom && <Zoom src={zoom} onClose={() => setZoom(null)} />}
    </main>
  );
}

/** 絵（押すと 大きく）。 */
function Pic({
  src,
  onZoom,
  className,
}: {
  src: string;
  onZoom: (src: string) => void;
  className?: string;
}) {
  const url = libraryImg(src);
  return (
    <button
      type="button"
      className={`block cursor-zoom-in overflow-hidden rounded-[var(--r-box)] border-4 border-white bg-[#f6eedd] shadow-[var(--lift-s)] ${className ?? ""}`}
      onClick={() => onZoom(url)}
      aria-label={t("library.zoom")}
    >
      <img src={url} alt="" loading="lazy" className="block h-auto w-full" />
    </button>
  );
}

const CALLOUT = {
  point: { icon: "💡", cls: "bg-[#e2f2f3]" },
  care: { icon: "⚠️", cls: "bg-[#fde3e6]" },
} as const;

const BANNER = {
  goal: { cls: "bg-[#fff0bd]", icon: "🎯" },
  message: { cls: "bg-[#dcedf5]", icon: "💬" },
  quote: { cls: "border-l-8 border-[#c9a173] bg-[#fdf3dc]", icon: "📋" },
} as const;

const GRID: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-3 lg:grid-cols-5",
};

function Block({ block, onZoom }: { block: LibraryBlock; onZoom: (src: string) => void }) {
  switch (block.kind) {
    case "hero":
      return (
        <section className="flex flex-col gap-4 rounded-[var(--r-card)] bg-[#e4f3ec] p-4 md:flex-row md:items-center md:p-5">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {block.eyebrow && (
              <span className="name-tag self-start bg-[var(--c-teal)] text-base">
                <R text={block.eyebrow} />
              </span>
            )}
            <h1 className="text-ink pt-2 text-3xl leading-snug font-black md:text-4xl">
              <R text={block.title} />
            </h1>
            {block.lead && (
              <p className="text-ink text-lg leading-loose font-extrabold">
                <R text={block.lead} />
              </p>
            )}
            {block.note && (
              <p className="text-cocoa leading-loose font-bold">
                <R text={block.note} />
              </p>
            )}
          </div>
          {block.image && (
            <Pic src={block.image.src} onZoom={onZoom} className="w-full md:w-[42%] md:shrink-0" />
          )}
        </section>
      );
    case "heading":
      return block.level === 2 ? (
        <h2 className="text-ink mt-4 flex items-center gap-3 text-2xl leading-relaxed font-black md:text-3xl">
          <span aria-hidden className="inline-block h-9 w-3 shrink-0 rounded-full bg-[#f2b94b]" />
          <R text={block.text} />
        </h2>
      ) : (
        <h3 className="text-ink mt-1 text-xl leading-relaxed font-black">
          <span aria-hidden className="mr-1.5 text-[#3a9ba8]">
            ◆
          </span>
          <R text={block.text} />
        </h3>
      );
    case "paragraph":
      return (
        <p className="text-ink text-lg leading-loose font-bold whitespace-pre-line">
          <R text={block.text} />
        </p>
      );
    case "image":
      return (
        <figure
          className={`flex flex-col gap-1.5 ${block.size === "wide" ? "w-full" : "mx-auto w-full max-w-[560px]"}`}
        >
          <Pic src={block.src} onZoom={onZoom} />
          {block.caption && (
            <figcaption className="text-cocoa text-base leading-relaxed font-bold">
              <R text={block.caption} />
            </figcaption>
          )}
        </figure>
      );
    case "callout": {
      const c = CALLOUT[block.tone];
      return (
        <p
          className={`text-ink flex gap-3 rounded-[var(--r-box)] px-5 pt-4 pb-3 text-lg leading-loose font-bold ${c.cls}`}
        >
          <span aria-hidden className="text-3xl leading-tight">
            <EmojiText text={c.icon} />
          </span>
          <span className="min-w-0 whitespace-pre-line">
            <R text={block.text} />
          </span>
        </p>
      );
    }
    case "list":
      return (
        <ul className="flex flex-col gap-2">
          {block.items.map((item, i) => (
            <li key={i} className="text-ink flex gap-2 text-lg leading-loose font-bold">
              <span aria-hidden className="pt-0.5 text-[#3a9ba8]">
                ●
              </span>
              <span className="min-w-0">
                <R text={item} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "steps":
      return (
        <ol className="flex flex-col gap-3">
          {block.items.map((item, i) => {
            const img = block.images?.[i];
            return (
              <li key={i} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--c-teal)] text-xl font-black text-white"
                >
                  {i + 1}
                </span>
                {img && <Pic src={img.src} onZoom={onZoom} className="w-24 shrink-0" />}
                <span className="text-ink min-w-0 text-lg leading-loose font-bold">
                  <R text={item} />
                </span>
              </li>
            );
          })}
        </ol>
      );
    case "vocab":
      return (
        <section className="flex flex-wrap gap-2.5 rounded-[var(--r-box)] bg-[#e2f2f3] p-4">
          {block.items.map((w) => (
            <span key={w.term} className="paper-card flex flex-col px-4 pt-2.5 pb-2">
              <span className="text-xl font-black text-[#1a5560]">
                <R text={w.term} />
              </span>
              <span className="text-cocoa text-xs font-bold">
                {w.en && <span className="text-[#1a6b76]">{w.en} — </span>}
                <R text={w.meaning} />
              </span>
            </span>
          ))}
        </section>
      );
    case "link":
      return <LinkCard to={block.to} label={block.label} />;
    case "extlink":
      return (
        <a
          href={block.url}
          target="_blank"
          rel="noopener noreferrer"
          className="pick-card items-center gap-3 px-5 py-3"
        >
          <span aria-hidden className="text-2xl">
            <EmojiPic ch="🌐" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-cocoa text-xs font-extrabold">
              <RubyText text={t("library.extlink")} />
            </span>
            <span className="text-ink font-black">
              <R text={block.label} />
            </span>
            {block.note && (
              <span className="text-cocoa text-xs font-bold">
                <R text={block.note} />
              </span>
            )}
          </span>
          <span aria-hidden className="ml-auto text-xl font-black text-[#3a9ba8]">
            ↗
          </span>
        </a>
      );
    case "characters":
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {block.items.map((c) => (
            <div key={c.name} className="paper-card flex gap-3 p-3">
              {c.image && (
                <img
                  src={libraryImg(c.image)}
                  alt=""
                  loading="lazy"
                  className="h-20 w-16 shrink-0 rounded-xl object-cover object-top"
                />
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-ink font-black">
                  <R text={c.name} />
                </span>
                <span className="tag self-start">
                  <R text={c.role} />
                </span>
                <span className="text-cocoa text-base leading-relaxed font-bold">
                  <R text={c.note} />
                </span>
              </div>
            </div>
          ))}
        </div>
      );
    case "cards":
      return <Cards block={block} onZoom={onZoom} />;
    case "missions":
      return (
        <ol className="flex flex-col gap-3">
          {block.items.map((m, i) => (
            <Mission key={i} n={m.badge ?? String(i + 1)} m={m} onZoom={onZoom} />
          ))}
        </ol>
      );
    case "compare":
      return (
        <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[1fr_auto_1fr]">
          {[block.before, null, block.after].map((side, i) =>
            side ? (
              <div
                key={i}
                className={`rounded-[var(--r-box)] px-5 pt-4 pb-3 ${i === 0 ? "bg-[#f3ebdd]" : "bg-[#d9f1e4]"}`}
              >
                <p className="text-ink font-black">
                  <R text={side.title} />
                </p>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {side.lines.map((l, k) => (
                    <li key={k} className="text-ink leading-relaxed font-bold">
                      <R text={l} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <span
                key={i}
                aria-hidden
                className="grid place-items-center text-4xl font-black text-[#22a36d]"
              >
                ➜
              </span>
            ),
          )}
        </div>
      );
    case "banner": {
      const b = BANNER[block.tone];
      return (
        <section className={`flex flex-col gap-1.5 rounded-[var(--r-box)] px-5 pt-4 pb-3 ${b.cls}`}>
          {block.title && (
            <p className="text-ink flex items-center gap-1.5 text-lg font-black">
              <span aria-hidden>{block.icon ?? b.icon}</span>
              <R text={block.title} />
            </p>
          )}
          <p className="text-ink leading-loose font-bold whitespace-pre-line">
            <R text={block.text} />
          </p>
          {block.badges && (
            <div className="flex flex-wrap gap-1.5">
              {block.badges.map((x) => (
                <span
                  key={x}
                  className="rounded-full bg-[#fffefa] px-3 pt-2 pb-0.5 text-sm font-extrabold"
                >
                  <R text={x} />
                </span>
              ))}
            </div>
          )}
        </section>
      );
    }
  }
}

function Cards({
  block,
  onZoom,
}: {
  block: Extract<LibraryBlock, { kind: "cards" }>;
  onZoom: (src: string) => void;
}) {
  const [open, setOpen] = useState(!block.reveal);
  const dark = block.tone === "dark";
  const cols = GRID[block.columns ?? Math.min(3, block.items.length)] ?? GRID[3];
  return (
    <div
      className={`flex flex-col gap-2 ${dark ? "rounded-[var(--r-card)] bg-[#2c7c88] p-4" : ""}`}
    >
      <div className={`grid grid-cols-1 gap-3 ${cols}`}>
        {block.items.map((c, i) => (
          <div
            key={i}
            className={`flex flex-col gap-2 rounded-[var(--r-box)] p-4 ${dark ? "bg-[#fffefa]" : "paper-card"}`}
          >
            {(block.tone === "step" || c.label) && (
              <span className="tag tag-coral self-start">
                {c.label ? <R text={c.label} /> : `STEP ${i + 1}`}
              </span>
            )}
            {c.image && <Pic src={c.image.src} onZoom={onZoom} />}
            <p className="text-ink flex items-start gap-1.5 font-black">
              {c.icon && open && (
                <span aria-hidden>
                  <EmojiText text={c.icon} />
                </span>
              )}
              <R text={c.title} />
            </p>
            {c.text && open && (
              <p className="text-cocoa text-base leading-relaxed font-bold whitespace-pre-line">
                <R text={c.text} />
              </p>
            )}
            {c.items && (
              <ul className="flex flex-col gap-0.5">
                {c.items.map((x, k) => (
                  <li key={k} className="text-ink text-base leading-relaxed font-bold">
                    <span aria-hidden className="mr-1 text-[#3a9ba8]">
                      •
                    </span>
                    <R text={x} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {!open && (
        <button
          type="button"
          className="btn btn-sub self-center px-5 py-2 text-sm"
          onClick={() => setOpen(true)}
        >
          <BtnIcon name="eyes" />
          <RubyText text={t("library.reveal")} />
        </button>
      )}
    </div>
  );
}

function Mission({
  n,
  m,
  onZoom,
}: {
  n: string;
  m: Extract<LibraryBlock, { kind: "missions" }>["items"][number];
  onZoom: (src: string) => void;
}) {
  const [hint, setHint] = useState(false);
  return (
    <li className={`paper-card flex gap-3 p-4 ${m.focus ? "outline-4 outline-[#f2c14e]" : ""}`}>
      <span
        aria-hidden
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#23875f] text-xl font-black text-white"
      >
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-ink font-black">
          <R text={m.title} />
        </p>
        {m.where && (
          <p className="text-cocoa text-sm font-bold">
            <EmojiPic ch="👀" /> <RubyText text={t("library.where")} />: <R text={m.where} />
          </p>
        )}
        <ul className="flex flex-col gap-0.5">
          {m.points.map((p, k) => (
            <li key={k} className="text-ink text-base leading-relaxed font-bold">
              <span aria-hidden className="mr-1 text-[#3a9ba8]">
                •
              </span>
              <R text={p} />
            </li>
          ))}
        </ul>
        {m.hint &&
          (hint ? (
            <p className="rounded-[1.1rem] bg-[#e2f2f3] px-4 pt-3 pb-2 text-base leading-relaxed font-bold">
              <EmojiPic ch="💡" /> <R text={m.hint} />
            </p>
          ) : (
            <button
              type="button"
              className="btn btn-sub self-start px-3.5 py-1.5 text-xs"
              onClick={() => setHint(true)}
            >
              <BtnIcon name="hint" />
              <RubyText text={t("library.hint")} />
            </button>
          ))}
        {m.note && (
          <p className="text-cocoa text-xs leading-relaxed font-bold">
            <R text={m.note} />
          </p>
        )}
      </div>
      {m.image && (
        <Pic src={m.image.src} onZoom={onZoom} className="hidden w-32 shrink-0 sm:block" />
      )}
    </li>
  );
}

/** 写した ほかの 教材へ（まんが・読みもの）。 */
function LinkCard({ to, label }: { to: string; label: string }) {
  const [, navigate] = useLocation();
  const manga = to.startsWith("manga/");
  return (
    <button
      type="button"
      className="pick-card items-center gap-3 px-5 py-3 text-left"
      onClick={() => navigate(`/library/${to}`)}
      data-testid="article-link"
    >
      <span aria-hidden className="text-2xl">
        <EmojiPic ch={manga ? "📖" : "📰"} className="text-4xl" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-cocoa text-xs font-extrabold">
          <RubyText text={t("library.nextUp")} />
        </span>
        <span className="text-ink font-black">
          <R text={label} />
        </span>
      </span>
      <span aria-hidden className="ml-auto text-xl font-black text-[#3a9ba8]">
        →
      </span>
    </button>
  );
}
