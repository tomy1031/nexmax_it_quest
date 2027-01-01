import { t, type UiKey } from "@/lib/t";
import type { AreaTheme, BuildingKind } from "@/three/town-layout";

/**
 * ステージ選択の 並び・エリア・開く 条件（docs/design/13_週ごとの並び.md §14。2026-12-15 に 案件ごとに 直した）。
 * 並びを 変える ときは、この ファイルの AREA_DEFS と LINES だけを 変える（画面・3D の 町・番号・先生の 画面の 一覧は ここから 作る）。
 * 画面に よらない 計算だけ（tests/stage-order.test.ts）。
 */

/** 町の 建物（= ステージの カード）の id。保存の データの id（save）とは 別（今までの 画面の id を 変えない）。 */
export type StageTab =
  | "junbi"
  | 1
  | 2
  | 3
  | "security"
  | "security2"
  | "irai"
  | "ticket"
  | "ticket2"
  | "mittsu"
  | "horenso"
  | "yukyu"
  | "life"
  | "life2"
  | "nomikai"
  | "kaerimichi"
  | "konbini"
  | "supermarket"
  | "kusuri"
  | "byoin"
  | "gomi"
  | "bosai"
  | "taifu"
  | "shucho"
  | "yubin"
  | "ems"
  | "kyuryo"
  | "keihi"
  | "kenshin"
  | "heya"
  | "hyakkin"
  | "hanko"
  | "ame"
  | "shogai"
  | "nippo"
  | "review"
  | "denwa"
  | "shitsumon"
  | "mail"
  | "kyoto"
  | "nara"
  | "hanami"
  | "matsuri"
  | "bonenkai"
  | "hatsumode"
  | "kobe"
  | "skillsheet"
  | "ido-shiru"
  | "seiri"
  | "miseru"
  | "uchiawase"
  | "kokai"
  | "hajimete"
  | "ido-chosa"
  | "sekkei"
  | "shiyosho"
  | "shokudo"
  | "card"
  | "kisha"
  | "test"
  | "ido-kikaku"
  | "ido-compe"
  | "ido-release"
  | "youken"
  | "mitsumori";

/** 道: 仕事（授業の 本筋。1本道）と 町の 生活（仕事の 合間・週末。仕事の ステージを 終えると 開く）。 */
export type Road = "work" | "life";

export interface AreaDef {
  id: AreaTheme;
  /** 札の「エリアN」（見える エリアの 順に 自動で 付ける）。 */
  badgeKey: UiKey;
  subKey: UiKey;
  /** エリアの 札の 絵。地球儀の 建物と 同じ 形から 描いた 絵（public/img/ui/district-*.webp）。自分の 絵の ない エリアは docs/codex/絵の残り.md。 */
  iconImg: string;
  tint: string;
  accent: string;
  road: Road;
}

type AreaLine = Omit<AreaDef, "badgeKey">;

/**
 * エリア（前から 順に。1つの エリアは 6けんまで）。案件の 順（会社の 中 → SES → 受託 → 自社開発）の 仕事の エリアの あとに、町の 生活の エリアを 置く。
 * ステージが 1つも ない エリアは 画面に 出さない（はじめての チケットは、その ステージの 1行が 入ると 出る）。
 * 受託 %client%（marine。第17〜20週）の 次が 自社開発 IDO（第21〜24週。社長の「おわりの 話」が ある いちばん 後ろの 仕事）。
 * 台本の 日付（day）も この 順に 進む（tests/stage-dates.test.ts）。
 */
// prettier-ignore
export const AREA_DEFS: readonly AreaLine[] = [
  { id: "join",    road: "work", subKey: "select.areaJoinSub",    iconImg: "img/ui/district-day1.webp", tint: "bg-[#fff1f6]/92 border-[#f4bfd4]", accent: "#e25884" },
  { id: "tickets", road: "work", subKey: "select.areaTicketsSub", iconImg: "img/ui/district-day1pm.webp", tint: "bg-[#fff6e8]/92 border-[#f3d1a2]", accent: "#d9822b" },
  { id: "protect", road: "work", subKey: "select.areaProtectSub", iconImg: "img/ui/district-later.webp", tint: "bg-[#eef4fb]/92 border-[#b9cfe8]", accent: "#3d5a80" },
  { id: "request", road: "work", subKey: "select.areaRequestSub", iconImg: "img/ui/district-request.webp", tint: "bg-[#eefbf3]/92 border-[#b5e6c8]", accent: "#219c6a" },
  { id: "ses",     road: "work", subKey: "select.areaSesSub",     iconImg: "img/ui/district-week1end.webp", tint: "bg-[#fbeef8]/92 border-[#ecbfe0]", accent: "#b03a8c" },
  { id: "aoba",    road: "work", subKey: "select.areaAobaSub",    iconImg: "img/ui/district-aoba.webp", tint: "bg-[#f1f9ea]/92 border-[#c6e4b0]", accent: "#479e6c" },
  { id: "deliver", road: "work", subKey: "select.areaDeliverSub", iconImg: "img/ui/district-deliver.webp", tint: "bg-[#eefaf8]/92 border-[#b3e3dc]", accent: "#2a9a8c" },
  { id: "marine",  road: "work", subKey: "select.areaMarineSub",  iconImg: "img/ui/district-day1pm.webp", tint: "bg-[#eef3fb]/92 border-[#b7c8e6]", accent: "#2f5f9e" },
  { id: "ido",     road: "work", subKey: "select.areaIdoSub",     iconImg: "img/ui/district-ido.webp", tint: "bg-[#fff3ee]/92 border-[#f1c7b4]", accent: "#c4553a" },
  { id: "town1",   road: "life", subKey: "select.areaTown1Sub",   iconImg: "img/ui/district-week1.webp", tint: "bg-[#fff8ec]/92 border-[#f0d3a5]", accent: "#d97a26" },
  { id: "town2",   road: "life", subKey: "select.areaTown2Sub",   iconImg: "img/ui/district-week3.webp", tint: "bg-[#eef7ff]/92 border-[#b8dcfa]", accent: "#2d87d0" },
  { id: "town3",   road: "life", subKey: "select.areaTown3Sub",   iconImg: "img/ui/district-weekend2.webp", tint: "bg-[#f3f0ff]/92 border-[#cfc5f2]", accent: "#7a5bd0" },
  { id: "town4",   road: "life", subKey: "select.areaTown4Sub",   iconImg: "img/ui/district-week2.webp", tint: "bg-[#fff3e8]/92 border-[#eec9a4]", accent: "#b5622a" },
  // 季節の 行事（夏祭り・忘年会・初詣。docs/design/13_週ごとの並び.md §20）
  { id: "town5",   road: "life", subKey: "select.areaTown5Sub",   iconImg: "img/ui/district-weekend2.webp", tint: "bg-[#fff0f3]/92 border-[#f2bccb]", accent: "#c23f66" },
];

/** 札の「エリアN」（content/ui.json）。エリアが 増えたら ここと ui.json に 足す。 */
const BADGE_KEYS: readonly UiKey[] = [
  "select.area1",
  "select.area2",
  "select.area3",
  "select.area4",
  "select.area5",
  "select.area6",
  "select.area7",
  "select.area8",
  "select.area9",
  "select.area10",
  "select.area11",
  "select.area12",
  "select.area13",
  "select.area14",
];

/** 1つの エリアに 置ける ステージの 数（3D の 曲がり道と 一覧が 崩れない 数）。 */
export const AREA_MAX = 6;

export interface StageNode {
  tab: StageTab;
  /** 保存の データ（useGame の stages）の id。変えない。 */
  save: string;
  area: AreaTheme;
  road: Road;
  /**
   * 入社の 前の 日の 準備（パソコンの 準備。docs/design/36_パソコンの準備.md §9）。いつでも 遊べて、次の 仕事を 止めない。
   * 「次は これ」に なるのは、まだ 何も 始めて いない 人だけ（もう 始めて いる 学生の 次の 所は 変わらない）。
   */
  warmup?: true;
  /** 文字どおり任意。地図には残し、仕事の進行には使わない。 */
  optionalExperience?: true;
  /**
   * この どれかを クリアすると 開く。null = はじめから 開いて いる。並びから 作る（自分で 書かない）:
   * 仕事は「1つ 前の 仕事」、町の 生活は gate（開く 合図の 仕事の ステージ）。
   */
  after: readonly StageTab[] | null;
  /** 町の 生活だけ: この 仕事の ステージを 終えると（または それより 後ろの 仕事を 1つでも 終えると）開く。 */
  gate?: StageTab;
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

type Line = Omit<StageNode, "after" | "road">;

/**
 * ステージの 並び（1行 = 1ステージ）。エリアの かたまりの 中の 順が、そのまま 道の 順に なる。
 *
 * ★ 足し方: 自分の エリアの かたまりの、置きたい 所に 1行 足すだけ（after は 書かない。前後の 行も 直さない）。
 *   - 仕事の ステージは、1つ 前の 仕事を クリアすると 開く（1本道。次に 押す 所が いつも 1つ）。
 *   - 町の 生活の ステージは gate に「開く 合図の 仕事の ステージ」を 書く（docs/design/19_案件の構成.md の 週ごとの 表の「合間」の 列の 週の 仕事）。
 *   - 新しい ステージは LEGACY_ORDER・LEGACY_LINE_1213 に 足さない（前の 並びには 無かったので）。
 *   - 足したら tests/stage-order.test.ts の「エリアごとの 並び」と、e2e/town3d.spec.ts の 数を 直す。
 * 保存の id（save）は 変えない。並びを 変えても、前の 並びで 進んで いた 人の 所は 閉じない（LEGACY_ORDER と stageStates）。
 */
// prettier-ignore
const LINES: readonly Line[] = [
  // ── 仕事 ── 入社の 日（第1週。電車 → 入社式 → ランチ → はじめての バグ探し → 帰りの コンビニ。授業の 資料「第1週・第2週の 授業の 詳細」）
  // 入社の 前の 日。いちばん はじめ（docs/design/36_パソコンの準備.md）
  { tab: "junbi",      save: "junbi",       area: "join",    warmup: true,    labelKey: "select.tabJunbi",      icon: "⌨️", roof: "#3a7f9c", wall: "#eaf5fb", kind: "flat" },
  { tab: 1,            save: "stage1",      area: "join",    labelKey: "select.tabStage1",     icon: "🚉", roof: "#e0745f", wall: "#fff4df", kind: "flat" },
  { tab: "life",       save: "lunch",       area: "join",    optionalExperience: true,    labelKey: "select.tabLunch",      icon: "🍱", roof: "#d15a42", wall: "#fdecd4", kind: "shop", words: true, adv: "lunch-adv" },
  { tab: 2,            save: "stage2",      area: "join",    labelKey: "select.tabStage2",     icon: "🏢", roof: "#4e8bc9", wall: "#e8f3fd", kind: "tall" },
  // コンビニの 店の 色（空色。konbini-parts の BRAND と 同じ。セブン-イレブンの 色に しない）
  { tab: "konbini",    save: "konbini",     area: "join",    optionalExperience: true,    labelKey: "select.tabKonbini",    icon: "🏪", roof: "#2f8fd6", wall: "#f2f8fd", kind: "flat", words: true },

  // ── 仕事 ── はじめての チケット（第2週。朝礼 → チケット → バグを 直す → レビュー。第2週の チケット・単語テストの 担当が ここに 1行ずつ 足す）
  { tab: "ticket",     save: "ticket",      area: "tickets", labelKey: "select.tabTicket",     icon: "🎫", roof: "#2f5f8f", wall: "#eef4fb", kind: "tall" },
  // 見本なしで 1人で 進める 2つ目の チケット（途中で 決まりが 変わる。docs/design/32_1人で進める仕事.md）
  { tab: "ticket2",    save: "ticket2",     area: "tickets", labelKey: "select.tabTicket2",    icon: "🎟️", roof: "#d9822b", wall: "#fff6e8", kind: "flat" },

  // ── 仕事 ── 会社の データを 守る（第3週）
  { tab: "security",   save: "security",    area: "protect", labelKey: "select.tabSecurity",   icon: "🔒", roof: "#3d5a80", wall: "#eaf0f7", kind: "flat" },
  { tab: "security2",  save: "security2",   area: "protect", labelKey: "select.tabSecurity2",  icon: "📢", roof: "#4a6fa5", wall: "#eef3fa", kind: "flat" },

  // ── 仕事 ── たのまれた 仕事（第4週。金曜の レクチャーが horenso。docs/design/19_案件の構成.md §5）
  { tab: "irai",       save: "irai",        area: "request", labelKey: "select.tabIrai",       icon: "📋", roof: "#2f5f8f", wall: "#eef4fb", kind: "flat" },
  { tab: "ame",        save: "ame",         area: "request", labelKey: "select.tabAme",        icon: "☔", roof: "#4c84b8", wall: "#eef5fc", kind: "flat" },
  { tab: "shitsumon",  save: "shitsumon",   area: "request", labelKey: "select.tabShitsumon",  icon: "💬", roof: "#3f82c4", wall: "#eaf2fc", kind: "flat", adv: "shitsumon-adv" },
  { tab: "nippo",      save: "nippo",       area: "request", labelKey: "select.tabNippo",      icon: "📝", roof: "#e08a3c", wall: "#fff4e6", kind: "flat" },
  { tab: "horenso",    save: "horenso",     area: "request", labelKey: "select.tabHorenso",    icon: "🗂️", roof: "#1d3557", wall: "#eef2f8", kind: "flat" },

  // ── 仕事 ── SES ネオンモール（第5〜9週。帰社日 kisha が 最後。受託 Aoba は kisha を 終えると 開く）
  { tab: "skillsheet", save: "skillsheet",  area: "ses",     labelKey: "select.tabSkillsheet", icon: "📄", roof: "#3d5a8a", wall: "#f1f4fa", kind: "tall" },
  { tab: "hajimete",   save: "hajimete",    area: "ses",     labelKey: "select.tabHajimete",   icon: "🪪", roof: "#2f7f86", wall: "#eef7f6", kind: "tall" },
  { tab: "shiyosho",   save: "shiyosho",    area: "ses",     labelKey: "select.tabShiyosho",   icon: "🧩", roof: "#5a4fb0", wall: "#f1effb", kind: "tall" },
  { tab: "shokudo",    save: "shokudo",     area: "ses",     labelKey: "select.tabShokudo",    icon: "🍱", roof: "#d9674f", wall: "#fff3ee", kind: "shop" },
  { tab: "card",       save: "card",        area: "ses",     labelKey: "select.tabCard",       icon: "🪪", roof: "#2f6f86", wall: "#eef6f8", kind: "tall" },
  { tab: "kisha",      save: "kisha",       area: "ses",     labelKey: "select.tabKisha",      icon: "🏢", roof: "#3d5a80", wall: "#eef2f8", kind: "flat" },

  // ── 仕事 ── 受託 Aoba（第10〜12週）
  { tab: 3,            save: "stage3",      area: "aoba",    labelKey: "select.tabStage3",     icon: "🍵", roof: "#479e6c", wall: "#eaf8e5", kind: "shop" },
  { tab: "seiri",      save: "aoba-seiri",  area: "aoba",    labelKey: "select.tabSeiri",      icon: "🧮", roof: "#5f9a3e", wall: "#f1f8e6", kind: "flat" },
  { tab: "miseru",     save: "aoba-miseru", area: "aoba",    labelKey: "select.tabMiseru",     icon: "💻", roof: "#2f8a5f", wall: "#eaf8f0", kind: "flat" },
  { tab: "mail",       save: "mail",        area: "aoba",    labelKey: "select.tabMail",       icon: "✉️", roof: "#c2577a", wall: "#fdeef3", kind: "flat" },
  { tab: "uchiawase",  save: "aoba-uchiawase", area: "aoba",  labelKey: "select.tabUchiawase",  icon: "🤝", roof: "#2a9d8f", wall: "#e7f7f4", kind: "flat" },
  { tab: "denwa",      save: "denwa",       area: "aoba",    labelKey: "select.tabDenwa",      icon: "☎️", roof: "#3394a3", wall: "#e6f6f8", kind: "flat", adv: "denwa-adv" },

  // ── 仕事 ── 作って とどける（第13〜16週。設計 → レビュー → テスト → 本番の エラー。sekkei は 2026-12-23 に 受託 Aoba から 移した。docs/design/26_ページを見せる.md §6）
  { tab: "sekkei",     save: "sekkei",      area: "deliver", labelKey: "select.tabSekkei",     icon: "📐", roof: "#3f7d8c", wall: "#ecf6f8", kind: "flat" },
  { tab: "review",     save: "review",      area: "deliver", labelKey: "select.tabReview",     icon: "🔍", roof: "#725ec0", wall: "#f1ecfc", kind: "flat" },
  { tab: "test",       save: "test",        area: "deliver", labelKey: "select.tabTest",       icon: "🧪", roof: "#3c8d6e", wall: "#ebf7f1", kind: "flat" },
  { tab: "kokai",      save: "aoba-kokai",  area: "deliver", labelKey: "select.tabKokai",      icon: "🚀", roof: "#2f7d9c", wall: "#eaf6fb", kind: "flat" },
  { tab: "shogai",     save: "shogai",      area: "deliver", labelKey: "select.tabShogai",     icon: "🚨", roof: "#c74336", wall: "#fdedec", kind: "tall" },
  // 仕事が 3つ いっしょに 来る 日（順番・途中の 連絡・代わりの 案。docs/design/32_1人で進める仕事.md §3）
  { tab: "mittsu",     save: "mittsu",      area: "deliver", labelKey: "select.tabMittsu",     icon: "🗂️", roof: "#8a5a2b", wall: "#fdf4e8", kind: "flat" },
  // 有給は 会社の 手続きなので 仕事の エリア（町の エリアを 6つまでに する ため 移した。docs/design/27_買い物と印鑑.md §2）。次の 仕事を 止めない
  { tab: "yukyu",      save: "yukyu",       area: "marine",  optionalExperience: true,    labelKey: "select.tabYukyu",      icon: "🌴", roof: "#2f6f5e", wall: "#eef8f2", kind: "flat" },

  // ── 仕事 ── 自社開発 IDO（第21〜24週。IDO を 知る → あとで ido-chosa・ido-kikaku・ido-compe・ido-release）
  { tab: "ido-shiru",  save: "ido-shiru",   area: "ido",     labelKey: "select.tabIdoShiru",   icon: "🏯", roof: "#c4553a", wall: "#fff3ee", kind: "shop" },
  { tab: "ido-chosa",  save: "ido-chosa",   area: "ido",     labelKey: "select.tabIdoChosa",   icon: "🪧", roof: "#c4553a", wall: "#fff3ee", kind: "shop" },
  { tab: "ido-kikaku", save: "ido-kikaku",  area: "ido",     labelKey: "select.tabIdoKikaku",  icon: "📝", roof: "#c4553a", wall: "#fff3ee", kind: "shop" },
  { tab: "ido-compe",  save: "ido-compe",   area: "ido",     labelKey: "select.tabIdoCompe",   icon: "🏆", roof: "#c4553a", wall: "#fff3ee", kind: "shop" },
  { tab: "ido-release", save: "ido-release", area: "ido",     labelKey: "select.tabIdoRelease", icon: "📈", roof: "#c4553a", wall: "#fff3ee", kind: "shop" },
  // ── 仕事 ── 受託 %client%（第17〜20週。要件定義 → 見積もり。docs/design/19_案件の構成.md §18）
  { tab: "youken",     save: "youken",      area: "marine",  labelKey: "select.tabYouken",     icon: "📋", roof: "#2f5f9e", wall: "#edf3fb", kind: "tall" },
  // 東京へ 出張。開く 条件は 前と 同じ（要件定義の あと）。飛ばしても 見積もりへ 進める（docs/design/13_週ごとの並び.md §19）
  { tab: "shucho",     save: "shucho",      area: "marine",  optionalExperience: true,  labelKey: "select.tabShucho",       icon: "🚄", roof: "#1d3a6b", wall: "#eef2f8", kind: "flat", words: true },
  { tab: "mitsumori",  save: "mitsumori",   area: "marine",  labelKey: "select.tabMitsumori",  icon: "🧮", roof: "#2f5f9e", wall: "#edf3fb", kind: "tall" },

  // ── 町の 生活 ── gate の 仕事を 終えると 開く（「合間」の 列の 順。まだ 無い 仕事の 週の 物は、今ある いちばん 近い 前の 仕事に して いる）
  // はじめての 土曜日の 花見（docs/design/13_週ごとの並び.md §17）
  { tab: "hanami",     save: "hanami",      area: "town1",   labelKey: "select.tabHanami",     icon: "🌸", roof: "#d9628c", wall: "#fff3f6", kind: "shop", words: true, gate: 2 },
  { tab: "life2",      save: "lunch2",      area: "town1",   labelKey: "select.tabSample",     icon: "🍝", roof: "#e8a13a", wall: "#fff7dc", kind: "shop", words: true, gate: "security" },
  { tab: "nomikai",    save: "nomikai",     area: "town1",   labelKey: "select.tabNomikai",    icon: "🏮", roof: "#593b2e", wall: "#f5dec0", kind: "shop", words: true, adv: "nomikai-adv", lanterns: true, gate: "horenso" },
  { tab: "kaerimichi", save: "kaerimichi",  area: "town1",   labelKey: "select.tabKaerimichi", icon: "🌙", roof: "#3a4d82", wall: "#e8eefc", kind: "flat", gate: "horenso" },
  { tab: "heya",       save: "heya",        area: "town1",   labelKey: "select.tabHeya",       icon: "🏘️", roof: "#2f6e8f", wall: "#f6f1e6", kind: "shop", words: true, gate: "horenso" },
  { tab: "supermarket",save: "supermarket", area: "town2",   labelKey: "select.tabSuper",      icon: "🛒", roof: "#de5a54", wall: "#fff4ed", kind: "flat", words: true, gate: "skillsheet" },
  { tab: "hyakkin",    save: "hyakkin",     area: "town2",   labelKey: "select.tabHyakkin",    icon: "🏪", roof: "#c43d6b", wall: "#fdf3f6", kind: "shop", words: true, gate: "skillsheet" },
  { tab: "hanko",      save: "hanko",       area: "town2",   labelKey: "select.tabHanko",      icon: "🔴", roof: "#a02c2c", wall: "#fdf5ee", kind: "shop", words: true, gate: "skillsheet" },
  { tab: "gomi",       save: "gomi",        area: "town2",   labelKey: "select.tabGomi",       icon: "♻️", roof: "#4f9a6a", wall: "#fbf6e6", kind: "flat", words: true, gate: "skillsheet" },
  { tab: "kyoto",      save: "kyoto",       area: "town2",   labelKey: "select.tabKyoto",      icon: "⛩️", roof: "#d6533c", wall: "#fff3e6", kind: "shop", words: true, gate: "skillsheet" },
  { tab: "kusuri",     save: "kusuri",      area: "town3",   labelKey: "select.tabKusuri",     icon: "💊", roof: "#3aa0d8", wall: "#f0fbff", kind: "shop", words: true, gate: 3 },
  { tab: "keihi",      save: "keihi",       area: "town3",   labelKey: "select.tabKeihi",      icon: "🧾", roof: "#8a4b2f", wall: "#fbf3ea", kind: "flat", words: true, gate: "seiri" },
  { tab: "byoin",      save: "byoin",       area: "town3",   labelKey: "select.tabByoin",      icon: "🏥", roof: "#5bb8b0", wall: "#f3fbfa", kind: "shop", words: true, gate: "mail" },
  { tab: "yubin",      save: "yubin",       area: "town3",   labelKey: "select.tabYubin",      icon: "📮", roof: "#3f6fa3", wall: "#f4f6fa", kind: "flat", words: true, gate: "denwa" },
  // 3週目の 土曜日の 奈良。町3（docs/design/13_週ごとの並び.md §15）
  { tab: "nara",       save: "nara",        area: "town3",   labelKey: "select.tabNara",       icon: "🦌", roof: "#8a6a3f", wall: "#f6f2df", kind: "shop", words: true, gate: "denwa" },
  { tab: "kenshin",    save: "kenshin",     area: "town3",   labelKey: "select.tabKenshin",    icon: "🩺", roof: "#1f7a72", wall: "#eef8f6", kind: "flat", words: true, gate: "denwa" },
  { tab: "ems",        save: "ems",         area: "town4",   labelKey: "select.tabEms",          icon: "📦", roof: "#a3352c", wall: "#f8f1ec", kind: "flat", words: true, gate: "review" },
  // 5月の 土曜日の 神戸。町4（§16）
  { tab: "kobe",       save: "kobe",        area: "town4",   labelKey: "select.tabKobe",       icon: "⚓", roof: "#a4483a", wall: "#eef5fb", kind: "shop", words: true, gate: "shogai" },
  { tab: "kyuryo",     save: "kyuryo",      area: "town4",   labelKey: "select.tabKyuryo",     icon: "💴", roof: "#3f8f7a", wall: "#f4f8ee", kind: "tall", words: true, gate: "shogai" },
  { tab: "bosai",      save: "bosai",       area: "town4",   labelKey: "select.tabBosai",      icon: "⛑️", roof: "#e0803a", wall: "#fbf6ea", kind: "flat", words: true, gate: "shogai" },
  { tab: "taifu",      save: "taifu",       area: "town4",   labelKey: "select.tabTaifu",        icon: "🌀", roof: "#39506e", wall: "#eef2f7", kind: "flat", words: true, gate: "shogai" },
  // 季節の 行事（夏祭り・忘年会・初詣。docs/design/13_週ごとの並び.md §20〜§22）
  { tab: "matsuri",    save: "matsuri",     area: "town5",   labelKey: "select.tabMatsuri",     icon: "🎆", roof: "#c2452f", wall: "#fff4e6", kind: "shop", words: true, lanterns: true, gate: "mitsumori" },
  { tab: "bonenkai",   save: "bonenkai",    area: "town5",   labelKey: "select.tabBonenkai",    icon: "🍲", roof: "#6b3a2a", wall: "#f8ead8", kind: "shop", words: true, lanterns: true, gate: "mitsumori" },
  { tab: "hatsumode",  save: "hatsumode",   area: "town5",   labelKey: "select.tabHatsumode",   icon: "🎍", roof: "#d6533c", wall: "#fff6ea", kind: "shop", words: true, gate: "mitsumori" },
];

const defIndex = (a: AreaTheme) => AREA_DEFS.findIndex((x) => x.id === a);
/** その エリアの 道。 */
export const roadOf = (a: AreaTheme): Road => AREA_DEFS[defIndex(a)]?.road ?? "work";

/**
 * はじめから 隠して おく ステージ（管理者の 画面で まだ 決めて いない とき）。
 * kyuryo: 「給料が 低い」と いう 印象を 残したく ない ため、いったん 隠す（tomy さん 2026-12-27）。
 */
export const DEFAULT_HIDDEN: readonly string[] = ["kyuryo"];

/** 管理者が 決めた 並びと、隠す ステージ（保存の id）。areas に 無い エリアは 元の 並び。 */
export interface StageLayout {
  hidden: ReadonlySet<string>;
  areas: Readonly<Partial<Record<AreaTheme, readonly string[]>>>;
}

/**
 * 並びと 隠す ステージは、「今日は ここまで」と 同じ 設定（itquest_settings.open_until）に 入れる（DB の 列を 足さない）。
 * キー「hidden-stages」・値「kyuryo.ems」（1つも 隠さない ときは「none」）、キー「order-エリアの id」・値「kobe.ems.bosai」。
 */
export const HIDDEN_STAGES_KEY = "hidden-stages";
export const areaOrderKey = (id: AreaTheme) => `order-${id}`;
const NONE = "none";

/** 設定から 並びと 隠す ステージを 取り出す（知らない id・仕事と 生活を またぐ 移動・2回 出た id は 捨てる）。 */
export function stageLayoutOf(openUntil: Readonly<Record<string, string>> | null): StageLayout {
  const raw = openUntil?.[HIDDEN_STAGES_KEY];
  const known = new Map(LINES.map((l) => [l.save, l]));
  const hidden = new Set(
    raw === undefined ? DEFAULT_HIDDEN : raw.split(".").filter((id) => known.has(id)),
  );
  const areas: Partial<Record<AreaTheme, readonly string[]>> = {};
  const used = new Set<string>();
  for (const a of AREA_DEFS) {
    const v = openUntil?.[areaOrderKey(a.id)];
    if (v === undefined) continue;
    const list = v.split(".").filter((id) => {
      const l = known.get(id);
      if (!l || used.has(id) || roadOf(l.area) !== a.road) return false;
      used.add(id);
      return true;
    });
    areas[a.id] = list;
  }
  return { hidden, areas };
}

/** 並びと 隠す ステージを 設定の 形に する（元と 同じ エリアは 書かない）。null の キーは 消す。 */
export function stageLayoutEntries(layout: {
  hidden: Iterable<string>;
  areas: Readonly<Record<string, readonly string[]>>;
}): Record<string, string | null> {
  const hidden = [...layout.hidden];
  const out: Record<string, string | null> = {
    [HIDDEN_STAGES_KEY]: hidden.length > 0 ? hidden.join(".") : NONE,
  };
  for (const a of AREA_DEFS) {
    const now = layout.areas[a.id] ?? [];
    const base = LINES.filter((l) => l.area === a.id).map((l) => l.save);
    out[areaOrderKey(a.id)] =
      now.join(".") === base.join(".") ? null : now.length > 0 ? now.join(".") : NONE;
  }
  return out;
}

/** 管理者の 並びに した LINES。並びに 入って いない ステージ（あとから 足した 物）は、元の 並びの すぐ 前の ステージの 後ろに 入れる。 */
function arrange(layout: StageLayout): Line[] {
  const at = new Map(LINES.map((l) => [l.save, l]));
  const placed = new Set(Object.values(layout.areas).flatMap((v) => v ?? []));
  const out: Line[] = [];
  for (const a of AREA_DEFS) {
    const base = LINES.filter((l) => l.area === a.id);
    const list = layout.areas[a.id];
    if (!list) {
      out.push(...base.filter((l) => !placed.has(l.save)));
      continue;
    }
    const ids = [...list];
    base.forEach((l, i) => {
      if (placed.has(l.save)) return;
      const before = base
        .slice(0, i)
        .reverse()
        .find((b) => ids.includes(b.save));
      ids.splice(before ? ids.indexOf(before.save) + 1 : 0, 0, l.save);
    });
    out.push(...ids.map((id) => ({ ...at.get(id)!, area: a.id })));
  }
  return out;
}

/**
 * 並び（エリアの 順。同じ エリアの 中は lines の 順）。after は ここで 作る:
 * 仕事は 1つ 前の 仕事（先頭は null）、町の 生活は [gate]。
 * 隠した ステージは 並びから 抜き、その 後ろの 仕事と、それを gate に して いた 生活は、1つ 前の 見える 仕事に つなぐ。
 */
function buildOrder(lines: readonly Line[], hidden: ReadonlySet<string> = new Set()): StageNode[] {
  const sorted = lines
    .map((l, i) => ({ l, i }))
    .sort((a, b) => defIndex(a.l.area) - defIndex(b.l.area) || a.i - b.i)
    .map((x) => x.l);
  let prevWork: StageTab | null = null;
  const gateNow = new Map<StageTab, StageTab | null>();
  const out: StageNode[] = [];
  for (const l of sorted) {
    const road = roadOf(l.area);
    if (road === "life") {
      if (hidden.has(l.save)) continue;
      const gate = l.gate === undefined ? undefined : (gateNow.get(l.gate) ?? undefined);
      const node: StageNode = { ...l, road, after: gate === undefined ? null : [gate] };
      if (gate === undefined) delete node.gate;
      else node.gate = gate;
      out.push(node);
      continue;
    }
    const after = prevWork === null || l.warmup ? null : [prevWork];
    const seen = !hidden.has(l.save);
    if (seen && !l.optionalExperience && !l.warmup) prevWork = l.tab;
    gateNow.set(l.tab, seen ? l.tab : prevWork);
    if (seen) out.push({ ...l, road, after });
  }
  return out;
}

/** 管理者の 画面で 並べる 一覧（エリアごとの 保存の id。隠した ステージも 入れる）。 */
export function stageListOf(layout: StageLayout): Record<AreaTheme, string[]> {
  const out = Object.fromEntries(AREA_DEFS.map((a) => [a.id, [] as string[]])) as Record<
    AreaTheme,
    string[]
  >;
  for (const l of arrange(layout)) out[l.area].push(l.save);
  return out;
}

/** 元の 並び（隠す ステージも 入れた、全部の ステージ）。先生の 画面・名前を 引く 所で 使う。 */
export const STAGE_ORDER: readonly StageNode[] = buildOrder(LINES);

/** 学生に 見せる 並び（管理者が 決めた 並びで、隠した ステージを 抜いた 物）。 */
export function stageOrderFor(
  openUntil: Readonly<Record<string, string>> | null,
): readonly StageNode[] {
  const layout = stageLayoutOf(openUntil);
  return buildOrder(arrange(layout), layout.hidden);
}

/** その ステージ（上級も）を 隠して いるか。 */
export function isStageHidden(
  openUntil: Readonly<Record<string, string>> | null,
  save: string,
): boolean {
  const { hidden } = stageLayoutOf(openUntil);
  const node = LINES.find((l) => l.save === save || l.adv === save);
  return Boolean(node && hidden.has(node.save));
}

/** 画面に 出す エリア（ステージの ある エリアだけ。札の「エリアN」は この 順に 付ける）。 */
export function areasOf(order: readonly StageNode[]): readonly AreaDef[] {
  return AREA_DEFS.filter((a) => order.some((n) => n.area === a.id)).map((a, i) => ({
    ...a,
    badgeKey: BADGE_KEYS[i] ?? BADGE_KEYS[BADGE_KEYS.length - 1]!,
  }));
}
export const AREAS: readonly AreaDef[] = areasOf(STAGE_ORDER);

/**
 * 先生が 授業で 開いた エリア（docs/design/05_先生の画面.md §13）。「今日は ここまで」と 同じ 設定（itquest_settings.open_until）に、
 * キー「area-エリアの id」・値「open」で 入れる（DB の 列を 足さない。ステージの id は「area-」で 始まらない）。
 */
export const AREA_OPEN_VALUE = "open";
export const areaOpenKey = (id: AreaTheme) => `area-${id}`;

/** 「今日は ここまで」の 設定から、先生が 開いた エリアを 取り出す（知らない id は 捨てる）。 */
export function classOpenAreas(openUntil: Readonly<Record<string, string>> | null): Set<AreaTheme> {
  const out = new Set<AreaTheme>();
  if (!openUntil) return out;
  for (const a of AREA_DEFS) if (openUntil[areaOpenKey(a.id)] === AREA_OPEN_VALUE) out.add(a.id);
  return out;
}

/** 保存の データの 形（useGame の stages の 1つ分。使う 所だけ）。 */
export type SavedStage =
  | {
      cleared?: boolean;
      section?: string;
      /** 終えた 場面。 */
      done?: readonly string[];
      clearedAt?: string;
      nonGatingExperience?: true;
    }
  | undefined;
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

/**
 * 2つ目の 前の 並び（2026-12-13〜12-15 の 1本道。日と 週の 8エリア）。保存の id を 道の 順に 並べた もの。
 * 2026-12-15 に 案件ごとの 並び（今の LINES）に 直した ときに 残した。新しい ステージは ここに 足さない。
 */
// prettier-ignore
export const LEGACY_LINE_1213: readonly string[] = [
  "stage1", "lunch", "security", "stage2", "irai", "kintai", "konbini",
  "toritsugi", "lunch2", "nippo", "review", "skillsheet", "shitsumon",
  "stage3", "nomikai", "kaerimichi", "supermarket",
  "ame", "mail", "denwa", "yakusho", "ginko", "gomi",
  "kyoto", "kusuri", "byoin", "yubin",
  "shogai", "kyuryo", "yukyu", "bosai",
];

/**
 * LEGACY_LINE_1213 の 並びで 遊んだ クリアを 数える 時まで。案件ごとの 並びは 第3週（2027-01-18）より 前に 入れるので、
 * 第1週・第2週（1月6日〜）に 前の 並びで 遊んだ 学生の 所も 閉じない よう、その 日まで に した。
 */
export const LEGACY_LINE_1213_UNTIL = "2027-01-18T00:00:00.000Z";

/**
 * 3つ目の 前の 並び: 受託 Aoba の 中で「見積もり」の すぐ あとに「設計書」が あった 所だけ（2026-12-23 に「ページを 見せる」を 入れて、
 * 設計書を 次の エリアの 先頭へ 移した）。見積もりまで 終えて いた 学生の「設計書」を 閉じない。
 */
export const LEGACY_SEKKEI: LegacyOrder = [["sekkei", ["aoba-seiri"]]];

/**
 * 4つ目の 前の 並び: 「電話の 取り次ぎ」の 次が「電話」、「テスト」の 次が「本番の エラー」だった 所だけ
 * （2026-12-24 に 取り次ぎを 外して「打ち合わせ」と「公開」を 足した）。取り次ぎ・テストまで 終えて いた 学生の 次の 所を 閉じない。
 */
const LEGACY_TORITSUGI: LegacyOrder = [["denwa", ["toritsugi"]]];
const LEGACY_KOKAI: LegacyOrder = [["shogai", ["test"]]];

/**
 * 5つ目の 前の 並び: 「はじめての チケット」の 次が「セキュリティ」、「本番の エラー」の 次が「要件定義」だった 所だけ
 * （2026-12-25 に「2つ目の チケット」と「3つの 仕事」を 足した。docs/design/32_1人で進める仕事.md）。
 */
const LEGACY_HITORI: readonly LegacyOrder[] = [
  [["security", ["ticket"]]],
  [["youken", ["shogai"]]],
];

/** 2026-12-27 に 外した ステージの すぐ 次の 所。外した ステージまで 終えて いた 学生の 次の 所を 閉じない。 */
const LEGACY_KINTAI: LegacyOrder = [["horenso", ["kintai"]]];

type LegacyOrder = readonly (readonly [save: string, after: readonly string[] | null])[];

/** 前の 並びたち（古い 順）。どれかで 開いて いた 所は 開く。 */
const LEGACY_ORDERS: readonly { until: string; order: LegacyOrder }[] = [
  { until: LEGACY_UNTIL, order: LEGACY_ORDER },
  {
    until: LEGACY_LINE_1213_UNTIL,
    order: LEGACY_LINE_1213.map((save, i) => [save, i === 0 ? null : [LEGACY_LINE_1213[i - 1]!]]),
  },
  { until: LEGACY_LINE_1213_UNTIL, order: LEGACY_SEKKEI },
  { until: LEGACY_LINE_1213_UNTIL, order: LEGACY_TORITSUGI },
  { until: LEGACY_LINE_1213_UNTIL, order: LEGACY_KOKAI },
  { until: LEGACY_LINE_1213_UNTIL, order: LEGACY_KINTAI },
  ...LEGACY_HITORI.map((order) => ({ until: LEGACY_LINE_1213_UNTIL, order })),
];

/** 前の 並びで 開いて いた 保存の id（それぞれの 並びの 開く 条件を、その 並びの 時より 前の クリアだけで 計算する）。 */
export function legacyOpenSaves(saved: SavedStages): Set<string> {
  const open = new Set<string>();
  for (const { until, order } of LEGACY_ORDERS) {
    const oldClear = (save: string) => {
      const s = saved[save];
      return Boolean(s?.cleared && !s.nonGatingExperience && (!s.clearedAt || s.clearedAt < until));
    };
    let later = false;
    for (let i = order.length - 1; i >= 0; i -= 1) {
      const [save, after] = order[i]!;
      if (later || (after !== null && after.some(oldClear))) open.add(save);
      later = later || oldClear(save);
    }
  }
  return open;
}

const areaIndex = defIndex;

/**
 * 全部の ステージの 開く・クリア・次の 様子を 出す。
 * 開く 条件: はじめから ／ after の どれかを クリア ／ そのステージを 始めた・クリアした ／
 * 同じ 道で 順番が 後ろの ステージを 1つでも クリアした ／ 管理者（unlockAll）／ 先生が 授業で その エリアを 開いた（classOpen）。
 * 町の 生活は、gate の 仕事か、それより 後ろの 仕事を 1つでも クリアすると 開く。
 * さらに、前の 並び（LEGACY_ORDER・LEGACY_LINE_1213・LEGACY_SEKKEI）で 開いて いた 所も 開く（それぞれの 時より 前の クリアだけ）。
 * この 決まりで、前の 並びで 先に 進んで いた 人の 所が 急に ロックに ならない。
 *
 * 次に 遊ぶ ステージ（光る 所。いつも 1つまで）は 仕事の 道から 選ぶ: 先生が 開いた いちばん 後ろの 仕事の エリアに
 * まだ クリアして いない 所が あれば その 先頭、無ければ 開いて いて まだ クリアして いない いちばん 前の 仕事。
 * 仕事を 全部 クリアした 人だけ、町の 生活から 選ぶ。
 */
export function stageStates(
  saved: SavedStages,
  unlockAll: boolean,
  classOpen: ReadonlySet<AreaTheme> = new Set(),
  order: readonly StageNode[] = STAGE_ORDER,
): StageState[] {
  const byTab = new Map(order.map((n) => [n.tab, n]));
  const indexOf = new Map(order.map((n, i) => [n.tab, i]));
  const isCleared = (n: StageNode | undefined) => Boolean(n && saved[n.save]?.cleared);
  const isStarted = (n: StageNode) => Boolean(saved[n.save]?.cleared || saved[n.save]?.section);
  // 後ろから 見て、同じ 道で それより 後ろに クリアした ステージが あるか
  const laterCleared: boolean[] = new Array<boolean>(order.length).fill(false);
  const seen: Record<Road, boolean> = { work: false, life: false };
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const n = order[i]!;
    laterCleared[i] = seen[n.road];
    if (isCleared(n) && !n.optionalExperience) seen[n.road] = true;
  }
  // クリアした いちばん 後ろの 仕事（町の 生活の gate を 過ぎたか）
  let furthestWork = -1;
  order.forEach((n, i) => {
    if (n.road === "work" && !n.optionalExperience && isCleared(n)) furthestWork = i;
  });
  const legacy = legacyOpenSaves(saved);
  const states = order.map((node, i): StageState => {
    const cleared = isCleared(node);
    const started = isStarted(node);
    const byAfter =
      node.road === "life"
        ? node.gate === undefined
          ? node.after === null
          : (indexOf.get(node.gate) ?? Infinity) <= furthestWork
        : node.after === null || node.after.some((tab) => isCleared(byTab.get(tab)));
    const open =
      unlockAll ||
      byAfter ||
      started ||
      laterCleared[i]! ||
      legacy.has(node.save) ||
      classOpen.has(node.area);
    return { node, order: i + 1, open, cleared, started, next: false };
  });
  const warm = new Set(order.filter((n) => n.warmup).map((n) => n.save));
  const fresh = !Object.entries(saved).some(
    ([id, s]) => !warm.has(id) && Boolean(s?.cleared || s?.section || s?.done?.length),
  );
  const pending = states.filter(
    (s) => s.open && !s.cleared && !s.node.optionalExperience && (!s.node.warmup || fresh),
  );
  const classWork = [...classOpen].filter((a) => roadOf(a) === "work").map(defIndex);
  const latestClass = classWork.length > 0 ? Math.max(...classWork) : -1;
  const next =
    pending.find((s) => s.node.road === "work" && defIndex(s.node.area) === latestClass) ??
    pending.find((s) => s.node.road === "work") ??
    pending.find((s) => s.node.road === "life");
  if (next) next.next = true;
  return states;
}

/**
 * 町の 地図の はじめに 開く エリア: 仕事の 道で 始めて いる いちばん 後ろの エリア（何も 始めて いなければ エリア1）。
 * 次に 遊ぶ ステージが それより 後ろの エリアに あれば、そちらを 開く（迷わない。先生が 開いた エリア・町の 生活も）。
 */
export function initialAreaOf(states: readonly StageState[]): AreaTheme {
  let best = Math.max(0, areaIndex(states[0]?.node.area ?? "join"));
  for (const s of states) {
    if (s.started && s.node.road === "work" && !s.node.optionalExperience)
      best = Math.max(best, areaIndex(s.node.area));
  }
  const next = states.find((s) => s.next);
  if (next && areaIndex(next.node.area) > best) return next.node.area;
  return AREA_DEFS[best]!.id;
}

/** はじめに 選ぶ ステージ: その エリアの 次に 遊ぶ ステージ → まだ クリアして いない 開いた ステージ → 始めた 最後の ステージ → 先頭。 */
export function initialTabOf(states: readonly StageState[], area: AreaTheme): StageTab {
  const inArea = states.filter((s) => s.node.area === area);
  const pick =
    inArea.find((s) => s.next) ??
    inArea.find((s) => s.open && !s.cleared && !s.node.warmup) ??
    [...inArea].reverse().find((s) => s.started) ??
    inArea[0];
  return (pick ?? states[0]!).node.tab;
}

/** ステージの 画面の id から エリアを 引く。 */
export function areaOfTab(tab: StageTab, order: readonly StageNode[] = STAGE_ORDER): AreaTheme {
  return order.find((n) => n.tab === tab)?.area ?? AREAS[0]!.id;
}

/** ロックの 札の 文（「ランチを クリアすると 開きます。」）。番号の ある 仕事は「ステージ2」と 呼ぶ。 */
export function lockedTextOf(
  tab: StageTab,
  order: readonly StageNode[] = STAGE_ORDER,
): string | null {
  const after = order.find((n) => n.tab === tab)?.after?.[0];
  if (after === undefined) return null;
  const node = order.find((n) => n.tab === after);
  if (!node) return null;
  const name = typeof after === "number" ? `${t("select.stage")}${after}` : t(node.labelKey);
  return t("select.lockedAfter", { name });
}
