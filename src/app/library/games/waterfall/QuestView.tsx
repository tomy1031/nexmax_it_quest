import { useCallback, useRef, useState } from "react";
import type { Quest } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { t } from "@/lib/t";
import { clearQuestLocal, readQuestLocal, saveQuestLocal } from "@/lib/quest/save";
import {
  createQuestState,
  currentPhase,
  isGoodOption,
  questReducer,
  reflectionPhase,
  type QuestAction,
  type QuestMember,
  type QuestState,
} from "@/lib/quest/state";
import { RubyText } from "@/ui/RubyText";
import { PlayerFace } from "./quest-art";
import { QuestButton, QuestWindow } from "./quest-window";
import { QuestPlay } from "./QuestPlay";
import { QuestResult } from "./QuestResult";
import { QuestSetup } from "./QuestSetup";

/**
 * クエストの 司令塔（academy の quest-view.tsx の 写し）。
 *
 * 画面は ルーティングせず、1つの 部品の 中で 切り替える（ゲームの 途中で URL が 変わると、戻る ボタンで 状態が 割れる）。
 *
 * ## 保存（academy から 変えた 所）
 * academy は「1手ごとに 端末・節目だけ DB（quest_saves）」。ライブラリは **端末だけ**（`src/lib/quest/save.ts`）。
 * 選んだ 答えだけは、先生の 画面の ために 送る（logPick。docs/design/05_先生の画面.md §7）。
 */
export function QuestView({ quest }: { quest: Quest }) {
  const [state, setState] = useState<QuestState | null>(null);
  /** つづきが 見つかった ときの 分かれ道。 */
  const [resume, setResume] = useState<{
    members: readonly QuestMember[];
    saved: QuestState;
  } | null>(null);

  /* 進行は ref にも 持つ。保存は 状態更新関数の 中で しない（React は 更新関数を 2度 呼ぶ ことが ある） */
  const stateRef = useRef<QuestState | null>(null);
  const membersRef = useRef<readonly string[]>([]);

  const begin = useCallback((next: QuestState, memberIds: readonly string[]) => {
    stateRef.current = next;
    membersRef.current = memberIds;
    setState(next);
    setResume(null);
    saveQuestLocal(next, memberIds);
  }, []);

  /** えらび終わった。つづきが あれば 分かれ道を 出し、無ければ そのまま 始める。 */
  const onStart = useCallback(
    (members: readonly QuestMember[]) => {
      const memberIds = members.map((member) => member.id);
      const saved = readQuestLocal(quest, memberIds);
      if (saved && saved.status.kind === "playing") {
        membersRef.current = memberIds;
        setResume({ members, saved });
        return;
      }
      begin(createQuestState(quest, members), memberIds);
    },
    [begin, quest],
  );

  const dispatch = useCallback(
    (action: QuestAction) => {
      const current = stateRef.current;
      if (!current) return;
      const next = questReducer(quest, current, action);
      if (next === current) return;
      logPick(quest, current, action);
      stateRef.current = next;
      setState(next);
      // 1手ごとに 端末へ（通信しない）
      saveQuestLocal(next, membersRef.current);
    },
    [quest],
  );

  const restart = useCallback(() => {
    clearQuestLocal(quest.id, membersRef.current);
    stateRef.current = null;
    setState(null);
    setResume(null);
  }, [quest.id]);

  if (resume) {
    return (
      <ResumeChoice
        resume={resume}
        onResume={() => begin(resume.saved, membersRef.current)}
        onFresh={() => {
          clearQuestLocal(quest.id, membersRef.current);
          begin(createQuestState(quest, resume.members), membersRef.current);
        }}
      />
    );
  }
  if (!state) return <QuestSetup title={quest.title} onStart={onStart} />;
  if (state.status.kind !== "playing" && state.event === null) {
    return (
      <QuestResult
        quest={quest}
        state={state}
        onRestart={restart}
        onContinue={() => dispatch({ type: "continue" })}
      />
    );
  }
  return <QuestPlay quest={quest} state={state} dispatch={dispatch} />;
}

/** 4択・反省クイズで 選んだ 答えを、先生の 画面へ（いい手 = 正解）。 */
function logPick(quest: Quest, state: QuestState, action: QuestAction) {
  if (action.type !== "choose" && action.type !== "reflect") return;
  const reflect = action.type === "reflect";
  const phase = reflect ? reflectionPhase(quest, state) : currentPhase(quest, state);
  const option = phase?.options[action.optionIndex];
  if (!phase || !option) return;
  logAnswer({
    kind: "choice",
    itemId: `quest:${quest.id}:${phase.id}${reflect ? ":again" : ""}`,
    label: phase.question,
    answer: option.text,
    result: isGoodOption(option) ? "ok" : "ng",
    where: { stageId: "library", sectionId: "quest" },
  });
}

/** つづきが 見つかった ときの 分かれ道（同じ 組なら 同じ セーブに 戻る）。 */
function ResumeChoice({
  resume,
  onResume,
  onFresh,
}: {
  resume: { members: readonly QuestMember[]; saved: QuestState };
  onResume: () => void;
  onFresh: () => void;
}) {
  return (
    <div className="flex items-center justify-center px-2 py-8">
      <QuestWindow title="CONTINUE" className="w-full max-w-md !px-4 !py-4">
        <h2 className="text-xl tracking-widest text-[#ffd84a]">
          <RubyText text={t("library.quest.resume.title")} />
        </h2>
        <p className="qx-t mt-2 text-sm">
          <RubyText text={t("library.quest.resume.from", { n: resume.saved.clearedPhases + 1 })} />
        </p>

        <ul className="mt-4 flex flex-wrap gap-3">
          {resume.saved.players.map((player) => (
            <li key={player.id} className="flex items-center gap-2">
              <PlayerFace player={player} size={28} />
              <span className="text-sm">{player.name}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col gap-3">
          <QuestButton tone="blue" data-quest="resume" onClick={onResume}>
            <RubyText text={t("library.quest.resume.continue")} />
          </QuestButton>
          <QuestButton data-quest="fresh" onClick={onFresh} className="w-full !py-2">
            <RubyText text={t("library.quest.resume.fresh")} />
          </QuestButton>
        </div>
      </QuestWindow>
    </div>
  );
}
