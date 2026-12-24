import { useEffect } from "react";
import { Redirect, useLocation } from "wouter";
import { ListenWeeks } from "@/app/ListenWeeks";
import { stageLabelOf } from "@/app/listen-labels";
import { playSfx } from "@/lib/audio";
import { canPractice, lineBests, practiceById, type PracticeFile } from "@/lib/listening/practice";
import { useLineSaves } from "@/lib/listening/lines-store";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { LineListeningPanel } from "@/ui/hud/LineListeningPanel";
import { WordCard } from "@/ui/hud/WordCard";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

/**
 * 「聞く 練習」（docs/design/16_社長の話.md §11）。ステージで 聞いた 話を、いつでも もう 一度 聞いて 打つ。
 * - /listen … 週ごとの 一覧（文ごとの いちばん 高い ％。まだの ものは「どの ステージで 聞けるか」）。
 * - /listen/:id … くり返す 画面（毎回 はじめから 打つ。速さは ふつう → 速い）。
 */
export default function ListenScreen({ listeningId }: { listeningId?: string }) {
  const stages = useGame((s) => s.stages);
  const progress = useLineSaves((s) => s.progress);
  if (!listeningId) return <ListenList />;
  const file = practiceById(listeningId);
  if (!file || !canPractice(file, stages, progress)) return <Redirect to="/listen" />;
  return <PracticePage key={file.id} file={file} />;
}

function Header({ onBack, back, title }: { onBack: () => void; back: UiKey; title: string }) {
  return (
    <header className="relative flex min-h-[76px] flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        className="btn btn-ghost z-10 shrink-0 self-start px-4 py-2 text-sm md:self-center"
        onClick={() => {
          playSfx("click");
          onBack();
        }}
        data-testid="listen-back"
      >
        ← <RubyText text={t(back)} />
      </button>
      <div className="pointer-events-none order-last flex w-full justify-center md:absolute md:inset-x-0 md:top-0 md:order-none md:w-auto">
        <div className="relative flex h-[76px] min-w-[300px] items-start justify-center px-12 sm:px-[72px]">
          <img
            src={`${BASE}img/ui/ribbon-rainbow.webp`}
            alt=""
            className="absolute inset-0 h-full w-full drop-shadow-[0_4px_8px_rgba(74,52,38,0.16)]"
          />
          <h1 className="text-ink relative mt-[13px] text-[17px] leading-tight font-black whitespace-nowrap sm:text-[20px]">
            🎧 <RubyText text={title} />
          </h1>
        </div>
      </div>
      <span className="hidden w-24 md:block" aria-hidden />
    </header>
  );
}

function ListenList() {
  const [, navigate] = useLocation();
  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="listen-list">
      <div className="mx-auto flex w-full max-w-[980px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6">
        <Header onBack={() => navigate("/stages")} back="wset.back" title={t("listenList.title")} />
        <div className="flex items-end gap-2">
          <img
            src={`${BASE}img/nexmax/listen.webp`}
            alt=""
            className="bob h-20 w-20 shrink-0 object-contain drop-shadow-[0_6px_10px_rgba(74,52,38,0.2)]"
          />
          <p className="glass-rainbow text-ink mb-2 rounded-[22px] rounded-bl-md px-4 py-2.5 text-sm leading-relaxed font-extrabold sm:text-base">
            <RubyText text={t("listenList.lead")} />
          </p>
        </div>
        <ListenWeeks />
      </div>
    </main>
  );
}

function PracticePage({ file }: { file: PracticeFile }) {
  const [, navigate] = useLocation();
  const mine = useLineSaves((s) => s.progress[file.id]);
  const bests = lineBests(file, mine);
  // ことばの カードを 開いた まま はなれても、つぎの 画面に 残さない
  useEffect(() => () => usePlay.setState({ wordCard: null }), []);
  return (
    <main
      className="bg-pastel-page relative h-full overflow-hidden"
      data-testid="listen-practice"
      data-listening={file.id}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 pt-3 md:px-6">
        <Header onBack={() => navigate("/listen")} back="listenList.back" title={file.title} />
        <div className="glass-rainbow flex flex-col gap-1.5 rounded-[24px] px-5 py-3">
          <p className="text-ink text-lg leading-[2.1] font-extrabold">
            👂 <GlossText text={file.focus} />
          </p>
          <p className="text-cocoa text-sm leading-[2] font-bold max-md:hidden">
            <RubyText text={t("listenList.fromStage", { stage: stageLabelOf(file) })} />{" "}
            <RubyText text={t("listenList.how")} />
          </p>
          <ul
            className="flex flex-wrap items-center gap-1.5 max-md:hidden"
            aria-label={t("listenList.lines")}
            data-testid="listen-bests"
          >
            {bests.map((b, i) => (
              <li
                key={i}
                className={`rounded-full px-3 pt-2 pb-0.5 text-sm leading-tight font-extrabold text-white ${b >= 100 ? "bg-[#17704a]" : b > 0 ? "bg-[#2468a8]" : "bg-[#6e5648]"}`}
                data-testid={`listen-best-${i}`}
                data-value={b}
              >
                <RubyText text={t("listenList.lineNo", { n: i + 1 })} /> {b}%
              </li>
            ))}
          </ul>
        </div>
      </div>
      <LineListeningPanel listeningId={file.id} practice onDone={() => navigate("/listen")} />
      <WordCard />
    </main>
  );
}
