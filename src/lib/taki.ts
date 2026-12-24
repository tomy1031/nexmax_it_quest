import takiJson from "@content/taki.json";
import type { TakiData, TakiIssue, TakiScene, TakiStep, TakiTalk } from "@/content/schema";

/**
 * ウォーターフォールの 時間（docs/design/24_レクチャーの時間.md）の 計算だけ（画面に よらない。tests/taki.test.ts）。
 *
 * - 授業用の 10の 場面: 選んだ ことを 覚えて おき、あとの 場面の 文が 変わる。
 *   先に 決めなかった こと・聞かなかった ことは、テストの 章で まとめて 出て くる（issuesOf）。
 * - どの 選び方でも 最後まで 進める。点数は 無い（人を くらべない）。
 * - かべの 滝の 地図: どの ステージが どの 段か（markOf）。決めて いる のは content/taki.json の stages だけ。
 */
export const TAKI = takiJson as unknown as TakiData;
export const MAX_PLAYERS = 4;
/** 終わりの 番号の 名前（src/lib/test-code.ts の testCode に 渡す）。 */
export const TAKI_CODE_ID = "taki";

/** 端末に 残す 記録。scene は いまの 場面（0〜9。10 は 終わり）。 */
export interface TakiGame {
  names: string[];
  scene: number;
  /** 場面の id → 選んだ 答えの id。 */
  picks: Record<string, string>;
  /** 1人の とき: 場面の id → 選んだ 理由（声か 打った 文）。 */
  reasons: Record<string, string>;
}

export const newGame = (names: readonly string[]): TakiGame => ({
  names: names.slice(0, MAX_PLAYERS),
  scene: 0,
  picks: {},
  reasons: {},
});

export const isEnd = (g: TakiGame): boolean => g.scene >= TAKI.scenes.length;
export const sceneOf = (g: TakiGame): TakiScene | undefined => TAKI.scenes[g.scene];
/** 番の 人（場面ごとに 1人ずつ 回る）。 */
export const turnOf = (g: TakiGame): number => g.scene % Math.max(1, g.names.length);
/** 会話の 中の「遊ぶ 人」（番の 人の 次の 人から 順番）。 */
export const speakerOf = (g: TakiGame, nth: number): number =>
  (g.scene + 1 + nth) % Math.max(1, g.names.length);

type When = { if?: string[]; unless?: string[] };
const fits = (w: When, flags: ReadonlySet<string>): boolean =>
  (w.if ?? []).every((f) => flags.has(f)) && !(w.unless ?? []).some((f) => flags.has(f));

/** テストで 見つかる 困った こと（上の 段で 決める はずだった 物から）。 */
export function issuesOf(g: TakiGame): TakiIssue[] {
  const flags = new Set(Object.values(g.picks));
  return TAKI.issues.filter((i) => fits(i, flags));
}

export interface TestPlan {
  /** 全部 直すのに かかる 日。 */
  fix: number;
  /** 約束の 日までに 直せる 日。 */
  rest: number;
  /** 約束の 日から おくれた 日（直し方を 選んだ あと）。 */
  late: number;
  /** 直さないで 出した 物。 */
  left: TakiIssue[];
}

export function planOf(g: TakiGame): TestPlan {
  const issues = issuesOf(g);
  const sum = (list: TakiIssue[]) => list.reduce((n, i) => n + i.days, 0);
  const rest = TAKI.days[g.picks.s5 ?? ""] ?? 0;
  const how = g.picks.s8;
  const fixed = how === "s8-zenbu" ? issues : how === "s8-hitotsu" ? issues.slice(0, 1) : [];
  return {
    fix: sum(issues),
    rest,
    late: Math.max(0, sum(fixed) - rest),
    left: how ? issues.slice(fixed.length) : [],
  };
}

/** 文を 出すか 決める しるし（選んだ 答えの id ＋ 計算で 出る spare・late・many・left）。 */
export function flagsOf(g: TakiGame): Set<string> {
  const flags = new Set(Object.values(g.picks));
  const plan = planOf(g);
  if (plan.rest > 0) flags.add("spare");
  if (plan.late > 0) flags.add("late");
  if (issuesOf(g).length > 1) flags.add("many");
  if (plan.left.length > 0) flags.add("left");
  return flags;
}

const say = (g: TakiGame, text: string): string => {
  const p = planOf(g);
  return text
    .replace("%fix%", String(p.fix))
    .replace("%rest%", String(p.rest))
    .replace("%late%", String(p.late));
};

/** いまの 場面で 出す 会話（困った ことは「お客さま」の 文に して 中に 入れる）。 */
export function linesOf(g: TakiGame): TakiTalk[] {
  const scene = sceneOf(g);
  if (!scene) return [];
  const flags = flagsOf(g);
  return scene.lines.flatMap((l): TakiTalk[] => {
    if ("show" in l)
      return (l.show === "issues" ? issuesOf(g) : planOf(g).left).map((i) => ({
        who: "guest",
        text: i.text,
      }));
    return fits(l, flags) ? [{ ...l, text: say(g, l.text) }] : [];
  });
}

/** いまの 場面で 選べる 答え。 */
export function optionsOf(g: TakiGame) {
  const flags = flagsOf(g);
  return (sceneOf(g)?.options ?? []).filter((o) => fits(o, flags));
}

/** 選んだ あとの 会話（まだ 選んで いない ときは 空）。 */
export function resultOf(g: TakiGame): TakiTalk[] {
  const scene = sceneOf(g);
  const option = scene?.options.find((o) => o.id === g.picks[scene.id]);
  if (!option) return [];
  const flags = flagsOf(g);
  return option.lines.filter((l) => fits(l, flags)).map((l) => ({ ...l, text: say(g, l.text) }));
}

export type TakiAction =
  { type: "pick"; option: string } | { type: "reason"; text: string } | { type: "next" };

/** 1手 進める。選びなおしは できない（起きた ことが 残る）。 */
export function step(g: TakiGame, a: TakiAction): TakiGame {
  const scene = sceneOf(g);
  if (!scene) return g;
  const picked = g.picks[scene.id];
  switch (a.type) {
    case "pick":
      if (picked || !optionsOf(g).some((o) => o.id === a.option)) return g;
      return { ...g, picks: { ...g.picks, [scene.id]: a.option } };
    case "reason":
      return picked ? { ...g, reasons: { ...g.reasons, [scene.id]: a.text } } : g;
    case "next":
      return picked ? { ...g, scene: g.scene + 1 } : g;
  }
}

/** 終わりの まとめの 1行（場面の 名前・選んだ 答え・そこから 出た 困った こと）。 */
export function recapOf(g: TakiGame) {
  const issues = issuesOf(g);
  return TAKI.scenes.map((s) => ({
    id: s.id,
    name: s.name,
    pick: s.options.find((o) => o.id === g.picks[s.id])?.text ?? "",
    issues: issues.filter((i) => i.back === s.id),
  }));
}

// ── かべの 滝の 地図 ──

export interface TakiMark {
  /** 印が ある 段。 */
  at: number;
  /** 上に もどる 前の 段（もどって いない ときは null）。 */
  from: number | null;
  /** どの 仕事の 段か（採用ページ・予約の ページ。無い ステージも ある）。 */
  page?: string;
}

const stepNo = (id: string): number => TAKI.steps.findIndex((s) => s.id === id);

/** この ステージ・この 場面の 印。地図が まだ 無い（はる 前の）所では null。 */
export function markOf(stageId: string, sectionId: string): TakiMark | null {
  const row = TAKI.stages.find(
    (r) => r.stage === stageId && (!r.sections || r.sections.includes(sectionId)),
  );
  if (!row) return null;
  const mark: TakiMark = { at: stepNo(row.step), from: row.from ? stepNo(row.from) : null };
  return row.page ? { ...mark, page: row.page } : mark;
}

export const stepAt = (i: number): TakiStep => TAKI.steps[i]!;
