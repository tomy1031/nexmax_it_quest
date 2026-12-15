import { t, type UiKey } from "@/lib/t";
import type { AreaTheme, BuildingKind } from "@/three/town-layout";

/**
 * ステージ選択の 並び・エリア・開く 条件（docs/design/12_1日目の流れ.md §2）。
 * 並びを 変える ときは、この ファイルの STAGE_ORDER と AREAS だけを 変える（画面・3D の 町・番号は ここから 作る）。
 * 画面に よらない 計算だけ（tests/stage-order.test.ts）。
 */

/** 町の 建物（= ステージの カード）の id。保存の データの id（save）とは 別（今までの 画面の id を 変えない）。 */
export type StageTab =
  | 1
  | 2
  | 3
  | "security"
  | "irai"
  | "ticket"
  | "kintai"
  | "yukyu"
  | "toritsugi"
  | "life"
  | "life2"
  | "nomikai"
  | "kaerimichi"
  | "konbini"
  | "supermarket"
  | "kusuri"
  | "byoin"
  | "yakusho"
  | "ginko"
  | "gomi"
  | "bosai"
  | "yubin"
  | "kyuryo"
  | "ame"
  | "shogai"
  | "nippo"
  | "review"
  | "denwa"
  | "shitsumon"
  | "mail"
  | "kyoto"
  | "skillsheet";

export interface AreaDef {
  id: AreaTheme;
  badgeKey: UiKey;
  subKey: UiKey;
  /** エリアの 札の 絵（public/ 以下。足りない 絵は docs/gemini/ライブラリの見た目の相談.md）。 */
  iconImg: string;
  tint: string;
  accent: string;
}

/**
 * エリア（前から 順に。1つの エリアは 6けんまで）。日と 週で 分ける（docs/design/13_週ごとの並び.md §3）。
 * 仕事（IT）が 本筋で、生活の 出来事は その 合間・週末。週末の 観光が できたら、その 週の あとに エリアを 足す。
 */
export const AREAS: readonly AreaDef[] = [
  {
    id: "day1",
    badgeKey: "select.area1",
    subKey: "select.area1Sub",
    iconImg: "img/ui/area-onboarding.webp",
    tint: "bg-[#fff1f6]/92 border-[#f4bfd4]",
    accent: "#e25884",
  },
  {
    id: "day1pm",
    badgeKey: "select.area2",
    subKey: "select.area2Sub",
    iconImg: "img/ui/area-work.webp",
    tint: "bg-[#fff6e8]/92 border-[#f3d1a2]",
    accent: "#d9822b",
  },
  {
    id: "week1",
    badgeKey: "select.area3",
    subKey: "select.area3Sub",
    iconImg: "img/ui/area-team.webp",
    tint: "bg-[#eefbf3]/92 border-[#b5e6c8]",
    accent: "#219c6a",
  },
  {
    id: "week1end",
    badgeKey: "select.area4",
    subKey: "select.area4Sub",
    iconImg: "img/ui/area-life.webp",
    tint: "bg-[#fff8ec]/92 border-[#f0d3a5]",
    accent: "#d97a26",
  },
  {
    id: "week2",
    badgeKey: "select.area5",
    subKey: "select.area5Sub",
    iconImg: "img/ui/area-kurashi.webp",
    tint: "bg-[#eef7ff]/92 border-[#b8dcfa]",
    accent: "#2d87d0",
  },
  {
    id: "weekend2",
    badgeKey: "select.area6",
    subKey: "select.area6Sub",
    // 鳥居の 絵は まだ 無い（docs/gemini/ に 相談を まとめる）。それまでは 生活の 絵を 使う
    iconImg: "img/ui/area-life.webp",
    tint: "bg-[#fff0ec]/92 border-[#f5c3b6]",
    accent: "#d6533c",
  },
  {
    id: "week3",
    badgeKey: "select.area7",
    subKey: "select.area7Sub",
    iconImg: "img/ui/area-life.webp",
    tint: "bg-[#f3f0ff]/92 border-[#cfc5f2]",
    accent: "#7a5bd0",
  },
  {
    id: "later",
    badgeKey: "select.area8",
    subKey: "select.area8Sub",
    iconImg: "img/ui/area-team.webp",
    tint: "bg-[#eefaf8]/92 border-[#b3e3dc]",
    accent: "#2a9a8c",
  },
];

/**
 * 1つの エリアに 置ける ステージの 数（3D の 曲がり道と 一覧が 崩れない 数）。
 * 2週目に「はじめての チケット」を 足して 7 に した（layoutAreaPath は 8けんまで 並べられる。docs/design/20_はじめてのチケット.md §2）。
 */
export const AREA_MAX = 7;

export interface StageNode {
  tab: StageTab;
  /** 保存の データ（useGame の stages）の id。変えない。 */
  save: string;
  area: AreaTheme;
  /** この どれかを クリアすると 開く。null = はじめから 開いて いる。 */
  after: readonly StageTab[] | null;
  labelKey: UiKey;
  icon: string;
  roof: string;
  wall: string;
  kind: BuildingKind;
  /** 店で 見つけた ことばの 数を 出す（07 の D5）。 */
  words?: boolean;
  /** 上級の ステージの 保存の id。 */
  adv?: string;
  lanterns?: boolean;
}

/**
 * ステージの 並び（docs/design/13_週ごとの並び.md §3 の 表の 順。日と 週の 順に 1本の 道）。
 * まだ 無い ステージ（3週目の 奈良・5月の 神戸）は、それぞれの PR で ここに 1つ 足す（docs/design/13_週ごとの並び.md §8）。
 * 足す ときは、その ステージの after を「1つ 前」に し、その 次の ステージの after を 足した ステージに 直す。
 * 並びを 変えても、前の 並びで 進んで いた 人の 所は 閉じない（LEGACY_ORDER と stageStates）。
 */
export const STAGE_ORDER: readonly StageNode[] = [
  // エリア1 1日目：入社と 研修（朝の 電車 → 入社式 → ランチ → 午後の 最初は 研修。tomy さん 2026-12-12）
  {
    tab: 1,
    save: "stage1",
    area: "day1",
    after: null,
    labelKey: "select.tabStage1",
    icon: "🚉",
    roof: "#e0745f",
    wall: "#fff4df",
    kind: "flat",
  },
  {
    tab: "life",
    save: "lunch",
    area: "day1",
    after: [1],
    labelKey: "select.tabLunch",
    icon: "🍱",
    roof: "#d15a42",
    wall: "#fdecd4",
    kind: "shop",
    words: true,
    adv: "lunch-adv",
  },
  {
    tab: "security",
    save: "security",
    area: "day1",
    after: ["life"],
    labelKey: "select.tabSecurity",
    icon: "🔒",
    roof: "#3d5a80",
    wall: "#eaf0f7",
    kind: "flat",
  },

  // エリア2 1日目：はじめての 仕事（バグ探し → 先輩の 依頼 → 勤怠・退勤 → 帰りに コンビニ）
  {
    tab: 2,
    save: "stage2",
    area: "day1pm",
    after: ["security"],
    labelKey: "select.tabStage2",
    icon: "🏢",
    roof: "#4e8bc9",
    wall: "#e8f3fd",
    kind: "tall",
  },
  {
    tab: "irai",
    save: "irai",
    area: "day1pm",
    after: [2],
    labelKey: "select.tabIrai",
    icon: "📋",
    roof: "#2f5f8f",
    wall: "#eef4fb",
    kind: "flat",
  },
  {
    tab: "kintai",
    save: "kintai",
    area: "day1pm",
    after: ["irai"],
    labelKey: "select.tabKintai",
    icon: "⏰",
    roof: "#d9772b",
    wall: "#fff1e2",
    kind: "flat",
  },
  {
    tab: "konbini",
    save: "konbini",
    area: "day1pm",
    after: ["kintai"],
    labelKey: "select.tabKonbini",
    icon: "🏪",
    // コンビニの 店の 色（空色。konbini-parts の BRAND と 同じ。セブン-イレブンの 色に しない）
    roof: "#2f8fd6",
    wall: "#f2f8fd",
    kind: "flat",
    words: true,
  },

  // エリア3 1週目：仕事に なれる（2日目の 朝の 電話の 取り次ぎ → サンプルの 店 → 日報 → レビュー → SES の 面接 → 質問）
  {
    tab: "toritsugi",
    save: "toritsugi",
    area: "week1",
    after: ["konbini"],
    labelKey: "select.tabToritsugi",
    icon: "📞",
    roof: "#2a9d8f",
    wall: "#e7f7f4",
    kind: "flat",
  },
  {
    tab: "life2",
    save: "lunch2",
    area: "week1",
    after: ["toritsugi"],
    labelKey: "select.tabSample",
    icon: "🍝",
    roof: "#e8a13a",
    wall: "#fff7dc",
    kind: "shop",
    words: true,
  },
  {
    tab: "nippo",
    save: "nippo",
    area: "week1",
    after: ["life2"],
    labelKey: "select.tabNippo",
    icon: "📝",
    roof: "#e08a3c",
    wall: "#fff4e6",
    kind: "flat",
  },
  {
    tab: "review",
    save: "review",
    area: "week1",
    after: ["nippo"],
    labelKey: "select.tabReview",
    icon: "🔍",
    roof: "#725ec0",
    wall: "#f1ecfc",
    kind: "flat",
  },
  // SES：スキルシートと 面接（バグ探し・レビューで バグを 直した あとの、いちばん 早い 所。docs/design/13_週ごとの並び.md §13）
  {
    tab: "skillsheet",
    save: "skillsheet",
    area: "week1",
    after: ["review"],
    labelKey: "select.tabSkillsheet",
    icon: "📄",
    roof: "#3d5a8a",
    wall: "#f1f4fa",
    kind: "tall",
  },
  {
    tab: "shitsumon",
    save: "shitsumon",
    area: "week1",
    after: ["skillsheet"],
    labelKey: "select.tabShitsumon",
    icon: "💬",
    roof: "#3f82c4",
    wall: "#eaf2fc",
    kind: "flat",
    adv: "shitsumon-adv",
  },

  // エリア4 1週目：金曜日と 週末（5日目に 配属 → 夜は 歓迎会 → 帰りの 電車 → 日曜日の スーパー）
  {
    tab: 3,
    save: "stage3",
    area: "week1end",
    after: ["shitsumon"],
    labelKey: "select.tabStage3",
    icon: "🍵",
    roof: "#479e6c",
    wall: "#eaf8e5",
    kind: "shop",
    adv: "stage3-adv",
  },
  {
    tab: "nomikai",
    save: "nomikai",
    area: "week1end",
    after: [3],
    labelKey: "select.tabNomikai",
    icon: "🏮",
    roof: "#593b2e",
    wall: "#f5dec0",
    kind: "shop",
    words: true,
    adv: "nomikai-adv",
    lanterns: true,
  },
  {
    tab: "kaerimichi",
    save: "kaerimichi",
    area: "week1end",
    after: ["nomikai"],
    labelKey: "select.tabKaerimichi",
    icon: "🌙",
    roof: "#3a4d82",
    wall: "#e8eefc",
    kind: "flat",
  },
  {
    tab: "supermarket",
    save: "supermarket",
    area: "week1end",
    after: ["kaerimichi"],
    labelKey: "select.tabSuper",
    icon: "🛒",
    roof: "#de5a54",
    wall: "#fff4ed",
    kind: "flat",
    words: true,
  },

  // エリア5 2週目：お客さまと 手続き（仕事は チケット・メール・電話。生活は 区役所 → 銀行 → ごみ）
  {
    tab: "ame",
    save: "ame",
    area: "week2",
    after: ["supermarket"],
    labelKey: "select.tabAme",
    icon: "☔",
    roof: "#4c84b8",
    wall: "#eef5fc",
    kind: "flat",
  },
  // はじめての チケット（2週目の 月曜日の 朝礼 → 水曜日の レビュー。雨の 朝で 会社に 着いた あと。docs/design/20_はじめてのチケット.md §2）
  {
    tab: "ticket",
    save: "ticket",
    area: "week2",
    after: ["ame"],
    labelKey: "select.tabTicket",
    icon: "🎫",
    roof: "#2f5f8f",
    wall: "#eef4fb",
    kind: "tall",
  },
  {
    tab: "mail",
    save: "mail",
    area: "week2",
    after: ["ticket"],
    labelKey: "select.tabMail",
    icon: "✉️",
    roof: "#c2577a",
    wall: "#fdeef3",
    kind: "flat",
  },
  {
    tab: "denwa",
    save: "denwa",
    area: "week2",
    after: ["mail"],
    labelKey: "select.tabDenwa",
    icon: "☎️",
    roof: "#3394a3",
    wall: "#e6f6f8",
    kind: "flat",
    adv: "denwa-adv",
  },
  {
    tab: "yakusho",
    save: "yakusho",
    area: "week2",
    after: ["denwa"],
    labelKey: "select.tabYakusho",
    icon: "🏛️",
    roof: "#376796",
    wall: "#f5f2e9",
    kind: "tall",
    words: true,
  },
  {
    tab: "ginko",
    save: "ginko",
    area: "week2",
    after: ["yakusho"],
    labelKey: "select.tabGinko",
    icon: "🏦",
    roof: "#2f8560",
    wall: "#f4f2ea",
    kind: "tall",
    words: true,
  },
  {
    tab: "gomi",
    save: "gomi",
    area: "week2",
    after: ["ginko"],
    labelKey: "select.tabGomi",
    icon: "♻️",
    roof: "#4f9a6a",
    wall: "#fbf6e6",
    kind: "flat",
    words: true,
  },

  // エリア6 2週目の 週末（土曜日に 京都へ 日帰り。ひとりで 行き、月曜日の 朝に 先輩へ 話す。docs/design/13_週ごとの並び.md §6-1）
  {
    tab: "kyoto",
    save: "kyoto",
    area: "weekend2",
    after: ["gomi"],
    labelKey: "select.tabKyoto",
    icon: "⛩️",
    roof: "#d6533c",
    wall: "#fff3e6",
    kind: "shop",
    words: true,
  },

  // エリア7 3週目：体と 家の こと（風邪 → 病院 → 不在票）
  {
    tab: "kusuri",
    save: "kusuri",
    area: "week3",
    after: ["kyoto"],
    labelKey: "select.tabKusuri",
    icon: "💊",
    roof: "#3aa0d8",
    wall: "#f0fbff",
    kind: "shop",
    words: true,
  },
  {
    tab: "byoin",
    save: "byoin",
    area: "week3",
    after: ["kusuri"],
    labelKey: "select.tabByoin",
    icon: "🏥",
    roof: "#5bb8b0",
    wall: "#f3fbfa",
    kind: "shop",
    words: true,
  },
  {
    tab: "yubin",
    save: "yubin",
    area: "week3",
    after: ["byoin"],
    labelKey: "select.tabYubin",
    icon: "📮",
    roof: "#3f6fa3",
    wall: "#f4f6fa",
    kind: "flat",
    words: true,
  },

  // エリア8 5月から 秋へ（本番の エラー → はじめての 給料 → 有給休暇（10月）→ 地震の そなえ）
  {
    tab: "shogai",
    save: "shogai",
    area: "later",
    after: ["yubin"],
    labelKey: "select.tabShogai",
    icon: "🚨",
    roof: "#c74336",
    wall: "#fdedec",
    kind: "tall",
  },
  {
    tab: "kyuryo",
    save: "kyuryo",
    area: "later",
    after: ["shogai"],
    labelKey: "select.tabKyuryo",
    icon: "💴",
    roof: "#3f8f7a",
    wall: "#f4f8ee",
    kind: "tall",
    words: true,
  },
  {
    tab: "yukyu",
    save: "yukyu",
    area: "later",
    after: ["kyuryo"],
    labelKey: "select.tabYukyu",
    icon: "🌴",
    roof: "#2f6f5e",
    wall: "#eef8f2",
    kind: "flat",
  },
  {
    tab: "bosai",
    save: "bosai",
    area: "later",
    after: ["yukyu"],
    labelKey: "select.tabBosai",
    icon: "⛑️",
    roof: "#e0803a",
    wall: "#fbf6ea",
    kind: "flat",
    words: true,
  },
];

/** 保存の データの 形（useGame の stages の 1つ分。使う 所だけ）。 */
export type SavedStage = { cleared?: boolean; section?: string; clearedAt?: string } | undefined;
export type SavedStages = Readonly<Record<string, SavedStage>>;

export interface StageState {
  node: StageNode;
  /** 一覧の 番号（1〜。並びから 作る）。 */
  order: number;
  open: boolean;
  cleared: boolean;
  /** 始めた（とちゅうの 場面が ある か、クリアした）。 */
  started: boolean;
  /** 次に 遊ぶ ステージ（全部で 1つだけ）。 */
  next: boolean;
}

/**
 * 前の 並び（2026-12-11 の 6エリア。保存の id と、その ときの 開く 条件）。
 * この 日より 前に クリアした 人は、前の 並びで 開いて いた 所も 開いた まま に する（tomy さん「開いて いた ステージを 閉じない」）。
 * 新しい ステージは ここに 足さない。
 */
export const LEGACY_ORDER: readonly (readonly [save: string, after: readonly string[] | null])[] = [
  ["stage1", null],
  ["lunch", ["stage1"]],
  ["stage2", ["lunch"]],
  ["security", ["stage2"]],
  ["irai", ["security"]],
  ["kintai", ["irai"]],
  ["konbini", ["kintai"]],
  ["lunch2", ["konbini"]],
  ["nippo", ["lunch2"]],
  ["nomikai", ["nippo"]],
  ["kaerimichi", ["nomikai"]],
  ["review", ["nippo"]],
  ["shitsumon", ["nippo"]],
  ["stage3", ["shitsumon"]],
  ["mail", ["stage3"]],
  ["denwa", ["stage3"]],
  ["shogai", ["stage3"]],
  ["supermarket", ["konbini"]],
  ["ame", ["konbini"]],
  ["kusuri", ["supermarket"]],
  ["byoin", ["kusuri"]],
  ["yakusho", ["konbini"]],
  ["ginko", ["yakusho"]],
  ["gomi", ["ginko"]],
  ["yubin", ["gomi"]],
  ["bosai", ["gomi"]],
  ["kyuryo", ["ginko"]],
];

/**
 * この 時より 前の クリア（clearedAt が 無い 古い データも）は、前の 並びでも 数える。
 * 生徒が 使い始める 前（来年の 春）に 区切る。これより 後に 始めた 人は、新しい 並びの 1本道だけ。
 */
export const LEGACY_UNTIL = "2027-01-01T00:00:00.000Z";

/** 前の 並びで 開いて いた 保存の id（前の 並びの 開く 条件を、LEGACY_UNTIL より 前の クリアだけで 計算する）。 */
export function legacyOpenSaves(saved: SavedStages): Set<string> {
  const oldClear = (save: string) => {
    const s = saved[save];
    return Boolean(s?.cleared && (!s.clearedAt || s.clearedAt < LEGACY_UNTIL));
  };
  const open = new Set<string>();
  let later = false;
  for (let i = LEGACY_ORDER.length - 1; i >= 0; i -= 1) {
    const [save, after] = LEGACY_ORDER[i]!;
    if (later || (after !== null && after.some(oldClear))) open.add(save);
    later = later || oldClear(save);
  }
  return open;
}

const areaIndex = (a: AreaTheme) => AREAS.findIndex((x) => x.id === a);

/**
 * 全部の ステージの 開く・クリア・次の 様子を 出す。
 * 開く 条件（§2）: はじめから ／ after の どれかを クリア ／ そのステージを 始めた・クリアした ／
 * 順番が 後ろの ステージ（同じ エリアの 後ろか、後ろの エリア）を 1つでも クリアした ／ 管理者（unlockAll）。
 * さらに、前の 並び（LEGACY_ORDER）で 開いて いた 所も 開く（LEGACY_UNTIL より 前の クリアだけ）。
 * この 2つの 決まりで、前の 並びで 先に 進んで いた 人の 所が 急に ロックに ならない。
 */
export function stageStates(
  saved: SavedStages,
  unlockAll: boolean,
  order: readonly StageNode[] = STAGE_ORDER,
): StageState[] {
  const byTab = new Map(order.map((n) => [n.tab, n]));
  const isCleared = (n: StageNode | undefined) => Boolean(n && saved[n.save]?.cleared);
  const isStarted = (n: StageNode) => Boolean(saved[n.save]?.cleared || saved[n.save]?.section);
  // 後ろから 見て、それより 後ろに クリアした ステージが あるか
  const laterCleared: boolean[] = new Array<boolean>(order.length).fill(false);
  for (let i = order.length - 2; i >= 0; i -= 1) {
    laterCleared[i] = laterCleared[i + 1]! || isCleared(order[i + 1]);
  }
  const legacy = legacyOpenSaves(saved);
  const states = order.map((node, i): StageState => {
    const cleared = isCleared(node);
    const started = isStarted(node);
    const byAfter = node.after === null || node.after.some((tab) => isCleared(byTab.get(tab)));
    const open = unlockAll || byAfter || started || laterCleared[i]! || legacy.has(node.save);
    return { node, order: i + 1, open, cleared, started, next: false };
  });
  // 次に 遊ぶ ステージ: 開いて いて まだ クリアして いない、いちばん 前の もの
  const next = states.find((s) => s.open && !s.cleared);
  if (next) next.next = true;
  return states;
}

/**
 * 町の 地図の はじめに 開く エリア: 始めて いる いちばん 後ろの エリア（何も 始めて いなければ エリア1）。
 * その エリアを 全部 クリアして いて、次に 遊ぶ ステージが 後ろの エリアに あれば、そちらを 開く（迷わない）。
 */
export function initialAreaOf(states: readonly StageState[]): AreaTheme {
  let best = 0;
  for (const s of states) {
    if (s.started) best = Math.max(best, areaIndex(s.node.area));
  }
  const bestId = AREAS[best]!.id;
  const allCleared = states.filter((s) => s.node.area === bestId).every((s) => s.cleared);
  const next = states.find((s) => s.next);
  if (allCleared && next && areaIndex(next.node.area) > best) return next.node.area;
  return bestId;
}

/** はじめに 選ぶ ステージ: その エリアの 次に 遊ぶ ステージ → まだ クリアして いない 開いた ステージ → 始めた 最後の ステージ → 先頭。 */
export function initialTabOf(states: readonly StageState[], area: AreaTheme): StageTab {
  const inArea = states.filter((s) => s.node.area === area);
  const pick =
    inArea.find((s) => s.next) ??
    inArea.find((s) => s.open && !s.cleared) ??
    [...inArea].reverse().find((s) => s.started) ??
    inArea[0];
  return (pick ?? states[0]!).node.tab;
}

/** ステージの 画面の id から エリアを 引く。 */
export function areaOfTab(tab: StageTab): AreaTheme {
  return STAGE_ORDER.find((n) => n.tab === tab)?.area ?? AREAS[0]!.id;
}

/** ロックの 札の 文（「ランチを クリアすると 開きます。」）。番号の ある 仕事は「ステージ2」と 呼ぶ。 */
export function lockedTextOf(tab: StageTab): string | null {
  const after = STAGE_ORDER.find((n) => n.tab === tab)?.after?.[0];
  if (after === undefined) return null;
  const node = STAGE_ORDER.find((n) => n.tab === after);
  if (!node) return null;
  const name = typeof after === "number" ? `${t("select.stage")}${after}` : t(node.labelKey);
  return t("select.lockedAfter", { name });
}
