import { create } from "zustand";
import type { InkanSpec } from "@/lib/inkan";
import { isOptionalStageExperience } from "@/lib/stage-experiences";
import type { StageStars } from "@/lib/stage-stars";
import { currentPlace } from "@/lib/word-places";
import { castOf, type CastId } from "@/three/avatar/cast";
import type { PartId, PartsFor } from "@/three/avatar/catalog";
import {
  dateKey,
  daysBetween,
  nextDaily,
  type DailyRecord,
  type RetryRecord,
  type WeeklyRecord,
} from "@/lib/word-quiz";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * 端末に保存するもの（localStorage）。顔写真だけは大きいので IndexedDB（src/lib/photo.ts）。
 * 版（version）を上げたら migrate を足す。保存のキーは変えない（学生の進み具合が消える）。
 */

/**
 * 服の 種類。aloha（アロハシャツと 短パン）・santa（サンタ）は、変な服の 楽しみ（tomy さん 2026-12-12
 * 「変な服の人がいたほうが面白い」）。yukata（浴衣）は 夏祭りの 間だけで、着がえの 画面には 出さない。変な服の 分けは src/lib/outfit.ts。
 */
export type Outfit = "suit" | "casual" | "kigurumi" | "pajama" | "aloha" | "santa" | "yukata";
// 部品の id は 全部 src/three/avatar/catalog.ts の 表から（一覧を 2か所に 書かない）
/** 着ぐるみの どうぶつ（tomy さん 2026-11-23「服の中に着ぐるみをつくって」＋パンダ・かえる・しば犬）。 */
export type Kigurumi = PartId<"kigurumi">;
export type EyebrowStyle = PartId<"eyebrow">;
export type NoseStyle = PartId<"nose">;
export type MouthStyle = PartId<"mouth">;
export type CheekStyle = PartId<"cheek">;
export type FaceMark = PartId<"faceMark">;
export type BeardStyle = PartId<"beard">;
export type HatStyle = PartId<"hat">;
export type GlassesStyle = PartId<"glassesStyle">;
export type AccessoryStyle = PartId<"accessory">;
export type NeckwearStyle = PartId<"neckwear">;
export type BagStyle = PartId<"bagStyle">;
export type CasualStyle = PartId<"casualStyle">;
export type TopPattern = PartId<"topPattern">;
export type TopMark = PartId<"topMark">;
export type SuitStyle = PartId<"suitStyle">;
export type SuitNeck = PartId<"suitNeck">;
export type BottomStyle = PartId<"bottomStyle">;
export type ShoeType = PartId<"shoeType">;
export type SocksStyle = PartId<"socks">;
export type HairStyle = PartId<"hairStyle">;
export type HairTip = PartId<"hairTip">;
export type Figure = "m" | "f";
/** 登場人物の 顔（src/three/avatar/cast.ts）は、着がえの 画面には 出さない。 */
export type FaceShape = "classic" | "oval" | "softTaper" | CastId;

/** 保存されていない人と、まだ知らない形を読み込んだ人は、今までの形のまま。 */
export function faceShapeOf(value: unknown): FaceShape {
  return value === "oval" || value === "softTaper" || castOf(value)
    ? (value as FaceShape)
    : "classic";
}

export interface AvatarConfig {
  outfit: Outfit;
  /**
   * 服を だれが 決めたか。"self" は 学生が 着がえの 画面で 自分で 選んだ 服（入社式の 日の 着がえは 入れない）。
   * 無い ときの 寝巻き・スーツは「はじめの 服」「式の ために 着た 服」なので、広場と ふだんの 仕事の 日は
   * ふだんの 服に する（src/lib/outfit.ts）。
   */
  outfitBy?: "self";
  figure: Figure;
  /** アバターの 声の 性別（未設定の ときは figure に 合わせる。tomy さん 2026-12-10）。 */
  voiceGender?: Figure;
  skin: string;
  /** 額と目の位置は同じまま、こめかみ・ほお・あごの形を選べる。 */
  faceShape?: FaceShape;
  hair: string;
  hairStyle: HairStyle;
  glasses: boolean;
  /** めがねの 形（無ければ glasses が true のとき round）。 */
  glassesStyle?: GlassesStyle;
  /** めがねの 色。 */
  glassesColor?: string;
  /** 身長（cm）。モデルの大きさを、この高さに合わせる。 */
  height: number;
  /** 目の形（ちびキャラの顔）。 */
  eyes:
    | "round"
    | "smile"
    | "sparkle"
    | "calm"
    | "small"
    | "gloss"
    | "flick"
    | "twinkle"
    | "heart"
    | "egg"
    | "lashes"
    | "roly"
    | "dot"
    | "sharp"
    | "bright"
    | "star"
    | "sleepy"
    | "jewel"
    | "droopy"
    | "cat"
    | "cool"
    | "wing"
    | "teary"
    | "starry"
    | "jito"
    | "wide"
    | "wink"
    | "laugh"
    | "peace"
    | "softRound"
    | "softSparkle"
    | "softDroopy"
    | "softAlmond"
    | "softCat"
    | "softCool"
    | "softSmall"
    | "softShine";
  /** 目の 色（無ければ もとの こげ茶）。 */
  eyeColor?: string;
  /** まゆの 形。 */
  eyebrow?: EyebrowStyle;
  /** 鼻の 形。 */
  nose?: NoseStyle;
  /** 口の 形。 */
  mouth?: MouthStyle;
  /** ほっぺの赤み（古い保存データとの互換用）。 */
  blush: boolean;
  /** ほっぺの 種類（無ければ blush に合わせる）。 */
  cheek?: CheekStyle;
  /** 顔の ワンポイント（ばんそうこう・ほし・ほくろ）。 */
  faceMark?: FaceMark;
  /** ぼうし・ヘッドホン。 */
  hat?: HatStyle;
  /** ぼうしの 色。 */
  hatColor?: string;
  /** 髪や 耳の かざり。 */
  accessory?: AccessoryStyle;
  /** 首もとの かざり（クロマー・マフラー・ちょうネクタイ・社員証）。 */
  neckwear?: NeckwearStyle;
  /** 首もとの 色。 */
  neckColor?: string;
  /** ふだんの服のときのリュック（古い保存データとの互換用）。 */
  bag?: boolean;
  /** バッグの 種類（無ければ bag に合わせる）。 */
  bagStyle?: BagStyle;
  /** バッグの 色。 */
  bagColor?: string;
  /** ふだんの服の 上着の形（パーカー・カーディガン・Tシャツ・ジャケット）。 */
  casualStyle?: CasualStyle;
  /** くつの形（無ければ、スーツは革ぐつ・ふだんの服はスニーカー）。 */
  shoeType?: ShoeType;
  /** くつの色（無ければ、スーツは黒・ふだんの服は白）。 */
  shoes?: string;
  /** 寝巻きの色（tomy さん 2026-11-23「デフォルトは寝巻きにしてください」）。 */
  pajama?: string;
  /** 着ぐるみの どうぶつ（服が着ぐるみのとき）。 */
  kigurumi?: Kigurumi;
  /** 下の服（女性だけ選べる。無ければ、女性のスーツはスカート・ふだんの服はズボン。男性はいつもズボン）。 */
  bottom?: "pants" | "skirt";
  /** 下の 服の 形（無ければ bottom の とおり: ズボンは slim・ふだんの スカートは flare・スーツの スカートは tight）。 */
  bottomStyle?: BottomStyle;
  /** 上着の 2つ目の 色（そで・線・もよう。無ければ 服ごとの 決まった 色）。 */
  coat2?: string;
  /** 上着の もよう・むねの しるし（無ければ なし）。 */
  topPattern?: TopPattern;
  topMark?: TopMark;
  /** スーツの 形（無ければ ボタン 2つ）と 首もと（無ければ 前と 同じ 決め方。src/three/avatar/wear.ts）。 */
  suitStyle?: SuitStyle;
  suitNeck?: SuitNeck;
  /** くつした（無ければ ふつう）と その 色。 */
  socks?: SocksStyle;
  socksColor?: string;
  /** ひげ（無ければ なし。色は 髪と 同じ）。 */
  beard?: BeardStyle;
  /** 髪の 色あそび（無ければ 1色）と 2つ目の 色。 */
  hairTip?: HairTip;
  hair2?: string;
  suit: string;
  shirt: string;
  tie: string;
  coat: string;
  pants: string;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  outfit: "pajama",
  pajama: "#a9cdeb",
  figure: "m",
  skin: "#f5d5b8",
  faceShape: "classic",
  hair: "#4a3326",
  hairStyle: "model",
  glasses: false,
  glassesStyle: "none",
  glassesColor: "#2a2d35",
  height: 168,
  eyes: "round",
  eyebrow: "soft",
  nose: "dot",
  mouth: "smile",
  blush: true,
  cheek: "round",
  faceMark: "none",
  hat: "none",
  hatColor: "#3b6ea5",
  accessory: "none",
  neckwear: "none",
  neckColor: "#c83e4d",
  bag: true,
  bagStyle: "backpack",
  bagColor: "#2b2f37",
  casualStyle: "hoodie",
  suit: "#2f3a5e",
  shirt: "#f4f6f8",
  tie: "#1f3f7a",
  coat: "#8a8f98",
  pants: "#3a3d44",
};

export interface Profile {
  name: string;
  nickname: string;
  hasPhoto: boolean;
  /** 学校（AUPP / CADT）。空は まだ えらんでいない。academy の profiles.university と同じ値。 */
  university?: "" | "AUPP" | "CADT";
  /** 何期生（1〜5）。0 は まだ えらんでいない。academy の profiles.cohort と同じ値。 */
  cohort?: number;
}

export interface StageProgress {
  section?: string;
  cleared?: boolean;
  clearedAt?: string;
  /** クリア時の 星評価（1〜5）。 */
  stars?: StageStars;
  nonGatingExperience?: true;
  skippedExperiences?: string[];
  /** 一度でも 終えた 場面（id）。「はじめから」でも 消さない（復習の 一覧の 印。docs/design/06_報告と復習.md）。 */
  done?: string[];
}

/** 章の おわりの 報告（docs/design/06_報告と復習.md）。合格した 文を 端末に 残す（DB には 送らない）。 */
export interface WrapReport {
  /** one = 1文で 報告した。three = 3文（結論・理由・次に する こと）で 報告した。 */
  mode: "one" | "three";
  text: string;
  at: string;
}

/**
 * ことばノートの 1語（docs/design/04_ことばと読む補助.md）。
 * 押して 調べた ことばが 自動で 入る。ヒントを 見ても 点は 引かない（数えるだけ）。
 */
export interface WordNote {
  /**
   * つまずきの 目安（先生の 画面の「つまずいた 言葉」に 使う。DB の 形は 前と 同じ）。
   * 0 予告で 見ただけ・1 カードを 開いた・4「知らない」を 押した。
   */
  level: number;
  /** 自分で 押した 印（true 知って いる・false 知らない）。押して いなければ 無し。 */
  know?: boolean;
  /** 押した 回数。 */
  taps: number;
  /** ことば チェックで 正解した（★）。 */
  ok?: boolean;
  /**
   * はじめて ★が 付いた 時（ISO。2026-12-08 に 足した）。ことばノートの「今週 おぼえた ことば」に 使う。
   * 前の 保存の ★には 無い（いつ 付いたか 分からないので、今週には 入れない）。
   */
  okAt?: string;
  /** さいごに 見た 時（ISO）。 */
  at: string;
  /**
   * はじめて 出会った 場所（src/lib/word-places.ts の PlaceId。2026-12-08 に 足した）。
   * 前の 保存には 無い。無い ときは 台本から 決める（placeOfWord）。
   */
  place?: string;
}

interface PersistedState {
  profile: Profile;
  avatar: AvatarConfig;
  stages: Record<string, StageProgress>;
  inventory: string[];
  icocaBalance: number;
  memo: string;
  /** 一度読んだ豆知識（ずかん）。 */
  tipsSeen: string[];
  /** 修了証の 報告の 文（学生が書いた文）。 */
  reportText: string;
  /** 定期券を買った日（YYYY-MM-DD）。券面の「〜から〜まで」に使う。 */
  passStart?: string;
  /**
   * 入社式の 前の 日の 夜に、地図の 画面で 決めた 家を 出る 時間（「8:00」。docs/design/21_行き方を調べる.md）。
   * 次の 日の 入社式の 会場で、おそく 着いたかどうかを これで 決める。「最初から」で 消す。
   */
  leaveAt?: string;
  /** 検索結果から確定した教材内の経路ID。住所・自由入力は保存しない。 */
  commuteRoute?: string;
  /** ことばノート（content/words.json の id → 記録）。「最初から」でも 消さない。 */
  words: Record<string, WordNote>;
  /** 章の おわりの 報告（content/reports.json の id → 合格した 文）。「最初から」でも 消さない。 */
  wrapReports: Record<string, WrapReport>;
  /** 食べ物ずかん（たのんだ 料理。content/foods.json の id）。「最初から」でも 消さない。 */
  foods: string[];
  /** 今日の ことば 5問の 記録（さいごに 終えた 日・つづけた 日数）。 */
  daily?: DailyRecord;
  /** 1週間に 1回の 大きい テストの 記録（D4）。 */
  weekly?: WeeklyRecord;
  /** 大きい テストで まちがえた ことば（次の 日の 5問に 先に 入る）。 */
  retry?: RetryRecord;
  /** 食べ物ずかんで「調べる」を 終えた 料理の id。 */
  foodNotes: string[];
  /** 見つけた「日本の なぜ？」（content/whys.json の id）。「最初から」でも 消さない。 */
  whys: string[];
  /**
   * もう 出した 区切りの カード（src/lib/cheer.ts の「star:10」「why:all」など）。2回 出さない。
   * 無くて よい 項目（古い 保存でも 壊れない）。
   */
  cheered?: string[];
  /** 遊んで いる とちゅうの ステージの 成績（星を 決める。src/lib/stage-stars.ts）。 */
  stageScores?: Record<string, { score: number; total: number }>;
  /** はんこの 店で 注文した 印鑑（受け取る 前）。docs/design/27_買い物と印鑑.md。「最初から」でも 消さない。 */
  inkanOrder?: InkanSpec;
  /** 受け取った 自分の 印鑑（修了証・郵便の 受け取りで 使う）。「最初から」でも 消さない。 */
  inkan?: InkanSpec;
  /** 印鑑を 押した 修了証（ステージの id → 押した ときの 印鑑）。 */
  certInkan?: Record<string, InkanSpec>;
}

interface GameState extends PersistedState {
  setProfile: (p: Partial<Profile>) => void;
  setAvatar: (a: Partial<AvatarConfig>) => void;
  setSection: (stageId: string, section: string) => void;
  setSkippedExperiences: (stageId: string, sections: string[]) => void;
  clearStage: (stageId: string, stars?: StageStars) => void;
  resetStage: (stageId: string) => void;
  /** 場面を 終えた（台本と ことば チェックが 終わった）。 */
  finishSection: (stageId: string, sectionId: string) => void;
  /** 章の おわりの 報告に 合格した。3文で 合格した 記録は、1文の 記録で 上書きしない。 */
  setWrapReport: (id: string, mode: WrapReport["mode"], text: string) => void;
  setInkanOrder: (spec: InkanSpec) => void;
  setInkan: (spec: InkanSpec) => void;
  /** 修了証に 自分の 印鑑を 押す（まだ 持って いなければ 何も しない）。 */
  stampCert: (stageId: string) => void;
  /** 最初の場面から始めるとき、前に遊んだときの 持ち物・残高・定期券の日・報告を消す。 */
  resetRun: () => void;
  give: (item: string) => void;
  has: (item: string) => boolean;
  charge: (yen: number) => void;
  setMemo: (memo: string) => void;
  seeTip: (id: string) => void;
  setReport: (text: string) => void;
  setPassStart: (date: string) => void;
  setLeaveAt: (hm: string) => void;
  setCommuteRoute: (id: string) => void;
  /** ことばを 押して 調べた（level は 見た 段）。ことばノートに 入る。 */
  meetWord: (id: string, level: number) => void;
  /** 料理を たのんだ（食べ物ずかんに 入る）。 */
  eatFood: (id: string) => void;
  noteFood: (id: string) => void;
  findWhy: (id: string) => void;
  /** 今日の ことば 5問を 終えた。 */
  finishDaily: () => void;
  /** 大きい テストを 終えた（まちがえた ことばは、次の 日の 5問に 入る）。 */
  finishWeekly: (ok: number, total: number, missed: string[]) => void;
  /** カードの「知って いる」「知らない」を 押した（押した 回数は 増やさない）。 */
  markWord: (id: string, know: boolean) => void;
  /** ことば チェックで 正解した（★を 付ける）。 */
  passWord: (id: string) => void;
  /** 予告で 見た・チェックで 出た ことばを、ことばノートに 入れる（押した 回数は 増やさない）。 */
  noteWord: (id: string) => void;
  /** 区切りの カードを 出した（2回 出さない）。 */
  markCheered: (key: string) => void;
}

/**
 * 前の 版の 保存を 今の 形に そろえる（版を 上げたら ここに 足す）。
 * 版1 → 2: アバターに身長が増えた（無い人は決まった値）
 */
export function migrateGame(persisted: unknown, version: number): PersistedState {
  const s = persisted as PersistedState;
  // 版2 → 3: ちびキャラの目とほっぺが増えた
  if (version < 3 && s?.avatar) s.avatar = { ...DEFAULT_AVATAR, ...s.avatar };
  // 色や 目が 抜けて いる 保存は、決まった 物で うめる（服や 小物は うめない。前と 同じ 見た目の まま）
  if (s?.avatar) {
    const { skin, hair, hairStyle, height, eyes, suit, shirt, tie, coat, pants } = DEFAULT_AVATAR;
    const base = { skin, hair, hairStyle, height, eyes, suit, shirt, tie, coat, pants };
    s.avatar = { ...base, ...s.avatar };
  }
  // 版3 → 4: ことばノートが 増えた
  if (s && !s.words) s.words = {};
  if (s && !s.foods) s.foods = [];
  if (s && !s.foodNotes) s.foodNotes = [];
  if (s && !s.whys) s.whys = [];
  // 版4 → 5: 章の おわりの 報告が 増えた
  if (s && !s.wrapReports) s.wrapReports = {};
  // 版5 → 6: 自分の 顔を 選べる ように なった。前から 写真が ある 人も、はじめは アバターの 顔
  // 版6 → 7: 自分の 顔を 選ぶ 所を 消した（キャラクターの 顔は いつも アバター。tomy さん 2026-12-15）。
  // 版6 で 入れた faceMode は 捨てる（写真そのもの・hasPhoto は 残す）
  if (version < 7 && s?.profile) {
    const profile: Partial<Record<string, unknown>> = { ...s.profile };
    delete profile.faceMode;
    s.profile = profile as unknown as Profile;
  }
  return s;
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      profile: {
        name: "",
        nickname: "",
        hasPhoto: false,
        university: "",
        cohort: 0,
      },
      avatar: DEFAULT_AVATAR,
      stages: {},
      inventory: [],
      icocaBalance: 0,
      memo: "",
      tipsSeen: [],
      reportText: "",
      words: {},
      wrapReports: {},
      foods: [],
      foodNotes: [],
      whys: [],
      findWhy: (id) => set((s) => (s.whys.includes(id) ? s : { whys: [...s.whys, id] })),
      finishDaily: () =>
        set((s) => {
          const today = dateKey();
          return {
            daily: nextDaily(s.daily, today),
            // 大きい テストの 7日は、はじめて 今日の 5問を 終えた 日から 数える
            weekly: s.weekly ?? { since: today },
            // まちがえた ことばは、テストの 次の 日の 5問に 入ったので 消す
            retry: s.retry && daysBetween(s.retry.from, today) >= 1 ? undefined : s.retry,
          };
        }),
      finishWeekly: (ok, total, missed) =>
        set(() => {
          const today = dateKey();
          return {
            weekly: { since: today, ok, total },
            retry: missed.length > 0 ? { from: today, ids: [...new Set(missed)] } : undefined,
          };
        }),
      noteFood: (id) =>
        set((s) => (s.foodNotes.includes(id) ? s : { foodNotes: [...s.foodNotes, id] })),
      eatFood: (id) => set((s) => (s.foods.includes(id) ? s : { foods: [...s.foods, id] })),
      meetWord: (id, level) =>
        set((s) => {
          const old = s.words[id];
          return {
            words: {
              ...s.words,
              [id]: {
                ...old,
                ...(old ? {} : { place: currentPlace() }),
                level: Math.max(old?.level ?? 0, level),
                taps: (old?.taps ?? 0) + 1,
                at: new Date().toISOString(),
              },
            },
          };
        }),
      markWord: (id, know) =>
        set((s) => {
          const old = s.words[id];
          return {
            words: {
              ...s.words,
              [id]: {
                ...old,
                ...(old ? {} : { place: currentPlace() }),
                level: know ? (old?.level ?? 1) : 4,
                taps: old?.taps ?? 0,
                know,
                at: new Date().toISOString(),
              },
            },
          };
        }),
      noteWord: (id) =>
        set((s) =>
          s.words[id]
            ? s
            : {
                words: {
                  ...s.words,
                  [id]: { level: 0, taps: 0, at: new Date().toISOString(), place: currentPlace() },
                },
              },
        ),
      passWord: (id) =>
        set((s) => {
          const old = s.words[id];
          return {
            words: {
              ...s.words,
              [id]: {
                level: old?.level ?? 0,
                taps: old?.taps ?? 0,
                at: old?.at ?? new Date().toISOString(),
                ...(old?.place ? { place: old.place } : {}),
                ok: true,
                // はじめて ★が 付いた 時（もう ★が ある ときは 前の 時の まま）
                ...(old?.ok
                  ? old.okAt
                    ? { okAt: old.okAt }
                    : {}
                  : { okAt: new Date().toISOString() }),
              },
            },
          };
        }),
      markCheered: (key) =>
        set((s) => (s.cheered?.includes(key) ? s : { cheered: [...(s.cheered ?? []), key] })),
      setPassStart: (date) => set({ passStart: date }),
      setLeaveAt: (hm) => set({ leaveAt: hm }),
      setCommuteRoute: (id) => set({ commuteRoute: id }),
      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),
      setAvatar: (a) => set((s) => ({ avatar: { ...s.avatar, ...a } })),
      setSection: (stageId, section) =>
        set((s) => ({ stages: { ...s.stages, [stageId]: { ...s.stages[stageId], section } } })),
      setSkippedExperiences: (stageId, sections) =>
        set((s) => ({
          stages: {
            ...s.stages,
            [stageId]: { ...s.stages[stageId], skippedExperiences: sections },
          },
        })),
      clearStage: (stageId, stars) =>
        set((s) => {
          const prev = s.stages[stageId];
          const nextStars = Math.max(prev?.stars ?? 0, stars ?? 5) as StageStars;
          return {
            stages: {
              ...s.stages,
              [stageId]: {
                ...prev,
                cleared: true,
                clearedAt: prev?.clearedAt ?? new Date().toISOString(),
                stars: nextStars,
                ...(!prev?.cleared && isOptionalStageExperience(stageId)
                  ? { nonGatingExperience: true as const }
                  : {}),
                section: undefined,
              },
            },
          };
        }),
      resetStage: (stageId) =>
        set((s) => ({
          stages: { ...s.stages, [stageId]: { ...s.stages[stageId], section: undefined } },
        })),
      finishSection: (stageId, sectionId) =>
        set((s) => {
          const cur = s.stages[stageId];
          if (cur?.done?.includes(sectionId)) return s;
          return {
            stages: { ...s.stages, [stageId]: { ...cur, done: [...(cur?.done ?? []), sectionId] } },
          };
        }),
      setWrapReport: (id, mode, text) =>
        set((s) => {
          if (s.wrapReports[id]?.mode === "three" && mode === "one") return s;
          return {
            wrapReports: {
              ...s.wrapReports,
              [id]: { mode, text: text.slice(0, 600), at: new Date().toISOString() },
            },
          };
        }),
      setInkanOrder: (inkanOrder) => set({ inkanOrder }),
      setInkan: (inkan) => set({ inkan }),
      stampCert: (stageId) =>
        set((s) => (s.inkan ? { certInkan: { ...s.certInkan, [stageId]: s.inkan } } : s)),
      resetRun: () =>
        set({
          inventory: [],
          icocaBalance: 0,
          passStart: undefined,
          leaveAt: undefined,
          commuteRoute: undefined,
          reportText: "",
          memo: "",
        }),
      give: (item) =>
        set((s) => (s.inventory.includes(item) ? s : { inventory: [...s.inventory, item] })),
      has: (item) => get().inventory.includes(item),
      charge: (yen) => set((s) => ({ icocaBalance: Math.min(20000, s.icocaBalance + yen) })),
      setMemo: (memo) => set({ memo }),
      seeTip: (id) => set((s) => (s.tipsSeen.includes(id) ? s : { tipsSeen: [...s.tipsSeen, id] })),
      setReport: (reportText) => set({ reportText }),
    }),
    {
      name: "nexmax-it-quest:game",
      version: 7,
      storage: createJSONStorage(() => localStorage),
      migrate: migrateGame,
      partialize: (s): PersistedState => ({
        profile: s.profile,
        avatar: s.avatar,
        stages: s.stages,
        inventory: s.inventory,
        icocaBalance: s.icocaBalance,
        memo: s.memo,
        tipsSeen: s.tipsSeen,
        reportText: s.reportText,
        passStart: s.passStart,
        leaveAt: s.leaveAt,
        commuteRoute: s.commuteRoute,
        words: s.words,
        foods: s.foods,
        foodNotes: s.foodNotes,
        whys: s.whys,
        daily: s.daily,
        weekly: s.weekly,
        retry: s.retry,
        wrapReports: s.wrapReports,
        cheered: s.cheered,
        stageScores: s.stageScores,
        inkanOrder: s.inkanOrder,
        inkan: s.inkan,
        certInkan: s.certInkan,
      }),
    },
  ),
);

export type Quality = "normal" | "low";

interface SettingsState {
  /** Gemini の キー。この端末の中だけに置く（AGENTS.md 必ず守るルール4）。 */
  geminiKey: string;
  geminiOk: boolean;
  furigana: boolean;
  quality: Quality;
  /**
   * 学生が 設定の 画面で 画質を 自分で 選んだ（または「軽く する」の カードに 答えた）。
   * true の 間は 自動で 画質を 変えない（docs/design/12_日本の3D素材.md「画質の切りかえ」）。古い 保存データでは false。
   */
  qualityChosen?: boolean;
  /** はじめて 開いた ときの 自動の 画質の 判定を、もう した。 */
  qualityAuto?: boolean;
  textScale: 1 | 1.15 | 1.3;
  sound: boolean;
  /** 自動読み上げの明示設定。保存キーは互換性のため維持。空のIDはログインしていない人。 */
  teacherDialogueAudio: Record<string, boolean>;
  /** 読み上げの 速さ（初期値 0.75倍）。 */
  speakSpeed?: 0.75 | 1 | 1.25;
  /** やることリストで、できたものを かくす。 */
  hideDoneTodos?: boolean;
  /** 右上のメモを大きく出す。 */
  memoBig?: boolean;
  /** 「点線の ことばは 押せる」の 案内を、もう 見た。 */
  wordHelpSeen?: boolean;
  /**
   * 着がえの 画面で はじめに 選んだ「男性・女性・どちらも」。ならべる 部品を 分けるだけの 設定で、
   * この 端末の 中だけに 置く（学生 本人の 性別として 集めない・ほかの 人にも 先生にも 送らない）。
   */
  avatarParts?: PartsFor;
  setSettings: (s: Partial<Omit<SettingsState, "setSettings">>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      geminiKey: "",
      geminiOk: false,
      furigana: true,
      quality: "normal",
      qualityChosen: false,
      qualityAuto: false,
      textScale: 1,
      sound: true,
      teacherDialogueAudio: {},
      speakSpeed: 0.75,
      setSettings: (s) => set(s),
    }),
    {
      name: "nexmax-it-quest:settings",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

/** カタカナ（と長音・中黒・空白）だけか。名前の欄のチェック。 */
export function isKatakanaName(name: string): boolean {
  return /^[ァ-ヶー・\s\u3000]+$/.test(name.trim()) && name.trim().length > 0;
}

/** タイトルの「スタート」を押せるか（必須の設定がそろったか）。 */
export function isSetupComplete(
  profile: Profile,
  opts: { loginRequired: boolean; loggedIn: boolean },
) {
  if (!isKatakanaName(profile.name) || profile.nickname.trim().length === 0) return false;
  if (opts.loginRequired && !opts.loggedIn) return false;
  return true;
}
