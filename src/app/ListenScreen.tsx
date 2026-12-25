import { useEffect } from "react";
import { Redirect, useLocation } from "wouter";
import { ListenWeeks } from "@/app/ListenWeeks";
import { stageLabelOf } from "@/app/listen-labels";
import { GuideSay, ScreenHead } from "@/app/screen-parts";
import { Thumb } from "@/app/thumbs";
import { canPractice, lineBests, practiceById, type PracticeFile } from "@/lib/listening/practice";
import { useLineSaves } from "@/lib/listening/lines-store";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { LineListeningPanel } from "@/ui/hud/LineListeningPanel";
import { WordCard } from "@/ui/hud/WordCard";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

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
  return <ScreenHead onBack={onBack} back={back} testid="listen-back" icon="🎧" title={title} />;
}

function ListenList() {
  const [, navigate] = useLocation();
  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="listen-list">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6">
        <Header onBack={() => navigate("/stages")} back="wset.back" title={t("listenList.title")} />
        <GuideSay pose="listen" text={t("listenList.lead")} />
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
        <div className="glass-rainbow flex items-center gap-4 rounded-[var(--r-card)] px-5 py-3">
          <Thumb of="talks" id={file.id} className="h-28 w-28 max-md:hidden" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-ink text-xl leading-[2] font-extrabold">
              <EmojiPic ch="👂" className="text-2xl" /> <GlossText text={file.focus} />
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
                  className={`rounded-full px-3 pt-2 pb-0.5 text-sm leading-snug font-extrabold ${b >= 100 ? "bg-[#1f7a55] text-white" : b > 0 ? "bg-[#1f7a86] text-white" : "text-cocoa bg-[#f3e7cf]"}`}
                  data-testid={`listen-best-${i}`}
                  data-value={b}
                >
                  <RubyText text={t("listenList.lineNo", { n: i + 1 })} /> {b}%
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      {/* 聞いて いる 間、下の 札の うしろから 出る ネクマックス（はじめる 前は 札に かくれる） */}
      <img
        src={`${import.meta.env.BASE_URL}img/nexmax/listen.webp`}
        alt=""
        className="absolute bottom-[calc(clamp(300px,46vh,340px)+0.4rem)] left-1/2 h-24 w-24 -translate-x-1/2 object-contain max-md:hidden"
      />
      <LineListeningPanel listeningId={file.id} practice onDone={() => navigate("/listen")} />
      <WordCard />
    </main>
  );
}
