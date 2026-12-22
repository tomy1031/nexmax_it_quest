/**
 * あとから 分けた 場面。入社式の 会場（s15-hall）は、2026-12-22 に 3つに 分けた（docs/design/01_ステージ1.md）。
 * 分ける 前に 終えた 人の 記録には、新しい 場面の 印が 無い。分けた 後ろの 場面（next）に 入って いれば、
 * 新しい 場面も 終えた ことに する（「まだ」や、クリアの 取り消しに 見えない ように）。
 */
const SPLITS: Readonly<Record<string, { from: string; added: readonly string[]; next: string }>> = {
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
