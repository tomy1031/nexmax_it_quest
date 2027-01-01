import { create } from "zustand";
import type { HintLadder, SceneId, SpeakerId, PanelId } from "@/content/schema";
import type { Wear } from "@/lib/outfit";
import type { Expression } from "@/three/chibi";

/**
 * いま遊んでいるステージの画面の状態（保存しない）。runner が書き、画面の部品と 3D の場面が読む。
 * 毎フレーム変わる値（人の位置など）はここに入れない。
 */
export interface Line {
  who: SpeakerId;
  text: string;
  pose?: string;
}

export interface Objective {
  text: string;
  target?: string;
  arrow: boolean;
  hints: string[];
  /** 3段の ヒント（あれば hints の 代わりに 使う。docs/design/12_1日目の流れ.md §3）。 */
  ladder?: HintLadder;
  lines: string[];
}

/** 自動で書くメモの1つ（タイトルと くわしい文）。 */
export interface MemoItem {
  id: string;
  title: string;
  text: string;
}

/** やることリストの1つ。 */
export interface Todo {
  id: string;
  text: string;
  done: boolean;
}

export interface PlayState {
  stageId: string;
  /** いまの ステージの 日（台本の day。MM-DD）。季節と カレンダーが 使う（src/lib/season.ts）。無ければ null。 */
  stageDay: string | null;
  sectionId: string;
  chapter: number;
  scene: SceneId | null;
  spawn: string;
  /** 場面を作り直すための番号（同じ場面へ jump したときも作り直す）。 */
  sceneKey: number;
  line: Line | null;
  objective: Objective | null;
  hintLevel: number;
  /**
   * パネルの 💡（HintLadder）が 2段目で 光らせて いる 所（data-hint-target か Interactable の id）。
   * 目当て（objective）の ladder の 光は ここに 入れず、hintTargetOf() が hintLevel から 出す。
   */
  hintTarget: string | null;
  /** right は 正しい 札の 番号（管理者の「合格に して 進む」だけが 使う。画面には 出さない）。 */
  choice: { prompt: string; options: string[]; noWords?: boolean; right?: number } | null;
  tip: string | null;
  panel: { id: PanelId; mode?: string } | null;
  /** 学生が 自分の ことばで 答える 欄（台本の hanasu。panel "hanasu" と 一緒に 出る）。 */
  hanasu: {
    id: string;
    /** 相手が さいごに 言った 文。 */
    ask: Line | null;
    show: "kiroku" | null;
    frames: string[];
    ladder: HintLadder | null;
    model: string;
    /** 3回 伝わらなかった（見本と「つぎへ 進む」を 出す）。 */
    stuck: boolean;
  } | null;
  verdict: { ok: boolean; text: string } | null;
  dream: { text: string; icon: string; x?: number; y?: number }[] | null;
  /** 思いうかべる場面の絵（なければ絵文字を出す）。 */
  dreamImage: string | null;
  /** 思いうかべる 場面の 見出し（無ければ いつもの 見出し）。 */
  dreamTitle: string | null;
  /**
   * 1日の 時計を 大きく 出して いる（台本の day-clock）。出して いる 間は dream を 空の 配列に して、
   * 「つぎへ」で 進む・歩けない などの 決まりを 思いうかべる 場面と 同じに する。
   */
  dayClock: "today" | "complete" | null;
  /**
   * 日付と 時間の 札（台本の time-card）。出して いる 間は dream を 空の 配列に する（day-clock と 同じ）。
   * date は 出す 日（入社式の 日から day 日 ずらした 日）。
   */
  timeCard: { date: Date; time: string; lead?: string; note?: string } | null;
  /** 寝て いる 間の 幕（台本の sleep。Zzz と 時計の 針）。出して いる 間は dream を 空の 配列に する。 */
  sleep: { from: string; to: string; ms: number } | null;
  /** 寝た あとの 暗い 幕（次の 場面の 始めの 札が 出て、閉じるまで 残す。明るい 部屋が 先に 見えない ように）。 */
  curtain: boolean;
  /**
   * 3D の 時計（家の 目覚まし）に 出す 時刻。台本の time-card・sleep が 決める。null なら 場面の 決まった 時刻。
   */
  clock: string | null;
  focus: string | null;
  chapterBanner: number | null;
  log: Line[];
  ended: boolean;
  /** いま待っている合図（テストと開発の道具が使う）。 */
  waitingFor: string | null;
  /** やることリスト（台本の todo-add で足し、todo-done で横線）。 */
  todos: Todo[];
  /** 自動で書くメモ（台本の memo-add）。 */
  memos: MemoItem[];
  /** 画面の部品が あとから 決める 文（メモの %heard% など。ステージ2の 質問の 時間が 書く）。 */
  vars: Record<string, string>;
  /** 場面の 始めに 予告する ことば（content/words.json の id）。出て いない ときは null。 */
  wordPreview: string[] | null;
  /** 場面の 終わりの「ことば チェック」で 聞く ことば（id）。出て いない ときは null。 */
  wordCheck: string[] | null;
  /** いま 開いて いる ことばの カード（id）。文の 中の ことばを 押すと 開く。 */
  wordCard: string | null;
  /** 開いて いる「日本の なぜ？」（content/whys.json の id）。台本は 待たない。 */
  why: string | null;
  /** かべの 滝の 地図を 大きく 見て いる（台本は 待たない。docs/design/24_レクチャーの時間.md §3-5）。 */
  takiMap: boolean;
  /**
   * 「今日は ここまで」で 止まって いる（docs/design/05_先生の画面.md §4）。止まって いない ときは null。
   * sectionId は 入ろうと した 場面、sectionIds は その ステージの 場面の 順番（開いたかを 確かめる のに 使う）。
   */
  lock: { stageId: string; sectionId: string; sectionIds: string[] } | null;
  /**
   * 台本の wear。この ステージの 間だけ 着る 服（保存した アバターは 変えない。src/stages/wear.ts）。
   * null なら 学生が 選んだ 服の まま。
   */
  wear: Wear | null;
  /** 台本の face。自分の 表情（null なら セリフの 文から 決める。src/three/my-face.ts）。 */
  face: { expr: Expression } | null;
}

export const initialPlay: PlayState = {
  stageId: "",
  stageDay: null,
  sectionId: "",
  chapter: 1,
  scene: null,
  spawn: "",
  sceneKey: 0,
  line: null,
  objective: null,
  hintLevel: 0,
  hintTarget: null,
  choice: null,
  tip: null,
  panel: null,
  hanasu: null,
  verdict: null,
  dream: null,
  dreamImage: null,
  dreamTitle: null,
  dayClock: null,
  timeCard: null,
  sleep: null,
  curtain: false,
  clock: null,
  focus: null,
  chapterBanner: null,
  log: [],
  ended: false,
  waitingFor: null,
  todos: [],
  memos: [],
  vars: {},
  wordPreview: null,
  wordCheck: null,
  wordCard: null,
  why: null,
  takiMap: false,
  lock: null,
  wear: null,
  face: null,
};

export const usePlay = create<PlayState>(() => initialPlay);

/**
 * 3D の 中の 物が いま 何を 出して いるか（カレンダーの 日・時計の 時刻 など）。テストが window.__quest.probes() で 読む。
 * 描く たびに 上書きする（画面は 変えない。データの 写し）。
 */
export const probes: Record<string, string> = {};

/** runner が待っている「学生の操作」を、画面の部品から解く。 */
export const waits: {
  next: (() => void) | null;
  choice: ((i: number) => void) | null;
  panel: ((result?: unknown) => void) | null;
  tip: (() => void) | null;
  /** ことばの 予告・ことば チェックを 閉じるのを 待つ。 */
  words: (() => void) | null;
  /** 「今日は ここまで」が 開くのを 待つ。 */
  lock: (() => void) | null;
} = { next: null, choice: null, panel: null, tip: null, words: null, lock: null };

export const playActions = {
  advance(): void {
    const w = waits.next;
    waits.next = null;
    w?.();
  },
  choose(i: number): void {
    const w = waits.choice;
    waits.choice = null;
    w?.(i);
  },
  closePanel(result?: unknown): void {
    const w = waits.panel;
    waits.panel = null;
    w?.(result);
  },
  closeTip(): void {
    const w = waits.tip;
    waits.tip = null;
    w?.();
  },
  /** ことばの 予告・ことば チェックを 閉じて、台本を 先へ 進める。 */
  closeWords(): void {
    const w = waits.words;
    waits.words = null;
    w?.();
  },
  /** 画面だけを 出す（テスト用。台本を 通さずに 報告の 画面などを 確かめる）。閉じると 消える。 */
  openPanel(id: PanelId, mode?: string): void {
    usePlay.setState({ panel: { id, mode } });
    waits.panel = () => usePlay.setState({ panel: null });
  },
  /** 「今日は ここまで」が 開いた（台本を 先へ 進める）。 */
  unlock(): void {
    const w = waits.lock;
    waits.lock = null;
    w?.();
  },
  /** ことばの カードを 開く・閉じる（台本は 止めない）。 */
  openWord(id: string): void {
    usePlay.setState({ wordCard: id });
  },
  closeWord(): void {
    usePlay.setState({ wordCard: null });
  },
  openWhy(id: string): void {
    usePlay.setState({ why: id });
  },
  closeWhy(): void {
    usePlay.setState({ why: null });
  },
  openTakiMap(): void {
    usePlay.setState({ takiMap: true });
  },
  closeTakiMap(): void {
    usePlay.setState({ takiMap: false });
  },
};

/**
 * 3D の 中を 歩かせる パネル（画面を ふさがず、自分で 3D の 目当てを 出す 物。TesterController）。
 * この パネルの 間も、3D の 目当ての ヒント（吹き出し・光）を 出す。
 */
export const WALK_PANELS: ReadonlySet<PanelId> = new Set<PanelId>(["tester"]);

/**
 * 暗い 幕（Panels.tsx の 共通の 入れ物）を 使わず、自分の 出し方で 出す パネル。
 * 3D（話す 人・ホワイトボード・オフィス・不在票）を 見ながら 使う ので、この 間も 3D を 毎こま 描く。
 * Panels.tsx で 共通の 入れ物より 前に 返す パネルを 足したら、ここにも 足す。
 */
export const LIVE_3D_PANELS: ReadonlySet<PanelId> = new Set<PanelId>([
  "talk",
  "listening",
  "listening-lines",
  "meeting",
  "minutes",
  "tester",
  "incident",
  "redeliver",
  "skillsheet",
  "jiko-listen",
  "seiri",
  "miseru",
  "uchiawase",
  "kokai",
  "furikaeri",
  "ido-happyo",
  "hanasu",
]);

/** ネオンモールの 仕事の 画面の うち、3D（レジ・モニター・エレベーター）を 見ながら 使う 物。 */
const NEON_LIVE_MODES = new Set(["toosu", "point", "ichipun"]);

/**
 * うしろの 3D を 止めて よいか（暗い 幕の パネルが 開いて いる 間）。
 * 止めた 間は 変わった ときだけ 描く（frameloop demand）。3D を 毎こま 描くと、遅い PC
 * （CI の ソフトウェアの 描画）では 入力・通信の 返事の 処理が 何秒も 待たされ、
 * 「読んで います…」の まま 進まない・文字の 入力が もたつく（2026-12-15）。
 */
export function panelFreezes3D(panel: PlayState["panel"]): boolean {
  // 社内コンペの 発表の 紙（junbi）だけは 画面 いっぱいの 作業（発表・質問は スクリーンの スライドを 見ながら 話す）
  if (panel?.id === "ido-happyo" && panel.mode === "junbi") return true;
  // ページを 見せる: AI に 伝える（tsutaeru）だけは 画面 いっぱいの 作業（ほかは スクリーンと 顔を 見ながら 話す）
  if (panel?.id === "miseru" && panel.mode === "tsutaeru") return true;
  if (panel?.id === "neon") return !NEON_LIVE_MODES.has((panel.mode ?? "").split(":")[0]!);
  // 公開: 2人に 見せる 会議（Zoomの 画面を 見ながら 話す）だけ 3D を 描く
  if (panel?.id === "kokai" && panel.mode !== "yoyaku:miseru") return true;
  return !!panel && !LIVE_3D_PANELS.has(panel.id);
}

/**
 * うしろの 3D を 止めて よい 画面が 出て いるか。
 * パネルの ほかに、場面の 始めの「この 場面の ことば」と 終わりの ことば チェックも 画面を おおうので 止める
 * （止めないと、遅い PC では カードを 押しても 1分 近く 進まない ことが あった。2026-12-22）。
 * 豆知識の カードも 画面を おおう ので 止める（遅い PC で 20秒 たっても 画面が 描き終わらない ことが あった。2026-12-23）。
 */
export function freezes3D(
  s: Pick<PlayState, "panel" | "wordPreview" | "wordCheck" | "tip">,
): boolean {
  return (
    s.wordPreview !== null || s.wordCheck !== null || s.tip !== null || panelFreezes3D(s.panel)
  );
}

/** パネルが 画面を ふさいで いるか（3D の 目当ての ヒントを 出さない）。 */
export function panelCovers(panel: PlayState["panel"]): boolean {
  return !!panel && !WALK_PANELS.has(panel.id);
}

/** いま ヒントで 光らせる 所。パネルが 開いて いる 間は パネルの 💡 の 物だけ、ほかは 目当ての ladder の 2段目。 */
export function hintTargetOf(
  s: Pick<PlayState, "panel" | "hintTarget" | "objective" | "hintLevel">,
) {
  if (panelCovers(s.panel) || s.hintTarget) return s.hintTarget;
  const ladder = s.objective?.ladder;
  return ladder && s.hintLevel >= 2 ? ladder.look.target : null;
}
