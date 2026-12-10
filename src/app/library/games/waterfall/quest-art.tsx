import type { QuestPhase } from "@/content/schema";
import { BASE_URL } from "@/lib/env";
import type { QuestPlayer } from "@/lib/quest/state";

/**
 * クエストの 絵 — **ドット絵の 置き場は ここ 1か所だけ**に 書く（academy の quest-art.tsx の 写し）。
 *
 * 絵は academy で Codex（image-gen-2）が 描いた ドット絵を、scripts/sync_quest.mjs で
 * `public/library/quest/` に 写した もの（手描きの SVG では 作らない。AGENTS.md 必ず守るルール6）。
 * - 背景 … 章ごとに 1枚（10枚）
 * - 相手役 … 場面ごとに 1枚（30枚）
 * - 仲間 … 性格タイプ × 男女の ネクマックス（32枚）。タイプが 無い 人は 水色の 元の 姿
 */
const DIR = `${BASE_URL}library/quest`;

const two = (n: number) => String(n).padStart(2, "0");

/** 場面の 名前（「第2章：…」）から 章の 番号を とる。 */
export function chapterOf(phase: Pick<QuestPhase, "name">): number {
  return Number(/第(\d+)章/.exec(phase.name)?.[1] ?? 1);
}

/** 章の はじめの 場面か（「(1/3)」）。章の 札を 出す 合図。 */
export function isChapterStart(phase: Pick<QuestPhase, "name">): boolean {
  return /\(1\//.test(phase.name);
}

export function chapterBackground(chapter: number): string {
  return `${DIR}/bg/ch${two(chapter)}.png`;
}

export function enemySprite(phaseId: number): string {
  return `${DIR}/enemy/p${two(phaseId)}.png`;
}

export const WATERFALL_MAP = `${DIR}/waterfall.png`;

/** 予算・たまったバグ・体力・EXP の しるし。 */
const QUEST_ICON = {
  coin: `${DIR}/ui/coin.png`,
  bug: `${DIR}/ui/bug.png`,
  heart: `${DIR}/ui/heart.png`,
  star: `${DIR}/ui/star.png`,
} as const;

export function questIcon(name: keyof typeof QUEST_ICON): string {
  return QUEST_ICON[name];
}

/** 会話の 話し手（`hero` は 遊ぶ 人なので ここには 無い。`system` は 顔を 出さない）。 */
export type QuestSpeaker = "god" | "yamada" | "engineer";

/** 話し手の 名前（content/ui.json の キー）。 */
export const SPEAKER_NAME = {
  god: "library.quest.speaker.god",
  yamada: "library.quest.speaker.yamada",
  engineer: "library.quest.speaker.engineer",
} as const satisfies Record<QuestSpeaker, string>;

/** 話し手と 相手役の 絵の 対応。 */
const SPEAKER_ENEMY: Record<QuestSpeaker, QuestPhase["enemy"]["art"]> = {
  god: "angel",
  yamada: "yamada",
  engineer: "engineer",
};

/** 話し手の ふだんの 顔（場面の 相手役で ない とき）。 */
const SPEAKER_PLAIN: Record<QuestSpeaker, string> = {
  god: `${DIR}/enemy/angel.png`,
  yamada: `${DIR}/enemy/p01.png`,
  engineer: `${DIR}/enemy/engineer.png`,
};

/** 登場人物の ふだんの 姿（STORY の 紹介に 使う）。 */
export function plainSpeakerSprite(speaker: QuestSpeaker): string {
  return SPEAKER_PLAIN[speaker];
}

/** 会話の 顔。その 場面の 相手役が 話す ときは 場面の 絵（気分が そろう）、ほかの 人は ふだんの 顔。 */
export function speakerSprite(speaker: QuestSpeaker, phase: QuestPhase): string {
  if (phase.enemy.art === SPEAKER_ENEMY[speaker]) return enemySprite(phase.id);
  return SPEAKER_PLAIN[speaker];
}

/**
 * 遊ぶ 人の ドット絵 — その人の ネクマックス。タイプが 無い 人は 水色の 元の ネクマックス。
 * 4文字コード（ISTJ 等）は 画面に 1文字も 出さない（ファイルの 名前に 使うだけ）。
 */
export function playerSprite(player: Pick<QuestPlayer, "type" | "gender">): string {
  const file = player.type ? `${player.type}${player.gender === "female" ? "_f" : ""}` : "base";
  return `${DIR}/nexmax/${file}.png`;
}

/** 顔だけを 四角く 切りぬいて 見せる（名簿・PARTY・会話）。 */
export function SpriteFace({
  src,
  focus = "55% 36%",
  size,
  className = "",
}: {
  src: string;
  focus?: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`qx-face ${className}`}
      style={{
        backgroundImage: `url(${src})`,
        backgroundPosition: focus,
        ...(size ? { width: size, height: size } : {}),
      }}
    />
  );
}

/** 相手役の 顔の 切りぬき位置。 */
export function enemyFocus(art: QuestPhase["enemy"]["art"]): string {
  return art === "angel" ? "50% 40%" : "50% 8%";
}

/** 話し手の 顔の 切りぬき位置。 */
export function speakerFocus(speaker: QuestSpeaker): string {
  return enemyFocus(SPEAKER_ENEMY[speaker]);
}

/** 遊ぶ 人の 顔（ネクマックスの ドット絵を 切りぬく）。 */
export function PlayerFace({
  player,
  size = 32,
  className = "",
}: {
  player: Pick<QuestPlayer, "type" | "gender">;
  size?: number;
  className?: string;
}) {
  return <SpriteFace src={playerSprite(player)} size={size} className={className} />;
}
