import type { Quest } from "@/content/schema";
import { t } from "@/lib/t";
import type { QuestState } from "@/lib/quest/state";
import { RubyText } from "@/ui/RubyText";
import { PlayerFace, playerSprite, questIcon } from "./quest-art";
import { QuestButton, QuestWindow } from "./quest-window";

/**
 * 終わりの 画面（academy の quest-result.tsx の 写し）。
 *
 * 言葉は 原典の まま。倒れたら「GAME OVER」「クエストは 失敗した…」（academy で 2026-10-21 に tomy さんが
 * 「無理して ポジティブっぽく するのは 気持ち悪い」として 原典に 戻した）。結果は はっきり 書き（必ず守るルール 1）、
 * 次に する ことは「やり直す（コンティニュー）」の ボタンで 示す。
 */
export function QuestResult({
  quest,
  state,
  onRestart,
  onContinue,
}: {
  quest: Quest;
  state: QuestState;
  onRestart: () => void;
  /** 倒れた あとの「やり直す」（反省クイズへ）。クリアの ときは 出さない。 */
  onContinue: () => void;
}) {
  const cleared = state.status.kind === "cleared";

  return (
    <div className="qx-end" data-quest="result">
      <QuestWindow className="!px-4 !py-5 text-center">
        <ul className="flex flex-wrap items-end justify-center gap-2" aria-hidden>
          {state.players.map((player) => (
            <li key={player.id}>
              <img
                className={`qx-px h-16 w-16 ${cleared ? "animate-bounce" : "opacity-70"}`}
                src={playerSprite(player)}
                alt=""
              />
            </li>
          ))}
        </ul>
        <h2 className={`qx-end-title mt-3 ${cleared ? "text-[#ffd84a]" : "text-[#ff6464]"}`}>
          {cleared ? "PROJECT CLEAR!" : "GAME OVER"}
        </h2>
        <p className="qx-t mt-3 text-sm leading-relaxed">
          <RubyText
            text={t(cleared ? "library.quest.result.clear" : "library.quest.result.over")}
          />
        </p>

        <p className="mt-4 text-xl">
          <RubyText
            text={t("library.quest.result.phases", {
              n: state.clearedPhases,
              total: quest.phases.length,
            })}
          />
        </p>
      </QuestWindow>

      <QuestWindow
        title={<RubyText text={t("library.quest.result.status")} />}
        className="!px-3 !pt-5 !pb-3"
      >
        <ul className="qx-stats">
          <li>
            <span className="flex items-center gap-2 text-[#8d96b4]">
              <img className="qx-px" src={questIcon("coin")} alt="" />
              <RubyText text={t("library.quest.result.balance")} />
            </span>
            <span className="text-[#ffd84a]">
              <RubyText text={t("library.quest.result.man", { n: state.budget })} />
            </span>
          </li>
          {cleared && state.relief > 0 ? (
            <li>
              <span className="flex items-center gap-2 text-[#8d96b4]">
                <img className="qx-px" src={questIcon("coin")} alt="" />
                <RubyText text={t("library.quest.result.relief")} />
              </span>
              <span className="text-[#ff6464]">
                <RubyText text={`- ${t("library.quest.result.man", { n: state.relief })}`} />
              </span>
            </li>
          ) : null}
          {cleared ? (
            // 原典の「真の 最終利益」＝ 残高から 特別救済で もらった ぶんを 引いた もの
            <li>
              <span className="flex items-center gap-2 text-white">
                <img className="qx-px" src={questIcon("coin")} alt="" />
                <RubyText text={t("library.quest.result.profit")} />
              </span>
              <span
                className={state.budget - state.relief >= 0 ? "text-[#74e886]" : "text-[#ff6464]"}
              >
                <RubyText
                  text={t("library.quest.result.man", { n: state.budget - state.relief })}
                />
              </span>
            </li>
          ) : null}
          <li>
            <span className="flex items-center gap-2 text-[#8d96b4]">
              <img className="qx-px" src={questIcon("star")} alt="" />
              <RubyText text={t("library.quest.result.exp")} />
            </span>
            <span className="text-[#8ccdff]">{state.teamExp}</span>
          </li>
          <li>
            <span className="flex items-center gap-2 text-[#8d96b4]">
              <img className="qx-px" src={questIcon("bug")} alt="" />
              {t("library.quest.bugs")}
            </span>
            <span className="text-[#cfa6ff]">{state.hiddenRisk}</span>
          </li>
        </ul>

        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {state.players.map((player) => (
            <li key={player.id} className="flex items-center gap-2 border border-[#262d47] p-2">
              <PlayerFace player={player} size={30} />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between text-xs">
                  <span className="truncate">{player.name}</span>
                  <span className="whitespace-nowrap text-[#ffd84a]">Lv{player.level}</span>
                </span>
                <span className="flex justify-between text-[11px] text-[#8d96b4]">
                  <span>
                    HP <span className="text-[#74e886]">{player.hp}</span>
                  </span>
                  <span>
                    EXP <span className="text-[#8ccdff]">{player.exp}</span>
                  </span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </QuestWindow>

      {cleared ? (
        <QuestButton tone="blue" data-quest="restart" onClick={onRestart}>
          <RubyText text={t("library.quest.result.again")} />
        </QuestButton>
      ) : (
        <div className="grid gap-3">
          {/* 原典の「やり直す（コンティニュー）」。外した 問題の 反省クイズを 解くと、倒れた 人が 全回復して その 場面の 最初から */}
          <QuestButton tone="primary" data-quest="continue" onClick={onContinue}>
            <RubyText text={t("library.quest.result.continue")} />
          </QuestButton>
          <QuestButton data-quest="restart" onClick={onRestart} className="w-full !py-2">
            <RubyText text={t("library.quest.result.restart")} />
          </QuestButton>
        </div>
      )}
    </div>
  );
}
