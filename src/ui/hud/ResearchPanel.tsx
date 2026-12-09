import { useState } from "react";
import researchJson from "@content/research.json";
import type { ResearchSite } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { VerdictBox } from "@/ui/hud/GitHubParts";
import { GH_ASK } from "@/ui/hud/github-style";

const SITES = researchJson.sites as ResearchSite[];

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
      className="glass-light pop soft-scroll text-ink grid max-h-full w-full max-w-5xl gap-3 overflow-y-auto rounded-[28px] p-3 sm:p-4 lg:grid-cols-[1.4fr_1fr]"
      data-testid="research"
      data-step={step}
    >
      {/* お客さまの サイト（作り物の ブラウザ） */}
      <section className="border-line-2 bg-paper flex flex-col overflow-hidden rounded-2xl border-2">
        <div className="bg-paper-3 flex items-center gap-2 px-3 py-1.5">
          <span aria-hidden className="flex gap-1">
            <i className="bg-coral-btn h-3 w-3 rounded-full" />
            <i className="bg-sun h-3 w-3 rounded-full" />
            <i className="bg-leaf-btn h-3 w-3 rounded-full" />
          </span>
          <span className="text-cocoa bg-paper border-line flex-1 truncate rounded-full border px-3 py-0.5 text-sm font-bold">
            {site.url}
          </span>
        </div>
        <div className="bg-leaf-deep flex items-center justify-between gap-2 px-4 py-2 text-white">
          <p className="text-xl font-extrabold">
            {site.icon} <RubyText text={site.name} />
          </p>
          <nav className="flex gap-1.5">
            {site.pages.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`min-h-11 rounded-full px-4 py-1 text-base leading-[1.9] font-extrabold text-white transition ${p.id === pageId ? "bg-leaf-btn ring-[3px] ring-white" : "bg-white/15 hover:bg-white/25"}`}
                aria-current={p.id === pageId ? "page" : undefined}
                onClick={() => setPageId(p.id)}
                data-testid={`research-page-${p.id}`}
              >
                <RubyText text={p.label} />
              </button>
            ))}
          </nav>
        </div>
        <div className="bg-leaf-soft flex flex-col gap-2 p-3" data-testid="research-site">
          <p className="text-center text-5xl" aria-hidden>
            {page.icon}
          </p>
          {page.blocks.map((b) => (
            <button
              key={b.id}
              type="button"
              className="card-btn border-line hover:border-leaf-btn bg-paper disabled:hover:border-line rounded-2xl border-2 px-4 py-2 text-left text-xl leading-[2.1] font-bold"
              onClick={() => answer(b.id)}
              disabled={done}
              data-testid={`research-block-${b.id}`}
            >
              <RubyText text={b.text} />
            </button>
          ))}
        </div>
      </section>

      {/* 下調べの メモ */}
      <section className="cream-box flex flex-col gap-2 rounded-2xl p-3">
        <h3 className="text-xl font-extrabold">
          <RubyText text={site.texts?.memo ?? t("research.memo")} />
        </h3>
        <ul className="flex flex-col gap-1.5">
          {site.questions.slice(0, step).map((q) => (
            <li
              key={q.id}
              className="bg-paper border-line flex items-start gap-2 rounded-2xl border-2 px-3 py-1.5 text-lg leading-[2] font-extrabold"
              data-testid={`research-memo-${q.id}`}
            >
              <span aria-hidden className="mark-ok mt-1.5 h-6 w-6 shrink-0 text-sm">
                ✓
              </span>
              <span className="min-w-0 flex-1">
                <RubyText text={q.memo} />
              </span>
            </li>
          ))}
        </ul>
        {question ? (
          <>
            <div className={GH_ASK}>
              <p className="pill pill-amber px-3 py-0 text-sm leading-[1.9]">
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
              <RubyText text={t("research.none")} />
            </button>
            {verdict && (
              <VerdictBox ok={verdict.ok} data-testid="research-verdict" data-ok={verdict.ok}>
                <RubyText text={t(verdict.key as Parameters<typeof t>[0])} />
              </VerdictBox>
            )}
          </>
        ) : (
          <>
            <p
              className="border-leaf-btn bg-leaf-soft rounded-2xl border-2 px-3 py-2 text-xl leading-[2] font-extrabold"
              data-testid="research-done"
            >
              <RubyText text={site.texts?.done ?? t("research.done")} />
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
