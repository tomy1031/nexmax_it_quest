import { REMOVED_SECTIONS } from "@/lib/section-removed";

/**
 * あとから 分けた 場面。入社式の 会場（s15-hall）は、2026-12-22 に 3つに 分けた（docs/design/01_ステージ1.md）。
 * 分ける 前に 終えた 人の 記録には、新しい 場面の 印が 無い。分けた 後ろの 場面（next）に 入って いれば、
 * 新しい 場面も 終えた ことに する（「まだ」や、クリアの 取り消しに 見えない ように）。
 */
type Split = { from: string; added: readonly string[]; next: string };
const SPLITS: Readonly<Record<string, Split | readonly Split[]>> = {
  // 朝礼の あとに「ゲームの 世界」と「滝の 地図」を 足して、配属の 場面を 4つに 分けた（2026-12-23。docs/design/24_レクチャーの時間.md §3）
  stage3: {
    from: "s01-haizoku",
    added: ["s01-taki", "s01-chizu", "s01-shirabe"],
    next: "s02-team",
  },
  // 会う 前の 準備の あとに、金曜の「ミーティングの 練習」を 足した（2026-12-23。§11）
  // はじめに「パン屋の 悩みを 聞く」を 足した（2026-12-25。docs/design/16_社長の話.md §12）
  youken: [
    { from: "s01-mail", added: ["s00-panya"], next: "s02-rule" },
    { from: "s04-research", added: ["s04b-renshu"], next: "s05-meeting" },
  ],
  stage1: { from: "s15-hall", added: ["s15-shacho", "s15-jiko"], next: "s16-jugyo" },
  // 「公開する」2場面を はじめに 足した（2026-12-24）。前の 最後の 場面まで 終えた 人だけ
  mail: { from: "s04-kimaru", added: ["s00-miru", "s00-kokai"], next: "s04-kimaru" },
  // 「原因を 見つける」「次からの こと」を 間に 足した（2026-12-24）
  shogai: [
    { from: "s02-saigen", added: ["s02b-genin"], next: "s03-issue" },
    { from: "s04-fix", added: ["s04b-tsugi"], next: "s05-owabi" },
  ],
};

/**
 * 台本を 作り直して 場面の id が 変わった ステージ（2026-12-24）。done: 前の id → 今の id。
 * before: 前の はじめの 場面を 終えた 人は、その 前に 足した 場面も 終えた ことに する。
 * resume: 途中で やめた 人が「つづきから」始める 場面。
 */
const RENAMES: Readonly<
  Record<
    string,
    {
      done: Readonly<Record<string, string>>;
      before: Readonly<Record<string, readonly string[]>>;
      resume: Readonly<Record<string, string>>;
    }
  >
> = {
  denwa: {
    done: { "s01-denwa": "s02-denwa", "s02-memo": "s03-memo", "s03-modoru": "s04-modoru" },
    before: { "s01-denwa": ["s01-orei"] },
    resume: { "s01-denwa": "s01-orei", "s02-memo": "s03-memo", "s03-modoru": "s04-modoru" },
  },
  // 「読む」から「書く」に 中身が 全部 変わった。途中の 人は はじめから
  sekkei: {
    done: {
      "s01-ticket": "s01-hyo",
      "s02-yomu": "s02-ticket",
      "s03-awanai": "s03-mitsumori",
      "s04-naosu": "s04-kakunin",
    },
    before: {},
    resume: {
      "s01-ticket": "s01-hyo",
      "s02-yomu": "s01-hyo",
      "s03-awanai": "s01-hyo",
      "s04-naosu": "s01-hyo",
    },
  },
  review: {
    done: {
      "r01-read": "r03-read",
      "r02-fix": "r04-fix",
      "r03-reply": "r05-reply",
      "r04-merge": "r06-merge",
    },
    before: { "r01-read": ["r01-ai", "r02-naosu"] },
    resume: {
      "r01-read": "r01-ai",
      "r02-fix": "r04-fix",
      "r03-reply": "r05-reply",
      "r04-merge": "r06-merge",
    },
  },
};

/** 保存して ある「つづきの 場面」の id を、今の 台本の id に 直す（変わって いなければ そのまま）。 */
export function renamedSection(stageId: string, sectionId: string): string {
  const id = RENAMES[stageId]?.resume[sectionId] ?? sectionId;
  return REMOVED_SECTIONS[stageId]?.[id] ?? id;
}

function withRenamed(stageId: string, done: readonly string[]): readonly string[] {
  const rename = RENAMES[stageId];
  if (!rename) return done;
  const added = done
    .flatMap((id) => [...(rename.before[id] ?? []), ...(rename.done[id] ? [rename.done[id]] : [])])
    .filter((id) => !done.includes(id));
  return added.length > 0 ? [...done, ...added] : done;
}

/**
 * 終えた 場面の id に、分ける 前の 記録から 分かる 分を 足す。
 * entered は 入った ことの ある 場面（まだ 終えて いない 今の 場面も 入れる）。
 */
export function withSplitSections(
  stageId: string,
  done: readonly string[],
  entered: readonly string[] = done,
): readonly string[] {
  let out = withRenamed(stageId, done);
  for (const split of [SPLITS[stageId] ?? []].flat()) {
    if (!out.includes(split.from)) continue;
    if (!out.includes(split.next) && !entered.includes(split.next)) continue;
    const missing = split.added.filter((id) => !out.includes(id));
    if (missing.length > 0) out = [...out, ...missing];
  }
  return out;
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
  // お店からの ビデオ（2026-12-24）
  shogai: ["s07-video"],
};

/** クリアを 数える ときの 場面（あとから 足した 物を 除く）。 */
export function clearSections(stageId: string, ids: readonly string[]): string[] {
  const later = ADDED_LATER[stageId] ?? [];
  return ids.filter((id) => !later.includes(id));
}
