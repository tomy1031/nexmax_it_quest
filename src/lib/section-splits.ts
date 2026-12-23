/**
 * あとから 分けた 場面。入社式の 会場（s15-hall）は、2026-12-22 に 3つに 分けた（docs/design/01_ステージ1.md）。
 * 分ける 前に 終えた 人の 記録には、新しい 場面の 印が 無い。分けた 後ろの 場面（next）に 入って いれば、
 * 新しい 場面も 終えた ことに する（「まだ」や、クリアの 取り消しに 見えない ように）。
 */
const SPLITS: Readonly<Record<string, { from: string; added: readonly string[]; next: string }>> = {
  // 朝礼の あとに「ゲームの 世界」と「滝の 地図」を 足して、配属の 場面を 4つに 分けた（2026-12-23。docs/design/24_レクチャーの時間.md §3）
  stage3: {
    from: "s01-haizoku",
    added: ["s01-taki", "s01-chizu", "s01-shirabe"],
    next: "s02-team",
  },
  // 会う 前の 準備の あとに、金曜の「ミーティングの 練習」を 足した（2026-12-23。§11）
  youken: { from: "s04-research", added: ["s04b-renshu"], next: "s05-meeting" },
  stage1: { from: "s15-hall", added: ["s15-shacho", "s15-jiko"], next: "s16-jugyo" },
};

/**
 * 終えた 場面の id に、分ける 前の 記録から 分かる 分を 足す。
 * entered は 入った ことの ある 場面（まだ 終えて いない 今の 場面も 入れる）。
 */
export function withSplitSections(
  stageId: string,
  done: readonly string[],
  entered: readonly string[] = done,
): readonly string[] {
  const split = SPLITS[stageId];
  if (!split || !done.includes(split.from)) return done;
  if (!done.includes(split.next) && !entered.includes(split.next)) return done;
  const missing = split.added.filter((id) => !done.includes(id));
  return missing.length > 0 ? [...done, ...missing] : done;
}

/**
 * ステージの 最後の 後ろに あとから 足した 場面。足す 前に 終えた 人の 記録には 印が 無い。
 * 先生の 画面の「クリア」は これを 除いて 数える（足した 日に、終えた 人が「まだ」に もどらない ように）。
 * 学生ごとの 表の ます目では、遊んで いない 場面は「まだ」の まま 見える。
 */
export const ADDED_LATER: Readonly<Record<string, readonly string[]>> = {
  // 家での そなえ（2026-12-23。docs/design/08_ランチと飲み会.md §5-6）
  bosai: ["s05-ie"],
  // 本人限定受取・置き配（2026-12-23。§5-7）
  yubin: ["s05-honnin", "s06-okihai"],
  // 社内コンペの 練習（2026-12-23。docs/design/24_レクチャーの時間.md §11）
  "ido-kikaku": ["s04-renshu"],
};

/** クリアを 数える ときの 場面（あとから 足した 物を 除く）。 */
export function clearSections(stageId: string, ids: readonly string[]): string[] {
  const later = ADDED_LATER[stageId] ?? [];
  return ids.filter((id) => !later.includes(id));
}
