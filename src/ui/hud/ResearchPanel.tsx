import { useState } from "react";
import researchJson from "@content/research.json";
import type { ResearchSite } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { withClient } from "@/lib/clients";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";

const SITES = withClient(researchJson.sites as ResearchSite[]);

/** その id の サイトが あるか（食べ物ずかんの「調べる」を 出すか どうか）。 */
export const hasResearchSite = (id: string) => SITES.some((s) => s.id === id);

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
  const page = site.pages.find((p) => p.id === pageId)!;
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
      className="glass-rainbow pop text-ink grid max-h-full w-full max-w-5xl gap-3 overflow-y-auto rounded-[30px] p-3 sm:p-4 lg:grid-cols-[1.4fr_1fr]"
      data-testid="research"
      data-step={step}
    >
      {/* お客さまの サイト（作り物の ブラウザ） */}
      <section className="flex flex-col overflow-hidden rounded-2xl border-2 border-[#cdbb97] bg-white">
        <div className="flex items-center gap-2 bg-[#efe3c8] px-3 py-1.5">
          <span aria-hidden className="flex gap-1">
            <i className="h-3 w-3 rounded-full bg-[#e8786e]" />
            <i className="h-3 w-3 rounded-full bg-[#f2c14e]" />
            <i className="h-3 w-3 rounded-full bg-[#7fc48a]" />
          </span>
          <span className="flex-1 truncate rounded-full bg-white px-3 py-0.5 text-sm font-bold text-[#5c463a]">
            🔒 {site.url}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#2f6b45] px-4 py-2 text-white">
          <p className="text-xl font-extrabold">
            {site.icon} <RubyText text={site.name} />
          </p>
          <nav className="flex flex-wrap gap-1.5">
            {site.pages.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`rounded-full px-3 pt-2 pb-0.5 text-base font-extrabold whitespace-nowrap transition ${p.id === pageId ? "bg-white text-[#2f6b45]" : "bg-[#3f8558] text-white hover:bg-[#4b9767]"}`}
                onClick={() => setPageId(p.id)}
                data-testid={`research-page-${p.id}`}
              >
                <RubyText text={p.label} />
              </button>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-2 bg-[#f6fbf3] p-3" data-testid="research-site">
          <p className="text-center text-5xl" aria-hidden>
            {page.icon}
          </p>
          {page.blocks.map((b) => (
            <button
              key={b.id}
              type="button"
              className="rounded-2xl border-2 border-transparent bg-white px-4 py-2 text-left text-xl leading-[2.1] font-bold shadow-sm transition hover:border-[#2f6b45] disabled:hover:border-transparent"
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
      <section className="cream-box flex flex-col gap-2 rounded-2xl p-3">
        <h3 className="text-xl font-extrabold">
          📝 <RubyText text={site.texts?.memo ?? t("research.memo")} />
        </h3>
        <ul className="flex flex-col gap-1.5">
          {site.questions.slice(0, step).map((q) => (
            <li
              key={q.id}
              className="rounded-xl bg-white px-3 py-1.5 text-lg leading-[2] font-extrabold"
              data-testid={`research-memo-${q.id}`}
            >
              ✅ <RubyText text={q.memo} />
            </li>
          ))}
        </ul>
        {question ? (
          <>
            <div className="rounded-2xl bg-[#8f6626] px-3 py-2 text-white">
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
              🚫 <RubyText text={t("research.none")} />
            </button>
            {verdict && (
              <p
                className={`rounded-2xl px-3 py-2 text-lg leading-[2] font-extrabold text-white ${verdict.ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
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
              🎉 <RubyText text={site.texts?.done ?? t("research.done")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={onDone}
              data-testid="research-close"
            >
              <RubyText text={site.texts?.close ?? t("research.close")} />
            </button>
          </>
        )}
      </section>
    </div>
  );
}
