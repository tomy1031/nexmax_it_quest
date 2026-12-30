import { useState } from "react";
import researchJson from "@content/research.json";
import type { ResearchSite } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { withClient } from "@/lib/clients";
import { BASE_URL } from "@/lib/env";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

const SITES = withClient(researchJson.sites as ResearchSite[]);

/** その id の サイトが あるか（食べ物ずかんの「調べる」を 出すか どうか）。 */
export const hasResearchSite = (id: string) => SITES.some((s) => s.id === id);

/** サイトの いちばん 上の 絵。会社と 店は 町の 絵の 切りぬき、食べ物は ずかんの 絵。 */
const WIDE_ART: Record<string, { img: string; at: string }> = {
  aoba: { img: "ui/site-aoba", at: "50% 50%" },
  neon: { img: "ui/bg-area-ses", at: "50% 36%" },
  mg: { img: "ui/bg-area-request", at: "70% 34%" },
};
/** 名前が ずかんの 料理と ちがう 物だけ（たこ → たこの 酢の物、うに → うに丼）。 */
const FOOD_ART: Record<string, string> = { tako: "tako-su", uni: "uni-don" };

/** サイトの 絵と、今の ページの 印。 */
function SiteArt({ siteId, icon }: { siteId: string; icon: string }) {
  const wide = WIDE_ART[siteId];
  const food = siteId.startsWith("food-") ? siteId.slice(5) : null;
  const badge = (
    <span
      aria-hidden
      className="absolute -bottom-3 left-5 grid h-14 w-14 place-items-center rounded-full border-4 border-white bg-[#fff6dd] text-3xl leading-none shadow-[var(--lift-s)]"
    >
      <EmojiText text={icon} />
    </span>
  );
  if (wide)
    return (
      <div className="relative mb-2">
        <img
          src={`${BASE_URL}img/${wide.img}.webp`}
          alt=""
          className="h-32 w-full object-cover max-sm:h-24"
          style={{ objectPosition: wide.at }}
        />
        {badge}
      </div>
    );
  if (food)
    return (
      <div className="relative mb-2 grid place-items-center bg-[#fdebc4] py-2">
        <img
          src={`${BASE_URL}img/foods/${FOOD_ART[food] ?? food}.webp`}
          alt=""
          className="h-32 w-32 rounded-[1.8rem] border-4 border-white object-cover shadow-[var(--lift-s)] max-sm:h-24 max-sm:w-24"
        />
        {badge}
      </div>
    );
  return (
    <p className="pt-3 text-center text-6xl" aria-hidden>
      <EmojiText text={icon} />
    </p>
  );
}

/**
 * 下調べの 画面（台本の panel "research"。docs/design/03_ステージ2.md の「下調べ」）。
 * 左に お客さまの サイト（作り物。ページを 切りかえて 読む）、右に 下調べの メモ。
 * メモの 質問の 答えが 書いて ある 文を、サイトの 中で 見つけて 押す（読む 確認）。
 * サイトに 書いて いない ことは「サイトに 書いて いない」を 押す → ミーティングで 聞く ことに なる。
 * 判定は ぼかさない（正解・不正解を 書き、次に する ことを 1つ 添える）。何回 まちがえても 先へ 進める。
 */
export function ResearchPanel({ siteId, onDone }: { siteId: string; onDone: () => void }) {
  const site = SITES.find((s) => s.id === siteId) ?? SITES[0]!;
  const [pageId, setPageId] = useState(site.pages[0]!.id);
  const [step, setStep] = useState(0);
  const [verdict, setVerdict] = useState<{ ok: boolean; key: string } | null>(null);
  const page = site.pages.find((p) => p.id === pageId) ?? site.pages[0]!;
  const question = site.questions[step];
  const done = !question;

  const answer = (blockId: string | null) => {
    if (!question || verdict?.ok) return;
    const ok = question.answer === blockId;
    // 先生の 画面へ: 押した 文を 1回 記録する（「サイトに 書いて いない」も 答えの 1つ）
    logAnswer({
      kind: "choice",
      itemId: `research:${site.id}:${question.id}`,
      label: question.ask,
      answer:
        blockId === null
          ? t("research.none")
          : (site.pages.flatMap((p) => p.blocks).find((b) => b.id === blockId)?.text ?? blockId),
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "click");
    const key = ok
      ? blockId === null
        ? "research.okNone"
        : "research.ok"
      : question.answer === null || blockId !== null
        ? "research.ng"
        : "research.ngNone";
    setVerdict({ ok, key });
    if (ok)
      window.setTimeout(() => {
        setStep((n) => n + 1);
        setVerdict(null);
      }, 1500);
  };

  return (
    <div
      className="pop text-ink grid max-h-full w-full max-w-6xl grid-cols-1 items-start gap-4 overflow-y-auto p-1 lg:grid-cols-[1.5fr_1fr]"
      data-testid="research"
      data-step={step}
    >
      {/* お客さまの サイト（作り物の ブラウザ） */}
      <section className="laptop flex flex-col overflow-hidden">
        <div className="flex items-center gap-2 bg-[#dcebea] px-4 pt-2 pb-1.5">
          <span aria-hidden className="flex gap-1">
            <i className="h-3 w-3 rounded-full bg-[#e8786e]" />
            <i className="h-3 w-3 rounded-full bg-[#f2c14e]" />
            <i className="h-3 w-3 rounded-full bg-[#7fc48a]" />
          </span>
          <span className="flex-1 truncate rounded-full bg-white px-3 py-0.5 text-sm font-bold text-[#5c463a]">
            <EmojiPic ch="🔒" /> {site.url}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#2f7a5c] px-5 pt-3 pb-2 text-white">
          <p className="text-2xl font-black">
            <EmojiText text={site.icon} /> <RubyText text={site.name} />
          </p>
          <nav className="flex flex-wrap gap-1.5">
            {site.pages.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`rounded-full px-4 pt-2.5 pb-1 text-base font-extrabold whitespace-nowrap transition ${p.id === pageId ? "bg-[#fff0bd] text-[#47352b]" : "bg-black/20 text-white hover:bg-black/30"}`}
                onClick={() => setPageId(p.id)}
                data-testid={`research-page-${p.id}`}
              >
                <RubyText text={p.label} />
              </button>
            ))}
          </nav>
        </div>
        <SiteArt siteId={site.id} icon={page.icon} />
        <div
          className="flex flex-col gap-2.5 px-5 pt-2 pb-5 [background:radial-gradient(#dcefd8_2px,transparent_2.6px)_0_0/24px_24px,#f6fbf3]"
          data-testid="research-site"
        >
          {page.blocks.map((b) => (
            <button
              key={b.id}
              type="button"
              className="pick-card w-full rounded-[var(--r-box)] px-5 pt-3 pb-1.5 text-left text-xl leading-[2]"
              onClick={() => answer(b.id)}
              disabled={done}
              data-testid={`research-block-${b.id}`}
            >
              <RubyText text={b.text} />
            </button>
          ))}
          <GlossChips texts={page.blocks.map((b) => b.text)} />
        </div>
      </section>

      {/* 下調べの メモ */}
      <section className="notebook flex flex-col gap-2.5 px-4 pt-3 pb-4">
        <h3 className="text-2xl leading-relaxed font-black">
          <EmojiPic ch="📝" /> <RubyText text={site.texts?.memo ?? t("research.memo")} />
        </h3>
        <ul className="flex flex-col gap-1.5">
          {site.questions.slice(0, step).map((q) => (
            <li
              key={q.id}
              className="rounded-[1rem] bg-[#e3f4ea] px-4 pt-2 pb-0.5 text-lg leading-[2] font-extrabold"
              data-testid={`research-memo-${q.id}`}
            >
              <EmojiPic ch="✅" /> <RubyText text={q.memo} />
            </li>
          ))}
        </ul>
        {question ? (
          <>
            <div className="ask-box rounded-[var(--r-box)] px-4 pt-2.5 pb-1.5">
              <p className="text-sm font-extrabold">
                <RubyText text={t("research.q")} /> {step + 1} / {site.questions.length}
              </p>
              <p className="text-xl leading-[2.1] font-extrabold" data-testid="research-ask">
                <RubyText text={question.ask} />
              </p>
            </div>
            <p className="text-cocoa text-base font-bold">
              <RubyText text={site.lead} />
            </p>
            <button
              type="button"
              className="btn btn-sub min-h-12 px-4 text-lg"
              onClick={() => answer(null)}
              data-testid="research-none"
            >
              <EmojiPic ch="🚫" /> <RubyText text={t("research.none")} />
            </button>
            {verdict && (
              <p
                className={`text-lg leading-[2] ${verdict.ok ? "say-ok" : "say-ng"}`}
                role="status"
                data-testid="research-verdict"
                data-ok={verdict.ok}
              >
                <RubyText text={t(verdict.key as Parameters<typeof t>[0])} />
              </p>
            )}
          </>
        ) : (
          <>
            <p className="text-xl font-extrabold" data-testid="research-done">
              <EmojiPic ch="🎉" /> <RubyText text={site.texts?.done ?? t("research.done")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={onDone}
              data-testid="research-close"
            >
              <RubyText text={site.texts?.close ?? t("research.close")} />{" "}
              <BtnIcon name="next" end />
            </button>
          </>
        )}
      </section>
    </div>
  );
}
