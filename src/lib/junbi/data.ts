import json from "@content/junbi.json";
import type { JunbiFile } from "@/content/schema";
import type { GameConfig, GameWord } from "@/lib/junbi/game";

/** パソコンの 準備の 教材（content/junbi.json。docs/design/36_パソコンの準備.md）。 */
export const JUNBI = json as unknown as JunbiFile;

export const gameWord = (id: string): GameWord => {
  const w = JUNBI.game.words[id]!;
  return { id, word: w.word, en: w.en };
};

export function gameConfig(opts: { listenOnly: boolean; voice: boolean }): GameConfig {
  return {
    levels: JUNBI.game.levels.map((l) => ({
      words: l.words.map(gameWord),
      rocks: l.rocks,
      listen: l.listen,
    })),
    boss: JUNBI.game.boss.map(gameWord),
    pool: Object.keys(JUNBI.game.words).map(gameWord),
    near: JUNBI.game.near,
    ...opts,
  };
}
