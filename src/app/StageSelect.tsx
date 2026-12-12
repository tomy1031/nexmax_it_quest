import { TownMap } from "@/app/TownMap";
import { currentSeason } from "@/lib/season";
import { shopWordCount } from "@/lib/word-places";
import { wordById } from "@/lib/words";
import { areaProgress, isAreasNight, type AreaTheme, type TownArea } from "@/three/town-layout";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import stage1 from "@content/stages/stage1.json";
import stage2 from "@content/stages/stage2.json";
import stage3 from "@content/stages/stage3.json";
import lunch from "@content/stages/lunch.json";
import lunch2 from "@content/stages/lunch2.json";
import nomikai from "@content/stages/nomikai.json";
import konbini from "@content/stages/konbini.json";
import supermarket from "@content/stages/supermarket.json";
import kusuri from "@content/stages/kusuri.json";
import byoin from "@content/stages/byoin.json";
import yakusho from "@content/stages/yakusho.json";
import ginko from "@content/stages/ginko.json";
import gomi from "@content/stages/gomi.json";
import bosai from "@content/stages/bosai.json";
import yubin from "@content/stages/yubin.json";
import ame from "@content/stages/ame.json";
import shogai from "@content/stages/shogai.json";
import nippo from "@content/stages/nippo.json";
import review from "@content/stages/review.json";
import denwa from "@content/stages/denwa.json";
import shitsumon from "@content/stages/shitsumon.json";
import mail from "@content/stages/mail.json";
import kaerimichi from "@content/stages/kaerimichi.json";
import skillsheet from "@content/stages/skillsheet.json";
import { useAuth } from "@/lib/auth";
import { isDevTools } from "@/lib/env";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { QUIZ_MIN, dateKey, weeklyDue } from "@/lib/word-quiz";
import type { ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { OsakaPlanetScene } from "@/three/OsakaPlanetScene";
import { StageAvatarOverlay } from "@/three/StageAvatarOverlay";
import { SceneList } from "@/app/SceneList";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { WordQuiz, type QuizMode } from "@/ui/hud/WordQuiz";
import { CertShelf } from "@/ui/hud/Menu";
import { WHYS } from "@/lib/whys";
import { GameIcon } from "@/ui/GameIcon";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { IconPlay } from "@/ui/icons";

const BASE = import.meta.env.BASE_URL;
const REACTIONS: ChibiMotion[] = ["wave", "cheer", "twirl"];

/** ステージ選択の背景画像（nanobanana 生成・エリア別。今後の構成変更時も差し替えやすい 1か所管理）。 */
const AREA_BG_IMG: Record<AreaTheme, string> = {
  onboarding: "img/ui/bg-area-onboarding.webp",
  work: "img/ui/bg-area-work.webp",
  team: "img/ui/bg-area-team.webp",
  life: "img/ui/bg-area-life.webp",
  kurashi: "img/ui/bg-area-kurashi.webp",
  // SES（エリア6）の 背景は まだ 無いので、会社の エリア（エリア2）の 絵を 使う
  ses: "img/ui/bg-area-work.webp",
};

/** 町の 建物（= ステージの カード）の id。 */
type StageTab =
  | 1
  | 2
  | 3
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
  | "ame"
  | "shogai"
  | "nippo"
  | "review"
  | "denwa"
  | "shitsumon"
  | "mail"
  | "skillsheet";

/** 各ステージのアイコン画像（public/img/ui/flow/*.webp）。 */
const STAGE_NODE_IMG: Record<StageTab, string> = {
  1: "station",
  life: "bento",
  nomikai: "toast",
  kaerimichi: "moon",
  2: "laptop",
  nippo: "memo",
  review: "wrench",
  shitsumon: "chat",
  denwa: "phone",
  mail: "mail",
  ame: "umbrella",
  3: "office",
  shogai: "magnifier",
  life2: "pasta",
  konbini: "onigiri",
  supermarket: "tag",
  kusuri: "medicine",
  byoin: "ear",
  yakusho: "idcard",
  ginko: "yen",
  gomi: "clock",
  yubin: "receipt",
  bosai: "smartphone",
  skillsheet: "handshake",
};

/** ステージ数ごとの 曲がり道ノード座標（%）。左下の 3D アバターと重ならない 芝生エリアに 配置。 */
function stagePathCoords(count: number): { x: number; y: number }[] {
  const presets: Record<number, { x: number; y: number }[]> = {
    // ステージが 1つの エリア（SES）: まん中に 置く
    1: [{ x: 50, y: 58 }],
    3: [
      { x: 35, y: 66 },
      { x: 58, y: 49 },
      { x: 80, y: 60 },
    ],
    4: [
      { x: 31, y: 70 },
      { x: 47, y: 50 },
      { x: 65, y: 65 },
      { x: 83, y: 48 },
    ],
    5: [
      { x: 30, y: 72 },
      { x: 44, y: 51 },
      { x: 58, y: 69 },
      { x: 72, y: 48 },
      { x: 86, y: 62 },
    ],
    6: [
      { x: 28, y: 73 },
      { x: 41, y: 49 },
      { x: 53, y: 71 },
      { x: 65, y: 47 },
      { x: 77, y: 68 },
      { x: 88, y: 48 },
    ],
  };
  if (presets[count]) return presets[count]!;
  return Array.from({ length: count }, (_, i) => ({
    x: 28 + (i / Math.max(1, count - 1)) * 60,
    y: i % 2 === 0 ? 70 : 50,
  }));
}

/** ステージ id から 所属エリアを 引く。 */
const AREA_BY_STAGE: Record<StageTab, AreaTheme> = {
  1: "onboarding",
  life: "onboarding",
  nomikai: "onboarding",
  kaerimichi: "onboarding",
  2: "work",
  nippo: "work",
  review: "work",
  shitsumon: "work",
  denwa: "work",
  mail: "work",
  ame: "team",
  3: "team",
  shogai: "team",
  life2: "life",
  konbini: "life",
  supermarket: "life",
  kusuri: "life",
  byoin: "life",
  yakusho: "kurashi",
  ginko: "kurashi",
  gomi: "kurashi",
  bosai: "kurashi",
  yubin: "kurashi",
  skillsheet: "ses",
};

const VALID_AREAS: readonly AreaTheme[] = ["onboarding", "work", "team", "life", "kurashi", "ses"];

/**
 * エリア選択（ぐるぐる回せる 3D「バーチャル空間 Osaka」球体マップ）→
 * ステージ選択（nanobanana イラスト背景 ＋ 3D アバター ＋ ステージ道 ＋ 右の詳細カード）。
 */
export function StageSelect() {
  const [, navigate] = useLocation();
  const progress = useGame((s) => s.stages.stage1);
  const avatar = useGame((s) => s.avatar);
  const profile = useGame((s) => s.profile);
  const resetStage = useGame((s) => s.resetStage);
  const [chapters, setChapters] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState<QuizMode | null>(null);
  const [certsOpen, setCertsOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const whysFound = useGame((s) => s.whys.length);
  const daily = useGame((s) => s.daily);
  const wordCount = useGame((s) => Object.keys(s.words).length);
  const dailyReady = wordCount >= QUIZ_MIN;
  const today = dateKey();
  const dailyDone = daily?.last === today;
  // 大きい テスト（D4）: 前から 7日 たつと 出る。まちがえた ことばは 次の 日の 5問に 先に 入る
  const weekly = useGame((s) => s.weekly);
  const weeklyShow = weeklyDue(weekly, today, wordCount);
  const [reactionIdx, setReactionIdx] = useState(0);
  const [motion, setMotion] = useState<ChibiMotion>("wave");
  const [hoverStart, setHoverStart] = useState(false);
  const cleared = Boolean(progress?.cleared);
  const resume = progress?.section;
  const search = useSearch();
  // 管理者（DB の profiles.is_admin）は、全部の ステージを はじめから 開ける（tomy さん 2026-12-09）
  const isAdmin = useAuth((s) => s.isAdmin);
  const unlockParam = isAdmin || (isDevTools && new URLSearchParams(search).get("unlock") === "1");
  const progress2 = useGame((s) => s.stages.stage2);
  const progress3 = useGame((s) => s.stages.stage3);
  const stage2Open = cleared || unlockParam || Boolean(progress2?.cleared || progress2?.section);
  const stage2New = stage2Open && !progress2;
  const stage3Open =
    Boolean(progress2?.cleared) || unlockParam || Boolean(progress3?.cleared || progress3?.section);
  const stage3New = stage3Open && !progress3;
  // 本番で エラー（障害対応）。ステージ3を クリアすると 開く
  const progressShogai = useGame((s) => s.stages.shogai);
  const shogaiOpen =
    Boolean(progress3?.cleared) ||
    unlockParam ||
    Boolean(progressShogai?.cleared || progressShogai?.section);
  const shogaiNew = shogaiOpen && !progressShogai;
  // 夕方の 日報（お先に 失礼します）。ステージ2を クリアすると 開く
  const progressNippo = useGame((s) => s.stages.nippo);
  const nippoOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressNippo?.cleared || progressNippo?.section);
  const nippoNew = nippoOpen && !progressNippo;
  // レビューの コメント（自分の プルリクエスト）。ステージ2を クリアすると 開く
  const progressReview = useGame((s) => s.stages.review);
  const reviewOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressReview?.cleared || progressReview?.section);
  const reviewNew = reviewOpen && !progressReview;
  // 会社の 電話（伝言メモ）。ステージ2を クリアすると 開く
  const progressDenwa = useGame((s) => s.stages.denwa);
  const denwaOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressDenwa?.cleared || progressDenwa?.section);
  const denwaNew = denwaOpen && !progressDenwa;
  // チャットで 質問（開発の 環境の エラー）。ステージ2を クリアすると 開く
  const progressShitsumon = useGame((s) => s.stages.shitsumon);
  const shitsumonOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressShitsumon?.cleared || progressShitsumon?.section);
  const shitsumonNew = shitsumonOpen && !progressShitsumon;
  // 日程の メール（会議の 日を 決める）。ステージ2を クリアすると 開く
  const progressMail = useGame((s) => s.stages.mail);
  const mailOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressMail?.cleared || progressMail?.section);
  const mailNew = mailOpen && !progressMail;
  // 日本の 生活（先輩と ランチ）。入社式の あとの 話なので、ステージ1を クリアすると 開く
  const progressLunch = useGame((s) => s.stages.lunch);
  const lunchOpen =
    cleared || unlockParam || Boolean(progressLunch?.cleared || progressLunch?.section);
  const lunchNew = lunchOpen && !progressLunch;
  const advCleared = useGame((s) => Boolean(s.stages["lunch-adv"]?.cleared));
  const nomikaiAdvCleared = useGame((s) => Boolean(s.stages["nomikai-adv"]?.cleared));
  // 仕事の 上級（電話・質問。docs/design/09_チケットと朝礼.md §11-7・§12-8）
  const denwaAdvCleared = useGame((s) => Boolean(s.stages["denwa-adv"]?.cleared));
  const shitsumonAdvCleared = useGame((s) => Boolean(s.stages["shitsumon-adv"]?.cleared));
  const stage3AdvCleared = useGame((s) => Boolean(s.stages["stage3-adv"]?.cleared));
  // 食品サンプルの 店（2日目の 昼）。ステージ2を クリアすると 開く
  const progressLunch2 = useGame((s) => s.stages.lunch2);
  const lunch2Open =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressLunch2?.cleared || progressLunch2?.section);
  const lunch2New = lunch2Open && !progressLunch2;
  // はじめての 飲み会（入社の 日の 夜）。ステージ1を クリアすると 開く
  const progressNomikai = useGame((s) => s.stages.nomikai);
  const nomikaiOpen =
    cleared || unlockParam || Boolean(progressNomikai?.cleared || progressNomikai?.section);
  const nomikaiNew = nomikaiOpen && !progressNomikai;
  // コンビニで 昼ご飯（忙しい 日）。ステージ2を クリアすると 開く
  const progressKonbini = useGame((s) => s.stages.konbini);
  const konbiniOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressKonbini?.cleared || progressKonbini?.section);
  const konbiniNew = konbiniOpen && !progressKonbini;
  // 日曜日の スーパー（休みの 日）。ステージ2を クリアすると 開く
  const progressSuper = useGame((s) => s.stages.supermarket);
  const superOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressSuper?.cleared || progressSuper?.section);
  const superNew = superOpen && !progressSuper;
  // 風邪を ひいた 朝（薬局）。ステージ2を クリアすると 開く
  const progressKusuri = useGame((s) => s.stages.kusuri);
  const kusuriOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressKusuri?.cleared || progressKusuri?.section);
  const kusuriNew = kusuriOpen && !progressKusuri;
  // 病院（クリニックの 受付と 診察）。薬局を クリアすると 開く
  const progressByoin = useGame((s) => s.stages.byoin);
  const byoinOpen =
    Boolean(progressKusuri?.cleared) ||
    unlockParam ||
    Boolean(progressByoin?.cleared || progressByoin?.section);
  const byoinNew = byoinOpen && !progressByoin;
  // 区役所（住所の 届け出）。ステージ2を クリアすると 開く
  const progressYakusho = useGame((s) => s.stages.yakusho);
  const yakushoOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressYakusho?.cleared || progressYakusho?.section);
  const yakushoNew = yakushoOpen && !progressYakusho;
  // 銀行（口座を 作る）。区役所を クリアすると 開く
  const progressGinko = useGame((s) => s.stages.ginko);
  const ginkoOpen =
    Boolean(progressYakusho?.cleared) ||
    unlockParam ||
    Boolean(progressGinko?.cleared || progressGinko?.section);
  const ginkoNew = ginkoOpen && !progressGinko;
  // ごみの 日と 分別（マンションの ごみ置き場）。銀行を クリアすると 開く
  const progressGomi = useGame((s) => s.stages.gomi);
  const gomiOpen =
    Boolean(progressGinko?.cleared) ||
    unlockParam ||
    Boolean(progressGomi?.cleared || progressGomi?.section);
  const gomiNew = gomiOpen && !progressGomi;
  // 地震と 台風の そなえ（会社で ゆれる → 公園に 避難）。ごみ出しを クリアすると 開く
  const progressBosai = useGame((s) => s.stages.bosai);
  const bosaiOpen =
    Boolean(progressGomi?.cleared) ||
    unlockParam ||
    Boolean(progressBosai?.cleared || progressBosai?.section);
  const bosaiNew = bosaiOpen && !progressBosai;
  // 不在票と 再配達（マンションの 郵便受け）。ごみ出しを クリアすると 開く
  const progressYubin = useGame((s) => s.stages.yubin);
  const yubinOpen =
    Boolean(progressGomi?.cleared) ||
    unlockParam ||
    Boolean(progressYubin?.cleared || progressYubin?.section);
  const yubinNew = yubinOpen && !progressYubin;
  // 雨の 朝（電車が おくれる）。ステージ1を クリアすると 開く
  const progressAme = useGame((s) => s.stages.ame);
  const ameOpen = cleared || unlockParam || Boolean(progressAme?.cleared || progressAme?.section);
  const ameNew = ameOpen && !progressAme;
  // 帰りの 電車（飲み会の あと）。飲み会を クリアすると 開く
  const progressHome = useGame((s) => s.stages.kaerimichi);
  const homeOpen =
    Boolean(progressNomikai?.cleared) ||
    unlockParam ||
    Boolean(progressHome?.cleared || progressHome?.section);
  const homeNew = homeOpen && !progressHome;
  // SES: スキルシートと 面接（エリア6 の 1つ目）。銀行を クリアすると 開く
  const progressSkill = useGame((s) => s.stages.skillsheet);
  const skillOpen =
    Boolean(progressGinko?.cleared) ||
    unlockParam ||
    Boolean(progressSkill?.cleared || progressSkill?.section);
  const skillNew = skillOpen && !progressSkill;

  // 始めて いる ステージの タブと エリアを 開く（3 → 2 → 1）
  const initialTab: StageTab = progress3 ? 3 : progress2 ? 2 : 1;
  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const areaQuery = searchParams.get("area") as AreaTheme | null;
  const startInArea =
    Boolean(areaQuery && VALID_AREAS.includes(areaQuery)) || searchParams.get("view") === "area";
  const [view, setView] = useState<"planet" | "area">(() => (startInArea ? "area" : "planet"));
  const [tab, setTab] = useState<StageTab>(initialTab);
  const [activeArea, setActiveArea] = useState<AreaTheme>(() =>
    areaQuery && VALID_AREAS.includes(areaQuery) ? areaQuery : AREA_BY_STAGE[initialTab],
  );
  const [hoveredArea, setHoveredArea] = useState<AreaTheme | null>(null);
  const [focusedArea, setFocusedArea] = useState<AreaTheme | null>(null);
  const [enteringArea, setEnteringArea] = useState<AreaTheme | null>(null);
  const pinElsRef = useRef<Partial<Record<AreaTheme, HTMLButtonElement | null>>>({});
  const zoomTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (zoomTimerRef.current !== null) window.clearTimeout(zoomTimerRef.current);
    };
  }, []);

  // 広場に着いた直後は手をふり、少ししたら自然な立ちポーズへ
  useEffect(() => {
    const id = window.setTimeout(() => setMotion("idle"), 2600);
    return () => window.clearTimeout(id);
  }, []);

  const triggerReaction = () => {
    playSfx("ok");
    const next = REACTIONS[reactionIdx % REACTIONS.length]!;
    setReactionIdx((n) => n + 1);
    setMotion(next);
  };

  const activeMotion: ChibiMotion = hoverStart ? "cheer" : motion;
  const activeExpr: Expression = hoverStart || motion !== "idle" ? "happy" : "normal";

  // ことばノート（店ごとの 見つけた 数。07 の D5）
  const notes = useGame((s) => s.words);
  const shopWords = (stageId: string) => {
    const c = shopWordCount(stageId, notes, (id) => Boolean(wordById(id)));
    return c.total > 0 ? c : undefined;
  };

  // 複数エリアの 定義（3〜6 ステージずつ。今後 エリア5・6 を そのまま 足せる）
  const townAreas: TownArea<StageTab>[] = [
    {
      id: "onboarding",
      badgeKey: "select.area1",
      subKey: "select.area1Sub",
      iconImg: "img/ui/area-onboarding.webp",
      tint: "bg-[#fff1f6]/92 border-[#f4bfd4]",
      accent: "#e25884",
      spots: [
        {
          id: 1,
          order: 1,
          kind: "flat",
          label: t("select.tabStage1"),
          icon: "🚉",
          roof: "#e0745f",
          wall: "#fff4df",
          cleared,
          locked: false,
          isNew: false,
        },
        {
          id: "life",
          order: 2,
          words: shopWords("lunch"),
          kind: "shop",
          label: t("select.tabLunch"),
          icon: "🍱",
          roof: "#d15a42",
          wall: "#fdecd4",
          cleared: Boolean(progressLunch?.cleared),
          locked: !lunchOpen,
          isNew: lunchNew,
          adv: { cleared: advCleared },
        },
        {
          id: "nomikai",
          order: 3,
          lanterns: true,
          words: shopWords("nomikai"),
          kind: "shop",
          label: t("select.tabNomikai"),
          icon: "🏮",
          roof: "#593b2e",
          wall: "#f5dec0",
          cleared: Boolean(progressNomikai?.cleared),
          locked: !nomikaiOpen,
          isNew: nomikaiNew,
          adv: { cleared: nomikaiAdvCleared },
        },
        {
          id: "kaerimichi",
          order: 4,
          kind: "flat",
          label: t("select.tabKaerimichi"),
          icon: "🌙",
          roof: "#3a4d82",
          wall: "#e8eefc",
          cleared: Boolean(progressHome?.cleared),
          locked: !homeOpen,
          isNew: homeNew,
        },
      ],
    },
    {
      id: "work",
      badgeKey: "select.area2",
      subKey: "select.area2Sub",
      iconImg: "img/ui/area-work.webp",
      tint: "bg-[#eef7ff]/92 border-[#b8dcfa]",
      accent: "#2d87d0",
      spots: [
        {
          id: 2,
          order: 5,
          kind: "tall",
          label: t("select.tabStage2"),
          icon: "🏢",
          roof: "#4e8bc9",
          wall: "#e8f3fd",
          cleared: Boolean(progress2?.cleared),
          locked: !stage2Open,
          isNew: stage2New,
        },
        {
          id: "nippo",
          order: 6,
          kind: "flat",
          label: t("select.tabNippo"),
          icon: "📝",
          roof: "#e08a3c",
          wall: "#fff4e6",
          cleared: Boolean(progressNippo?.cleared),
          locked: !nippoOpen,
          isNew: nippoNew,
        },
        {
          id: "review",
          order: 7,
          kind: "flat",
          label: t("select.tabReview"),
          icon: "🔍",
          roof: "#725ec0",
          wall: "#f1ecfc",
          cleared: Boolean(progressReview?.cleared),
          locked: !reviewOpen,
          isNew: reviewNew,
        },
        {
          id: "shitsumon",
          order: 8,
          kind: "flat",
          label: t("select.tabShitsumon"),
          icon: "💬",
          roof: "#3f82c4",
          wall: "#eaf2fc",
          cleared: Boolean(progressShitsumon?.cleared),
          locked: !shitsumonOpen,
          isNew: shitsumonNew,
          adv: { cleared: shitsumonAdvCleared },
        },
        {
          id: "denwa",
          order: 9,
          kind: "flat",
          label: t("select.tabDenwa"),
          icon: "☎️",
          roof: "#3394a3",
          wall: "#e6f6f8",
          cleared: Boolean(progressDenwa?.cleared),
          locked: !denwaOpen,
          isNew: denwaNew,
          adv: { cleared: denwaAdvCleared },
        },
        {
          id: "mail",
          order: 10,
          kind: "flat",
          label: t("select.tabMail"),
          icon: "✉️",
          roof: "#c2577a",
          wall: "#fdeef3",
          cleared: Boolean(progressMail?.cleared),
          locked: !mailOpen,
          isNew: mailNew,
        },
      ],
    },
    {
      id: "team",
      badgeKey: "select.area3",
      subKey: "select.area3Sub",
      iconImg: "img/ui/area-team.webp",
      tint: "bg-[#eefbf3]/92 border-[#b5e6c8]",
      accent: "#219c6a",
      spots: [
        {
          id: "ame",
          order: 11,
          kind: "flat",
          label: t("select.tabAme"),
          icon: "☔",
          roof: "#4c84b8",
          wall: "#eef5fc",
          cleared: Boolean(progressAme?.cleared),
          locked: !ameOpen,
          isNew: ameNew,
        },
        {
          id: 3,
          order: 12,
          kind: "shop",
          label: t("select.tabStage3"),
          icon: "🍵",
          roof: "#479e6c",
          wall: "#eaf8e5",
          cleared: Boolean(progress3?.cleared),
          locked: !stage3Open,
          isNew: stage3New,
        },
        {
          id: "shogai",
          order: 13,
          kind: "tall",
          label: t("select.tabShogai"),
          icon: "🚨",
          roof: "#c74336",
          wall: "#fdedec",
          cleared: Boolean(progressShogai?.cleared),
          locked: !shogaiOpen,
          isNew: shogaiNew,
        },
      ],
    },
    {
      id: "life",
      badgeKey: "select.area4",
      subKey: "select.area4Sub",
      iconImg: "img/ui/area-life.webp",
      tint: "bg-[#fff8ec]/92 border-[#f0d3a5]",
      accent: "#d97a26",
      spots: [
        {
          id: "life2",
          order: 14,
          words: shopWords("lunch2"),
          kind: "shop",
          label: t("select.tabSample"),
          icon: "🍝",
          roof: "#e8a13a",
          wall: "#fff7dc",
          cleared: Boolean(progressLunch2?.cleared),
          locked: !lunch2Open,
          isNew: lunch2New,
        },
        {
          id: "konbini",
          order: 15,
          words: shopWords("konbini"),
          kind: "flat",
          label: t("select.tabKonbini"),
          icon: "🏪",
          roof: "#1fa39a",
          wall: "#f2fbfb",
          cleared: Boolean(progressKonbini?.cleared),
          locked: !konbiniOpen,
          isNew: konbiniNew,
        },
        {
          id: "supermarket",
          order: 16,
          words: shopWords("supermarket"),
          kind: "flat",
          label: t("select.tabSuper"),
          icon: "🛒",
          roof: "#de5a54",
          wall: "#fff4ed",
          cleared: Boolean(progressSuper?.cleared),
          locked: !superOpen,
          isNew: superNew,
        },
        {
          id: "kusuri",
          order: 17,
          words: shopWords("kusuri"),
          kind: "shop",
          label: t("select.tabKusuri"),
          icon: "💊",
          roof: "#3aa0d8",
          wall: "#f0fbff",
          cleared: Boolean(progressKusuri?.cleared),
          locked: !kusuriOpen,
          isNew: kusuriNew,
        },
        {
          id: "byoin",
          order: 18,
          words: shopWords("byoin"),
          kind: "shop",
          label: t("select.tabByoin"),
          icon: "🏥",
          roof: "#5bb8b0",
          wall: "#f3fbfa",
          cleared: Boolean(progressByoin?.cleared),
          locked: !byoinOpen,
          isNew: byoinNew,
        },
      ],
    },
    {
      id: "kurashi",
      badgeKey: "select.area5",
      subKey: "select.area5Sub",
      iconImg: "img/ui/area-kurashi.webp",
      tint: "bg-[#f3f0ff]/92 border-[#cfc5f2]",
      accent: "#7a5bd0",
      spots: [
        {
          id: "yakusho",
          order: 19,
          words: shopWords("yakusho"),
          kind: "tall",
          label: t("select.tabYakusho"),
          icon: "🏛️",
          roof: "#376796",
          wall: "#f5f2e9",
          cleared: Boolean(progressYakusho?.cleared),
          locked: !yakushoOpen,
          isNew: yakushoNew,
        },
        {
          id: "ginko",
          order: 20,
          words: shopWords("ginko"),
          kind: "tall",
          label: t("select.tabGinko"),
          icon: "🏦",
          roof: "#2f8560",
          wall: "#f4f2ea",
          cleared: Boolean(progressGinko?.cleared),
          locked: !ginkoOpen,
          isNew: ginkoNew,
        },
        {
          id: "gomi",
          order: 21,
          words: shopWords("gomi"),
          kind: "flat",
          label: t("select.tabGomi"),
          icon: "♻️",
          roof: "#4f9a6a",
          wall: "#fbf6e6",
          cleared: Boolean(progressGomi?.cleared),
          locked: !gomiOpen,
          isNew: gomiNew,
        },
        {
          id: "yubin",
          order: 22,
          words: shopWords("yubin"),
          kind: "flat",
          label: t("select.tabYubin"),
          icon: "📮",
          roof: "#3f6fa3",
          wall: "#f4f6fa",
          cleared: Boolean(progressYubin?.cleared),
          locked: !yubinOpen,
          isNew: yubinNew,
        },
        {
          id: "bosai",
          order: 23,
          words: shopWords("bosai"),
          kind: "flat",
          label: t("select.tabBosai"),
          icon: "⛑️",
          roof: "#e0803a",
          wall: "#fbf6ea",
          cleared: Boolean(progressBosai?.cleared),
          locked: !bosaiOpen,
          isNew: bosaiNew,
        },
      ],
    },
    {
      // エリア6: お客さまの 会社で 働く（docs/design/11_三つの働き方.md。アイコンは エリア2 の 絵を 使う）
      id: "ses",
      badgeKey: "select.area6",
      subKey: "select.area6Sub",
      iconImg: "img/ui/area-work.webp",
      tint: "bg-[#eef3fb]/92 border-[#bccbe6]",
      accent: "#3d5a8a",
      spots: [
        {
          id: "skillsheet",
          order: 24,
          words: shopWords("skillsheet"),
          kind: "tall",
          label: t("select.tabSkillsheet"),
          icon: "📄",
          roof: "#3d5a8a",
          wall: "#f1f4fa",
          cleared: Boolean(progressSkill?.cleared),
          locked: !skillOpen,
          isNew: skillNew,
        },
      ],
    },
  ];

  const allSpots = townAreas.flatMap((a) => a.spots);
  const totalCleared = allSpots.filter((s) => s.cleared).length;
  const totalStages = allSpots.length;

  const selectStage = (id: StageTab) => {
    playSfx("click");
    setTab(id);
    setActiveArea(AREA_BY_STAGE[id]);
    setView("area");
  };

  const applyAreaSelection = (areaId: AreaTheme) => {
    setActiveArea(areaId);
    const area = townAreas.find((a) => a.id === areaId);
    if (!area) return;
    if (!area.spots.some((s) => s.id === tab)) {
      const nextSpot = area.spots.find((s) => !s.cleared && !s.locked) ?? area.spots[0];
      if (nextSpot) setTab(nextSpot.id);
    }
  };

  const selectArea = (areaId: AreaTheme) => {
    playSfx("click");
    applyAreaSelection(areaId);
  };

  /** 惑星マップからエリアを選んだときのズームイン遷移。 */
  const enterAreaFromPlanet = (areaId: AreaTheme) => {
    if (enteringArea) return;
    playSfx("ok");
    applyAreaSelection(areaId);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setView("area");
      return;
    }
    setEnteringArea(areaId);
    zoomTimerRef.current = window.setTimeout(() => {
      setEnteringArea(null);
      setView("area");
    }, 380);
  };

  const season = currentSeason();
  const night = isAreasNight(townAreas);
  const currentAreaObj = townAreas.find((a) => a.id === activeArea) ?? townAreas[0]!;
  const currentAreaProg = areaProgress(currentAreaObj);
  const pathPoints = stagePathCoords(currentAreaObj.spots.length);

  // テスト用ハンドル（全 23 ステージ・表示中エリアの 状態を確認）
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__town = {
      view: () => view,
      activeArea: () => activeArea,
      allSpots: () =>
        townAreas.flatMap((a) =>
          a.spots.map((s) => ({
            id: String(s.id),
            areaId: a.id,
            cleared: s.cleared,
            locked: s.locked,
            words: s.words ?? null,
          })),
        ),
    };
    return () => {
      delete w.__town;
    };
  });

  const go = (section?: string) =>
    navigate(section ? `/stage/stage1?from=${section}` : "/stage/stage1");

  /** 右上共通のトップメニュー（ライブラリ・修了証のたな・アバターづくり・タイトルへ） */
  const topMenuButtons = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-sky px-3.5 pt-2 pb-1.5 text-sm"
        onClick={() => {
          playSfx("click");
          navigate("/library?from=/stages");
        }}
        data-testid="select-library"
      >
        <GameIcon name="library" className="h-5 w-5 translate-y-[1px]" />
        <RubyText text={t("library.entry")} />
      </button>
      <button
        type="button"
        className="btn btn-sub px-3.5 pt-2 pb-1.5 text-sm"
        onClick={() => {
          playSfx("click");
          setCertsOpen(true);
        }}
        data-testid="select-certs"
      >
        <GameIcon name="cert" className="h-5 w-5 translate-y-[1px]" />
        <RubyText text={t("certShelf.title")} />
      </button>
      <button
        type="button"
        className="btn btn-primary px-3.5 pt-2 pb-1.5 text-sm"
        onClick={() => setAvatarOpen(true)}
        data-testid="select-avatar"
      >
        <GameIcon name="avatar" className="h-5 w-5 translate-y-[1px]" />
        <RubyText text={t("select.avatar")} />
      </button>
      <button
        type="button"
        className="btn btn-sub px-3.5 pt-2 pb-1.5 text-sm"
        onClick={() => navigate("/")}
      >
        <GameIcon name="home" className="h-5 w-5 translate-y-[1px]" />
        <RubyText text={t("select.back")} />
      </button>
    </div>
  );

  return (
    <main
      className="bg-pastel-page relative h-full w-full overflow-hidden"
      data-testid={view === "planet" ? "osaka-planet-screen" : "stage-select-screen"}
      data-night={night}
      data-season={season}
    >
      {/* ═══ STEP 1: エリア選択（ぐるぐる回せる 3D「バーチャル空間 Osaka」球体マップ） ═══ */}
      {view === "planet" && (
        <>
          {/* 3D 球体背景（アバターづくり中は一時非表示） */}
          {!avatarOpen && (
            <div
              className={`absolute inset-0 transition-colors duration-700 ${
                night
                  ? "bg-[radial-gradient(circle_at_50%_40%,#2d3e7c_0%,#19234d_100%)]"
                  : "bg-[radial-gradient(circle_at_50%_38%,#b8ecff_0%,#7fd4ff_55%,#b8f2dc_100%)]"
              }`}
            >
              <OsakaPlanetScene
                areas={townAreas}
                hoveredArea={hoveredArea}
                focusedArea={focusedArea}
                enteringArea={enteringArea}
                night={night}
                season={season}
                onSelectArea={enterAreaFromPlanet}
                onHoverArea={setHoveredArea}
                pinElsRef={pinElsRef}
              />
            </div>
          )}

          {/* 3D 球体の表側のエリアに追従する クリック可能なピンカード */}
          {!avatarOpen && (
            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
              {townAreas.map((area) => {
                const prog = areaProgress(area);
                const isHover = hoveredArea === area.id;
                return (
                  <button
                    key={area.id}
                    ref={(el) => {
                      pinElsRef.current[area.id] = el;
                    }}
                    type="button"
                    onClick={() => enterAreaFromPlanet(area.id)}
                    onMouseEnter={() => setHoveredArea(area.id)}
                    onMouseLeave={() => setHoveredArea(null)}
                    data-testid={`planet-area-${area.id}`}
                    style={{ opacity: 0, pointerEvents: "none" }}
                    className={`glass-rainbow absolute top-0 left-0 flex items-center gap-2 rounded-[22px] px-3 py-1.5 text-left transition-[box-shadow,filter] duration-150 ${
                      isHover
                        ? "shadow-[0_0_0_3px_#ffe36e,0_12px_26px_rgba(74,52,38,0.28)] brightness-105"
                        : "hover:brightness-105"
                    }`}
                  >
                    <img
                      src={`${BASE}${area.iconImg}`}
                      alt=""
                      className="h-10 w-10 shrink-0 drop-shadow-[0_2px_4px_rgba(74,52,38,0.2)]"
                    />
                    <span className="flex flex-col leading-tight">
                      <span className="text-ink flex items-center gap-1.5 text-xs font-black">
                        <RubyText text={t(area.badgeKey)} />
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold text-white"
                          style={{ backgroundColor: area.accent }}
                        >
                          {prog.done}/{prog.total}
                        </span>
                      </span>
                      <span className="text-cocoa text-[11px] font-bold whitespace-nowrap">
                        <RubyText text={t(area.subKey)} />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* ズームイン時のやさしい光フラッシュ */}
          {enteringArea && (
            <div className="pointer-events-none absolute inset-0 z-20 animate-pulse bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.68)_0%,rgba(255,255,255,0)_72%)]" />
          )}

          {/* 惑星画面の 上下 HUD */}
          <div className="pointer-events-none relative z-20 flex h-full flex-col justify-between px-4 py-3.5 md:px-6">
            {/* 上部ヘッダー（1280px で 1 行にすっきり収まるレイアウト） */}
            <header className="pointer-events-auto mx-auto flex w-full max-w-[1260px] flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="glass flex items-center gap-1.5 rounded-full px-3 pt-2 pb-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#24b878]" />
                  <h1 className="text-ink text-sm font-black">
                    <RubyText text={t("select.osakaWorld")} />
                  </h1>
                </div>
                {profile.nickname && (
                  <span className="rounded-full border-2 border-[#fff8e6] bg-[#5c463a] px-2.5 pt-1.5 pb-1 text-xs font-extrabold text-white shadow">
                    <RubyText text={t("select.player", { name: profile.nickname })} />
                  </span>
                )}
                <div
                  className="glass flex items-center gap-1.5 rounded-full px-3 pt-2 pb-1.5"
                  data-testid="select-progress"
                >
                  <GameIcon name="flag" className="h-4 w-4 translate-y-[1px]" />
                  <span className="text-leaf text-xs font-black">
                    <RubyText
                      text={t("select.progressCount", { done: totalCleared, total: totalStages })}
                    />
                  </span>
                  <div
                    className="hidden h-2 w-12 overflow-hidden rounded-full border border-[#d8c3a0] bg-[#fffaf0] xl:block"
                    aria-hidden
                    data-testid="progress-bar"
                  >
                    <div
                      className="h-full rounded-full bg-[#22b073] transition-[width]"
                      style={{ width: `${totalStages ? (totalCleared / totalStages) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
              {topMenuButtons}
            </header>

            {/* ぐるぐる回せる案内ピル（画面上部中央・惑星のじゃまにならない位置） */}
            <div className="mx-auto mt-1.5 flex items-center gap-2">
              <div className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-white/90 bg-[#235d6e]/90 px-4 pt-2 pb-1.5 text-xs font-extrabold text-white shadow-md">
                <span aria-hidden>🌏</span>
                <RubyText text={t("select.planetDrag")} />
              </div>
            </div>

            {/* 下部：5エリアのクイックドック ＋ 今日の5問・なぜ？ */}
            <div className="mx-auto mt-auto flex w-full max-w-[1260px] flex-col gap-2">
              <div className="flex flex-wrap items-end justify-between gap-2">
                {/* 左下：ネクマックスの案内 ＋ 今日の5問・なぜ？ */}
                <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                  <div className="glass-rainbow flex items-center gap-2 rounded-full px-3.5 py-1.5">
                    <img
                      src={`${BASE}img/nexmax/guide.webp`}
                      alt=""
                      className="h-9 w-9 shrink-0 drop-shadow"
                    />
                    <span className="text-ink text-xs font-extrabold sm:text-sm">
                      <RubyText text={t("select.planetSub")} />
                    </span>
                    <SpeakButton
                      text={t("select.planetSub")}
                      who="nexmax"
                      variant="icon"
                      testid="select-welcome-speak"
                    />
                  </div>
                  <button
                    type="button"
                    className="glass flex items-center gap-2 rounded-full px-3.5 pt-2 pb-1.5 text-left transition hover:-translate-y-0.5 disabled:opacity-75"
                    disabled={!dailyReady}
                    onClick={() => {
                      playSfx("click");
                      setQuizOpen("daily");
                    }}
                    data-testid="daily-quiz-open"
                    data-done={dailyDone ? "1" : "0"}
                  >
                    <GameIcon name="quiz" className="h-5 w-5 translate-y-[1px]" />
                    <span className="text-ink text-xs font-extrabold sm:text-sm">
                      <RubyText text={t("daily.title")} />
                    </span>
                    {dailyDone && <GameIcon name="check" className="h-4 w-4" />}
                  </button>
                  {weeklyShow && (
                    <button
                      type="button"
                      className="btn btn-gold px-3.5 pt-2 pb-1.5 text-xs sm:text-sm"
                      onClick={() => {
                        playSfx("click");
                        setQuizOpen("weekly");
                      }}
                      data-testid="weekly-quiz-open"
                    >
                      <GameIcon name="trophy" className="h-4 w-4 translate-y-[1px]" />
                      <RubyText text={t("weekly.title")} />
                    </button>
                  )}
                  <div
                    className="flex items-center gap-2 rounded-full border-2 border-[#d9c3f0] bg-[#f8f1ff]/95 px-3.5 pt-2 pb-1.5 shadow"
                    data-testid="select-whys"
                    data-found={whysFound}
                  >
                    <GameIcon name="why" className="h-4 w-4 translate-y-[1px]" />
                    <span className="text-ink text-xs font-extrabold">
                      <RubyText text={t("why.label")} />
                    </span>
                    <span className="text-xs font-black text-[#6b3fa0]">
                      {whysFound === 0 ? (
                        <RubyText text={t("select.whyNone")} />
                      ) : (
                        `${whysFound} / ${WHYS.length}`
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* 5エリアのクイック選択バー（ホバーで地球が回転・クリックでズームイン） */}
              <nav
                aria-label={t("select.areaNav")}
                className="pointer-events-auto grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
              >
                {townAreas.map((area) => {
                  const prog = areaProgress(area);
                  const active = hoveredArea === area.id || focusedArea === area.id;
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => enterAreaFromPlanet(area.id)}
                      onMouseEnter={() => {
                        setHoveredArea(area.id);
                        setFocusedArea(area.id);
                      }}
                      onMouseLeave={() => setHoveredArea(null)}
                      data-testid={`area-tab-${area.id}`}
                      className={`flex items-center gap-2.5 rounded-[22px] border-2 px-3 py-2 text-left transition ${
                        active
                          ? "-translate-y-0.5 border-[#ffe36e] bg-[linear-gradient(180deg,#2ec486,#1a9160)] text-white shadow-[0_4px_0_#126643,0_10px_20px_rgba(26,145,96,0.34)]"
                          : `${area.tint} text-ink shadow-md hover:-translate-y-0.5`
                      }`}
                    >
                      <img
                        src={`${BASE}${area.iconImg}`}
                        alt=""
                        className="h-11 w-11 shrink-0 drop-shadow-[0_2px_4px_rgba(74,52,38,0.18)]"
                      />
                      <span className="flex min-w-0 flex-1 flex-col leading-tight">
                        <span className="flex items-center gap-1.5 text-xs font-black">
                          <RubyText text={t(area.badgeKey)} />
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold ${
                              active ? "bg-white/25 text-white" : "bg-[#5c463a] text-white"
                            }`}
                          >
                            {prog.done}/{prog.total}
                          </span>
                        </span>
                        <span
                          className={`truncate text-[11px] font-bold ${
                            active ? "text-white/95" : "text-cocoa"
                          }`}
                        >
                          <RubyText text={t(area.subKey)} />
                        </span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </>
      )}

      {/* ═══ STEP 2: ステージ選択画面（nanobanana 背景画像 ＋ 3D アバター ＋ ステージ道 ＋ 右の詳細カード） ═══ */}
      {view === "area" && (
        <>
          {/* nanobanana 生成の エリア別イラスト背景（今後の構成変更時も差し替え可能） */}
          <div className="absolute inset-0">
            <img
              src={`${BASE}${AREA_BG_IMG[activeArea]}`}
              alt=""
              className={`h-full w-full object-cover transition-all duration-500 ${
                night ? "brightness-60 saturate-85" : ""
              }`}
              data-testid="area-bg-image"
            />
            {night && (
              <div
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_15%,rgba(255,243,184,0.18)_0%,rgba(24,35,82,0.52)_60%,rgba(16,22,56,0.72)_100%)]"
                data-testid="town-night"
              />
            )}
          </div>

          {/* 画面の上のナビゲーション・ステージ道・右の詳細カード */}
          <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between overflow-y-auto px-3 py-3 md:px-5 md:py-3.5">
            {/* 上部バー（エリア選択にもどる・現在のエリア帯・クイック切り替え・トップメニュー） */}
            <div className="mx-auto flex w-full max-w-[1260px] flex-col gap-2">
              <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sub px-3.5 pt-2 pb-1.5 text-sm"
                    onClick={() => {
                      playSfx("click");
                      setListOpen(false);
                      setView("planet");
                    }}
                    data-testid="back-to-areas"
                  >
                    <span aria-hidden>←</span>
                    <RubyText text={t("select.backToAreas")} />
                  </button>

                  {/* 現在のエリアバナー（参考画像どおりの丸みのある鮮やかなエリア札） */}
                  <div
                    className="flex items-center gap-2 rounded-full border-2 border-white px-3.5 py-1 text-white shadow-[0_3px_0_rgba(18,74,52,0.45),0_6px_14px_rgba(32,56,48,0.22)]"
                    style={{
                      background: `linear-gradient(180deg, ${currentAreaObj.accent} 0%, #1c6b52 100%)`,
                    }}
                    data-testid="current-area-banner"
                  >
                    <img
                      src={`${BASE}${currentAreaObj.iconImg}`}
                      alt=""
                      className="h-8 w-8 shrink-0 drop-shadow"
                    />
                    <span className="flex items-center gap-1.5 text-xs font-black sm:text-sm">
                      <RubyText text={t(currentAreaObj.badgeKey)} />
                      <span className="opacity-95">
                        <RubyText text={t(currentAreaObj.subKey)} />
                      </span>
                    </span>
                  </div>

                  {/* 全 23 ステージ一覧ドロワー開閉 */}
                  <button
                    type="button"
                    className="btn btn-sub px-3 pt-2 pb-1.5 text-xs sm:text-sm"
                    onClick={() => {
                      playSfx("click");
                      setListOpen((v) => !v);
                    }}
                    data-testid="toggle-all-list"
                  >
                    <GameIcon name="flag" className="h-4 w-4 translate-y-[1px]" />
                    <RubyText text={t(listOpen ? "select.closeAllList" : "select.openAllList")} />
                  </button>
                </div>

                {topMenuButtons}
              </header>

              {/* コンパクトなエリア切り替えタブ（別エリアへ 1 クリック移動も可能） */}
              <div className="pointer-events-auto flex items-center gap-2">
                <div
                  className="glass flex shrink-0 items-center gap-2 rounded-full px-3 pt-1.5 pb-1"
                  data-testid="select-progress"
                >
                  <GameIcon name="flag" className="h-4 w-4 translate-y-[1px]" />
                  <span className="text-leaf text-xs font-black">
                    <RubyText
                      text={t("select.progressCount", { done: totalCleared, total: totalStages })}
                    />
                  </span>
                </div>
                <nav
                  aria-label={t("select.areaNav")}
                  className="pretty-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
                >
                  {townAreas.map((area) => {
                    const on = area.id === activeArea;
                    const prog = areaProgress(area);
                    return (
                      <button
                        key={area.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => selectArea(area.id)}
                        data-testid={`area-tab-${area.id}`}
                        className={`flex shrink-0 items-center gap-1.5 rounded-full border-2 px-2.5 pt-1.5 pb-1 text-left text-xs font-extrabold transition ${
                          on
                            ? "border-white bg-[linear-gradient(180deg,#2ec286,#1a9160)] text-white shadow"
                            : `${area.tint} text-ink hover:-translate-y-0.5`
                        }`}
                      >
                        <img src={`${BASE}${area.iconImg}`} alt="" className="h-6 w-6 shrink-0" />
                        <RubyText text={t(area.badgeKey)} />
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-black ${
                            on ? "bg-white/25 text-white" : "bg-[#5c463a] text-white"
                          }`}
                        >
                          {prog.done}/{prog.total}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            {/* メイン：左〜中央「ステージ道マップ＋3D アバター」、右「ステージ詳細カード（＋一覧）」 */}
            <div className="mx-auto grid w-full max-w-[1260px] flex-1 items-end gap-3 pt-1 lg:grid-cols-[1fr_minmax(380px,430px)]">
              {/* 左〜中央：イラスト背景上の ステージ道 ＋ 3D アバター ＋ 下部進み具合 */}
              <div className="relative flex h-full min-h-[430px] flex-col justify-end">
                {/* 曲がり道 SVG（点線パス）＋ ステージノード */}
                <div
                  className="pointer-events-none absolute inset-0 bottom-16"
                  role="tablist"
                  aria-label={t("select.townMap")}
                  data-testid="stage-path-map"
                >
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="h-full w-full"
                    aria-hidden
                  >
                    {pathPoints.length > 1 && (
                      <>
                        <polyline
                          points={pathPoints.map((p) => `${p.x},${p.y}`).join(" ")}
                          fill="none"
                          stroke="rgba(92,70,58,0.28)"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray="1.6 2.8"
                        />
                        <polyline
                          points={pathPoints.map((p) => `${p.x},${p.y}`).join(" ")}
                          fill="none"
                          stroke="#fffdf5"
                          strokeWidth="1.35"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray="1.6 2.8"
                        />
                      </>
                    )}
                  </svg>

                  {/* エリア内の各ステージノード */}
                  {currentAreaObj.spots.map((s, idx) => {
                    const pt = pathPoints[idx] ?? { x: 50, y: 55 };
                    const on = tab === s.id;
                    const flowImg = STAGE_NODE_IMG[s.id];
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        data-testid={`stage-tab-${s.id}`}
                        data-cleared={s.cleared}
                        onClick={() => selectStage(s.id)}
                        style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                        className={`group pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-transform duration-150 ${
                          on ? "z-20 scale-108" : "z-10 hover:scale-105"
                        }`}
                      >
                        {/* 選択中のステージの光の輪 */}
                        {on && (
                          <span
                            aria-hidden
                            className="pointer-events-none absolute -top-2 h-20 w-20 animate-pulse rounded-[26px] bg-[#ffe46b]/45 blur-[4px]"
                          />
                        )}

                        {/* 丸いステージアイコンバッジ */}
                        <span
                          className={`relative grid h-16 w-16 place-items-center rounded-[22px] border-[3px] shadow-lg transition ${
                            on
                              ? "border-[#ffe46b] bg-[linear-gradient(180deg,#ffffff,#fff6d6)] shadow-[0_0_0_4px_rgba(255,228,107,0.55),0_8px_18px_rgba(74,52,38,0.28)]"
                              : s.cleared
                                ? "border-[#54d69c] bg-[linear-gradient(180deg,#ffffff,#e8fbf1)]"
                                : s.locked
                                  ? "border-[#cfc4b6] bg-[#f4efe7]/95 opacity-90"
                                  : "border-white bg-[linear-gradient(180deg,#ffffff,#fff6e8)]"
                          }`}
                        >
                          <img
                            src={`${BASE}img/ui/flow/${flowImg}.webp`}
                            alt=""
                            className={`h-11 w-11 object-contain ${s.locked ? "opacity-55 grayscale-[35%]" : ""}`}
                          />
                          {/* 状態バッジ（クリア✓・ロック🔒・NEW★） */}
                          {s.cleared && (
                            <GameIcon
                              name="check"
                              className="pointer-events-none absolute -top-2.5 -right-2.5 h-7 w-7"
                            />
                          )}
                          {!s.cleared && s.locked && (
                            <GameIcon
                              name="lock"
                              className="pointer-events-none absolute -top-2.5 -right-2.5 h-6 w-6"
                            />
                          )}
                          {s.isNew && !s.cleared && (
                            <GameIcon
                              name="star"
                              className="pointer-events-none absolute -top-2.5 -right-2.5 h-7 w-7"
                            />
                          )}
                          {s.adv && (
                            <span
                              className={`pointer-events-none absolute -top-2 -left-2 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-black text-white shadow ${
                                s.adv.cleared ? "bg-[#1f9b6c]" : "bg-[#c2410c]"
                              }`}
                              data-testid={`town-adv-${s.id}`}
                              data-cleared={s.adv.cleared}
                            >
                              <GameIcon name="fire" className="h-3.5 w-3.5" />
                              {s.adv.cleared && "✓"}
                            </span>
                          )}
                        </span>

                        {/* ステージ名ピル（ふりがなつき） */}
                        <span
                          className={`relative mt-1 flex items-center gap-1 rounded-full border-2 px-2.5 pt-1.5 pb-0.5 text-xs leading-snug font-extrabold whitespace-nowrap shadow ${
                            on
                              ? "border-[#ffe36e] bg-[#235d6e] text-white"
                              : "text-ink border-[#e6d4b3] bg-[#fffdf7]/96"
                          }`}
                        >
                          <RubyText text={s.label} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 左下前景の 3D アバター ＋ ネクマックス（透過 3D キャンバス ＋ 金の台座） */}
                {!avatarOpen && (
                  <div className="pointer-events-none absolute bottom-16 left-1 z-20 flex flex-col items-center">
                    <div className="relative h-[205px] w-[196px]">
                      <img
                        src={`${BASE}img/ui/stage-pad.webp`}
                        alt=""
                        aria-hidden
                        className="pointer-events-none absolute bottom-1 left-1/2 w-[158px] -translate-x-1/2 drop-shadow-[0_6px_14px_rgba(74,52,38,0.28)]"
                      />
                      <div className="pointer-events-auto absolute inset-0">
                        <StageAvatarOverlay
                          avatar={avatar}
                          motion={activeMotion}
                          expression={activeExpr}
                          onAvatarClick={triggerReaction}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sub pointer-events-auto -mt-2 px-3 pt-1.5 pb-1 text-[11px]"
                      onClick={triggerReaction}
                      data-testid="select-avatar-action"
                    >
                      <RubyText text={t("select.tapAvatar")} />
                    </button>
                  </div>
                )}

                {/* 左下ボトムバー：エリアの進み具合（参考画像どおり）＋ 今日の5問・なぜ？ */}
                <div className="pointer-events-auto relative z-20 flex flex-wrap items-center gap-2 pt-2">
                  <div
                    className="glass flex items-center gap-2.5 rounded-full px-3.5 pt-2 pb-1.5"
                    data-testid="area-progress"
                  >
                    <span className="text-ink text-xs font-extrabold">
                      <RubyText
                        text={t("select.areaProgress", { area: t(currentAreaObj.badgeKey) })}
                      />
                    </span>
                    <div
                      className="h-3 w-20 overflow-hidden rounded-full border border-[#d4be96] bg-[#fffaf0]"
                      aria-hidden
                    >
                      <div
                        className="h-full rounded-full bg-[linear-gradient(90deg,#3cd48c,#20a66c)] transition-[width]"
                        style={{
                          width: `${currentAreaProg.total ? (currentAreaProg.done / currentAreaProg.total) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <span className="text-leaf text-xs font-black">
                      <RubyText
                        text={t("select.progressCount", {
                          done: currentAreaProg.done,
                          total: currentAreaProg.total,
                        })}
                      />
                    </span>
                  </div>

                  <button
                    type="button"
                    className="glass flex items-center gap-1.5 rounded-full px-3 pt-2 pb-1.5 text-left transition hover:-translate-y-0.5 disabled:opacity-75"
                    disabled={!dailyReady}
                    onClick={() => {
                      playSfx("click");
                      setQuizOpen("daily");
                    }}
                    data-testid="daily-quiz-open"
                    data-done={dailyDone ? "1" : "0"}
                  >
                    <GameIcon name="quiz" className="h-4 w-4 translate-y-[1px]" />
                    <span className="text-ink text-xs font-extrabold">
                      <RubyText text={t("daily.title")} />
                    </span>
                    {dailyDone && <GameIcon name="check" className="h-4 w-4" />}
                  </button>

                  {weeklyShow && (
                    <button
                      type="button"
                      className="btn btn-gold px-3 pt-2 pb-1.5 text-xs"
                      onClick={() => {
                        playSfx("click");
                        setQuizOpen("weekly");
                      }}
                      data-testid="weekly-quiz-open"
                    >
                      <GameIcon name="trophy" className="h-4 w-4 translate-y-[1px]" />
                      <RubyText text={t("weekly.title")} />
                    </button>
                  )}

                  <div
                    className="flex items-center gap-1.5 rounded-full border-2 border-[#d9c3f0] bg-[#f8f1ff]/95 px-3 pt-2 pb-1.5 shadow"
                    data-testid="select-whys"
                    data-found={whysFound}
                  >
                    <GameIcon name="why" className="h-4 w-4 translate-y-[1px]" />
                    <span className="text-ink text-xs font-extrabold">
                      <RubyText text={t("why.label")} />
                    </span>
                    <span className="text-xs font-black text-[#6b3fa0]">
                      {whysFound === 0 ? (
                        <RubyText text={t("select.whyNone")} />
                      ) : (
                        `${whysFound} / ${WHYS.length}`
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* 右側：ステージ詳細カード（＋ 必要時に開く 全ステージ一覧） */}
              <div className="pointer-events-auto relative z-20 flex flex-col items-stretch gap-2.5">
                {listOpen && (
                  <div className="absolute right-0 bottom-0 z-30 w-full max-w-[260px]">
                    <TownMap
                      areas={townAreas}
                      activeArea={activeArea}
                      selected={tab}
                      onSelect={(id) => {
                        selectStage(id);
                        setListOpen(false);
                      }}
                      onSelectArea={(a) => selectArea(a)}
                      night={night}
                      season={season}
                      onClose={() => setListOpen(false)}
                    />
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  {tab === 1 && (
                    <article
                      className="game-card pop flex flex-col overflow-hidden rounded-[28px]"
                      data-testid="stage-card-1"
                    >
                      {/* チケットヘッダー帯 */}
                      <div className="relative flex items-center justify-between overflow-hidden bg-[linear-gradient(135deg,#ffd9e9_0%,#d4f1ff_54%,#d6f5e3_100%)] px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#5c463a] px-3.5 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow">
                            <RubyText text={t("cert.stage")} />
                          </span>
                          {cleared && (
                            <span className="flex items-center gap-1 rounded-full bg-[#1f9b6c] px-3 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow">
                              <GameIcon name="check" className="h-4 w-4 translate-y-[1px]" />
                              <RubyText text={t("select.cleared")} />
                            </span>
                          )}
                        </div>
                        <img
                          src={`${import.meta.env.BASE_URL}img/nexmax/guide.webp`}
                          alt=""
                          className="h-14 w-14 shrink-0 drop-shadow-[0_4px_8px_rgba(74,52,38,0.18)]"
                        />
                      </div>

                      <div className="text-ink flex flex-1 flex-col gap-3 p-5">
                        <div>
                          <h2 className="text-xl leading-relaxed font-extrabold">
                            <RubyText text={stage1.title} />
                          </h2>
                          <p className="text-ink/85 text-sm font-bold">
                            <RubyText text={stage1.subtitle} />
                          </p>
                        </div>

                        {/* ミニ路線バー（家 → 天王寺 → 本町 → 阿波座） */}
                        <div className="cream-box rounded-2xl px-3.5 py-2.5">
                          <p className="text-cocoa mb-1.5 text-xs font-extrabold">
                            <RubyText text={t("select.routeLabel")} />
                          </p>
                          <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
                            <RouteStop label={t("select.stopHome")} color="#f09c42" />
                            <RouteLine color="#e2c8a0" />
                            <RouteStop label={t("select.stopTennoji")} color="#e5171f" />
                            <RouteLine color="#e5171f" />
                            <RouteStop
                              label={t("select.stopHommachi")}
                              color="#019a66"
                              ring="#e5171f"
                            />
                            <RouteLine color="#019a66" />
                            <RouteStop label={t("select.stopAwaza")} color="#019a66" />
                          </div>
                        </div>

                        {/* 学ぶ量の目安 */}
                        <p className="text-cocoa text-sm font-bold" data-testid="stage1-info">
                          <RubyText
                            text={t("select.info", {
                              scenes: stage1.sections.length,
                              words: stage1.words.length,
                            })}
                          />
                        </p>

                        <div className="mt-1 flex flex-wrap gap-2">
                          {resume ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-gold"
                                onClick={() => go(resume)}
                                onMouseEnter={() => setHoverStart(true)}
                                onMouseLeave={() => setHoverStart(false)}
                                data-testid="stage1-continue"
                              >
                                <IconPlay className="h-4 w-4" />
                                <RubyText text={t("select.continue")} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sub"
                                onClick={() => {
                                  resetStage("stage1");
                                  go();
                                }}
                              >
                                <RubyText text={t("select.restart")} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-gold"
                              onClick={() => go()}
                              onMouseEnter={() => setHoverStart(true)}
                              onMouseLeave={() => setHoverStart(false)}
                              data-testid="stage1-start"
                            >
                              <IconPlay className="h-4 w-4" />
                              <RubyText text={t("select.start")} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sub"
                            onClick={() => setChapters(!chapters)}
                            data-testid="stage1-chapters"
                          >
                            <RubyText text={t("select.chapters")} />
                          </button>
                          {cleared && (
                            <button
                              type="button"
                              className="btn btn-sky"
                              onClick={() => navigate("/certificate/stage1")}
                            >
                              <RubyText text={t("select.certificate")} />
                            </button>
                          )}
                        </div>

                        {chapters && (
                          <SceneList
                            stageId="stage1"
                            chapters={stage1.chapters}
                            sections={stage1.sections}
                            go={(id) => go(id)}
                          />
                        )}
                      </div>
                    </article>
                  )}

                  {/* ステージ2（テスター業務。ステージ1を クリアすると 開く） */}
                  {tab === 2 && (
                    <StageTicketCard
                      stageNo={2}
                      badgeKey="s2t.certStage"
                      stageId="stage2"
                      stage={stage2}
                      stops={STAGE2_TESTER_STOPS}
                      lockedKey="s2.locked"
                      mascot="build.webp"
                      headerBg="bg-[linear-gradient(135deg,#fff0d6_0%,#d6f5e3_55%,#d4f1ff_100%)]"
                      badgeBg="bg-[#1e6a7a]"
                      unlocked={stage2Open}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/stage2?from=${section}` : "/stage/stage2")
                      }
                    />
                  )}

                  {/* 日本の 生活（先輩と ランチ。docs/design/08_ランチと飲み会.md） */}
                  {tab === "life" && (
                    <StageTicketCard
                      stageNo="life"
                      badgeKey="select.life"
                      stageId="lunch"
                      stage={lunch}
                      stops={LUNCH_STOPS}
                      lockedKey="life.locked"
                      mascot="cheer.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe9c9_0%,#ffd9d2_55%,#fff4d6_100%)]"
                      badgeBg="bg-[#c05a2b]"
                      unlocked={lunchOpen}
                      certificate={false}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/lunch?from=${section}` : "/stage/lunch")
                      }
                    />
                  )}

                  {/* ランチの 上級（自分で 選ぶ。はじめから 選んで よい。docs/design/07 の「初級と上級」） */}
                  {tab === "life" && (
                    <button
                      type="button"
                      className="glass pop flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                      disabled={!lunchOpen}
                      onClick={() => navigate("/stage/lunch-adv")}
                      data-testid="lunch-adv-start"
                    >
                      <span className="flex flex-col">
                        <span className="text-ink text-lg font-extrabold">
                          🔥 <RubyText text={t("life.adv")} />
                          {advCleared && " ✓"}
                        </span>
                        <span className="text-cocoa text-sm font-bold">
                          <RubyText text={t("life.advLead")} />
                        </span>
                      </span>
                      <span aria-hidden className="text-2xl">
                        ▶
                      </span>
                    </button>
                  )}

                  {/* 日本の 生活 2（食品サンプルの 店。docs/design/08_ランチと飲み会.md §2-2） */}
                  {tab === "life2" && (
                    <StageTicketCard
                      stageNo="life2"
                      badgeKey="select.life2"
                      stageId="lunch2"
                      stage={lunch2}
                      stops={LUNCH2_STOPS}
                      lockedKey="life2.locked"
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#d6f5e3_0%,#fff4d6_55%,#ffd9d2_100%)]"
                      badgeBg="bg-[#2f7d5b]"
                      unlocked={lunch2Open}
                      certificate={false}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/lunch2?from=${section}` : "/stage/lunch2")
                      }
                    />
                  )}

                  {/* はじめての 飲み会（入社の 日の 夜。docs/design/08_ランチと飲み会.md §3） */}
                  {tab === "nomikai" && (
                    <StageTicketCard
                      stageNo="nomikai"
                      badgeKey="select.nomikai"
                      stageId="nomikai"
                      stage={nomikai}
                      stops={NOMIKAI_STOPS}
                      lockedKey="nomikai.locked"
                      mascot="cheer.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe2b8_0%,#ffd0c2_55%,#e6d3ff_100%)]"
                      badgeBg="bg-[#a3352c]"
                      unlocked={nomikaiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/nomikai?from=${section}` : "/stage/nomikai")
                      }
                    />
                  )}

                  {/* 飲み会の 上級（お酌・部長との 会話・割り勘。はじめから 選んで よい。docs/design/08 §3-1b） */}
                  {tab === "nomikai" && (
                    <button
                      type="button"
                      className="glass pop flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                      disabled={!nomikaiOpen}
                      onClick={() => navigate("/stage/nomikai-adv")}
                      data-testid="nomikai-adv-start"
                    >
                      <span className="flex flex-col">
                        <span className="text-ink text-lg font-extrabold">
                          🔥 <RubyText text={t("life.adv")} />
                          {nomikaiAdvCleared && " ✓"}
                        </span>
                        <span className="text-cocoa text-sm font-bold">
                          <RubyText text={t("nomikai.advLead")} />
                        </span>
                      </span>
                      <span aria-hidden className="text-2xl">
                        ▶
                      </span>
                    </button>
                  )}

                  {/* コンビニで 昼ご飯（docs/design/08_ランチと飲み会.md §4） */}
                  {tab === "konbini" && (
                    <StageTicketCard
                      stageNo="konbini"
                      badgeKey="select.konbini"
                      stageId="konbini"
                      stage={konbini}
                      stops={KONBINI_STOPS}
                      lockedKey="konbini.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d9f2ff_0%,#e3f7d6_55%,#fff3c4_100%)]"
                      badgeBg="bg-[#2c7a55]"
                      unlocked={konbiniOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/konbini?from=${section}` : "/stage/konbini")
                      }
                    />
                  )}

                  {/* 帰りの 電車（飲み会の あと。docs/design/08_ランチと飲み会.md §3-6） */}
                  {tab === "kaerimichi" && (
                    <StageTicketCard
                      stageNo="kaerimichi"
                      badgeKey="select.kaerimichi"
                      stageId="kaerimichi"
                      stage={kaerimichi}
                      stops={HOME_STOPS}
                      lockedKey="kaerimichi.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#c9d3f2_0%,#e3e8f5_55%,#ffe9b8_100%)]"
                      badgeBg="bg-[#2b3a67]"
                      unlocked={homeOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section ? `/stage/kaerimichi?from=${section}` : "/stage/kaerimichi",
                        )
                      }
                    />
                  )}

                  {/* 夕方の 日報（お先に 失礼します。docs/design/09_チケットと朝礼.md §9） */}
                  {tab === "nippo" && (
                    <StageTicketCard
                      stageNo="nippo"
                      badgeKey="select.nippo"
                      stageId="nippo"
                      stage={nippo}
                      stops={NIPPO_STOPS}
                      lockedKey="nippo.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe0c2_0%,#fff3e3_55%,#e3f0fb_100%)]"
                      badgeBg="bg-[#a8551c]"
                      unlocked={nippoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/nippo?from=${section}` : "/stage/nippo")
                      }
                    />
                  )}

                  {/* レビューの コメント（自分の プルリクエスト。docs/design/09_チケットと朝礼.md §10） */}
                  {tab === "review" && (
                    <StageTicketCard
                      stageNo="review"
                      badgeKey="select.review"
                      stageId="review"
                      stage={review}
                      stops={REVIEW_STOPS}
                      lockedKey="review.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#e6defc_0%,#f6f8fa_55%,#dafbe1_100%)]"
                      badgeBg="bg-[#5a46a3]"
                      unlocked={reviewOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/review?from=${section}` : "/stage/review")
                      }
                    />
                  )}

                  {/* 会社の 電話（伝言メモ。docs/design/09_チケットと朝礼.md §11） */}
                  {tab === "denwa" && (
                    <StageTicketCard
                      stageNo="denwa"
                      badgeKey="select.denwa"
                      stageId="denwa"
                      stage={denwa}
                      stops={DENWA_STOPS}
                      lockedKey="denwa.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#cdeef2_0%,#e4f4f6_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#1f6b78]"
                      unlocked={denwaOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/denwa?from=${section}` : "/stage/denwa")
                      }
                    />
                  )}

                  {/* 日程の メール（会議の 日を 決める。docs/design/09_チケットと朝礼.md §13） */}
                  {tab === "mail" && (
                    <StageTicketCard
                      stageNo="mail"
                      badgeKey="select.mail"
                      stageId="mail"
                      stage={mail}
                      stops={MAIL_STOPS}
                      lockedKey="nittei.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#f8d7e3_0%,#fbeef3_55%,#e6f0fa_100%)]"
                      badgeBg="bg-[#a3375f]"
                      unlocked={mailOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/mail?from=${section}` : "/stage/mail")
                      }
                    />
                  )}
                  {/* 電話 の 上級（自分で 選ぶ。はじめから 選んで よい。docs/design/09_チケットと朝礼.md §11-7） */}
                  {tab === "denwa" && (
                    <button
                      type="button"
                      className="glass pop flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                      disabled={!denwaOpen}
                      onClick={() => navigate("/stage/denwa-adv")}
                      data-testid="denwa-adv-start"
                    >
                      <span className="flex flex-col">
                        <span className="text-ink text-lg font-extrabold">
                          🔥 <RubyText text={t("life.adv")} />
                          {denwaAdvCleared && " ✓"}
                        </span>
                        <span className="text-cocoa text-sm font-bold">
                          <RubyText text={t("denwa.advLead")} />
                        </span>
                      </span>
                      <span aria-hidden className="text-2xl">
                        ▶
                      </span>
                    </button>
                  )}

                  {/* チャットで 質問（開発の 環境の エラー。docs/design/09_チケットと朝礼.md §12） */}
                  {tab === "shitsumon" && (
                    <StageTicketCard
                      stageNo="shitsumon"
                      badgeKey="select.shitsumon"
                      stageId="shitsumon"
                      stage={shitsumon}
                      stops={SHITSUMON_STOPS}
                      lockedKey="shitsumon.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d6e6f7_0%,#e6f0fa_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f6aa3]"
                      unlocked={shitsumonOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/shitsumon?from=${section}` : "/stage/shitsumon")
                      }
                    />
                  )}

                  {/* 質問 の 上級（自分で 選ぶ。はじめから 選んで よい。docs/design/09_チケットと朝礼.md §12-8） */}
                  {tab === "shitsumon" && (
                    <button
                      type="button"
                      className="glass pop flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                      disabled={!shitsumonOpen}
                      onClick={() => navigate("/stage/shitsumon-adv")}
                      data-testid="shitsumon-adv-start"
                    >
                      <span className="flex flex-col">
                        <span className="text-ink text-lg font-extrabold">
                          🔥 <RubyText text={t("life.adv")} />
                          {shitsumonAdvCleared && " ✓"}
                        </span>
                        <span className="text-cocoa text-sm font-bold">
                          <RubyText text={t("shitsumon.advLead")} />
                        </span>
                      </span>
                      <span aria-hidden className="text-2xl">
                        ▶
                      </span>
                    </button>
                  )}

                  {/* 本番で エラー（障害対応。docs/design/09_チケットと朝礼.md §8） */}
                  {tab === "shogai" && (
                    <StageTicketCard
                      stageNo="shogai"
                      badgeKey="select.shogai"
                      stageId="shogai"
                      stage={shogai}
                      stops={SHOGAI_STOPS}
                      lockedKey="shogai.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#fde0dc_0%,#fff3e6_55%,#e3f0fb_100%)]"
                      badgeBg="bg-[#b03a2e]"
                      unlocked={shogaiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/shogai?from=${section}` : "/stage/shogai")
                      }
                    />
                  )}

                  {/* 雨の 朝（電車が おくれる。docs/design/01_ステージ1.md の「雨の 朝」） */}
                  {tab === "ame" && (
                    <StageTicketCard
                      stageNo="ame"
                      badgeKey="select.ame"
                      stageId="ame"
                      stage={ame}
                      stops={AME_STOPS}
                      lockedKey="ame.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d3e4f5_0%,#eef4fa_55%,#e3f7d6_100%)]"
                      badgeBg="bg-[#3b6f9e]"
                      unlocked={ameOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ame?from=${section}` : "/stage/ame")
                      }
                    />
                  )}

                  {/* 風邪を ひいた 朝（薬局。docs/design/08_ランチと飲み会.md §5-1） */}
                  {tab === "kusuri" && (
                    <StageTicketCard
                      stageNo="kusuri"
                      badgeKey="select.kusuri"
                      stageId="kusuri"
                      stage={kusuri}
                      stops={KUSURI_STOPS}
                      lockedKey="kusuri.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d6efff_0%,#effaff_55%,#e3f7d6_100%)]"
                      badgeBg="bg-[#2477a8]"
                      unlocked={kusuriOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kusuri?from=${section}` : "/stage/kusuri")
                      }
                    />
                  )}

                  {/* 病院（クリニックの 受付と 診察。docs/design/08_ランチと飲み会.md §5-5） */}
                  {tab === "byoin" && (
                    <StageTicketCard
                      stageNo="byoin"
                      badgeKey="select.byoin"
                      stageId="byoin"
                      stage={byoin}
                      stops={BYOIN_STOPS}
                      lockedKey="byoin.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d4f1ee_0%,#f2fbfa_55%,#e3f7d6_100%)]"
                      badgeBg="bg-[#2f8f9a]"
                      unlocked={byoinOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/byoin?from=${section}` : "/stage/byoin")
                      }
                    />
                  )}

                  {/* 区役所（住所の 届け出。docs/design/08_ランチと飲み会.md §5-2） */}
                  {tab === "yakusho" && (
                    <StageTicketCard
                      stageNo="yakusho"
                      badgeKey="select.yakusho"
                      stageId="yakusho"
                      stage={yakusho}
                      stops={YAKUSHO_STOPS}
                      lockedKey="yakusho.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dbe6f3_0%,#f6f3ea_55%,#fff1c2_100%)]"
                      badgeBg="bg-[#2f5d8a]"
                      unlocked={yakushoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/yakusho?from=${section}` : "/stage/yakusho")
                      }
                    />
                  )}

                  {/* 銀行（口座を 作る。docs/design/08_ランチと飲み会.md §5-3） */}
                  {tab === "ginko" && (
                    <StageTicketCard
                      stageNo="ginko"
                      badgeKey="select.ginko"
                      stageId="ginko"
                      stage={ginko}
                      stops={GINKO_STOPS}
                      lockedKey="ginko.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d7efe2_0%,#f6f3ea_55%,#fff1c2_100%)]"
                      badgeBg="bg-[#2f7d5b]"
                      unlocked={ginkoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ginko?from=${section}` : "/stage/ginko")
                      }
                    />
                  )}

                  {/* SES: スキルシートと 面接（docs/design/12_スキルシートと面接.md） */}
                  {tab === "skillsheet" && (
                    <StageTicketCard
                      stageNo="skillsheet"
                      badgeKey="select.skillsheet"
                      stageId="skillsheet"
                      stage={skillsheet}
                      stops={SKILLSHEET_STOPS}
                      lockedKey="skillsheet.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dbe4f3_0%,#f6f3ea_55%,#fff1c2_100%)]"
                      badgeBg="bg-[#3d5a8a]"
                      unlocked={skillOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section ? `/stage/skillsheet?from=${section}` : "/stage/skillsheet",
                        )
                      }
                    />
                  )}

                  {/* ごみの 曜日と 分別（docs/design/08_ランチと飲み会.md §5-4） */}
                  {tab === "gomi" && (
                    <StageTicketCard
                      stageNo="gomi"
                      badgeKey="select.gomi"
                      stageId="gomi"
                      stage={gomi}
                      stops={GOMI_STOPS}
                      lockedKey="gomi.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dcf3e2_0%,#f6f3ea_55%,#fff1c2_100%)]"
                      badgeBg="bg-[#357a52]"
                      unlocked={gomiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/gomi?from=${section}` : "/stage/gomi")
                      }
                    />
                  )}

                  {/* 地震と 台風の そなえ（docs/design/08_ランチと飲み会.md §5-6） */}
                  {tab === "bosai" && (
                    <StageTicketCard
                      stageNo="bosai"
                      badgeKey="select.bosai"
                      stageId="bosai"
                      stage={bosai}
                      stops={BOSAI_STOPS}
                      lockedKey="bosai.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe7d1_0%,#f6f3ea_55%,#dcf3e2_100%)]"
                      badgeBg="bg-[#b8541c]"
                      unlocked={bosaiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/bosai?from=${section}` : "/stage/bosai")
                      }
                    />
                  )}

                  {/* 不在票と 再配達（docs/design/08_ランチと飲み会.md §5-7） */}
                  {tab === "yubin" && (
                    <StageTicketCard
                      stageNo="yubin"
                      badgeKey="select.yubin"
                      stageId="yubin"
                      stage={yubin}
                      stops={YUBIN_STOPS}
                      lockedKey="yubin.locked"
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dde8f7_0%,#f4f6fa_55%,#e3f3ea_100%)]"
                      badgeBg="bg-[#2f5f93]"
                      unlocked={yubinOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/yubin?from=${section}` : "/stage/yubin")
                      }
                    />
                  )}

                  {/* 日曜日の スーパー（休みの 日。docs/design/08_ランチと飲み会.md §5） */}
                  {tab === "supermarket" && (
                    <StageTicketCard
                      stageNo="supermarket"
                      badgeKey="select.supermarket"
                      stageId="supermarket"
                      stage={supermarket}
                      stops={SUPER_STOPS}
                      lockedKey="supermarket.locked"
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe0d6_0%,#fff3c4_55%,#dff5e1_100%)]"
                      badgeBg="bg-[#b8402f]"
                      unlocked={superOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section ? `/stage/supermarket?from=${section}` : "/stage/supermarket",
                        )
                      }
                    />
                  )}

                  {/* ステージ3（Aoba ミーティング。ステージ2を クリアすると 開く） */}
                  {tab === 3 && (
                    <StageTicketCard
                      stageNo={3}
                      badgeKey="s2.certStage"
                      stageId="stage3"
                      stage={stage3}
                      stops={STAGE3_STOPS}
                      lockedKey="s3.locked"
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#d6f5e3_0%,#fff4d6_55%,#ffe0ec_100%)]"
                      badgeBg="bg-[#2f5d50]"
                      unlocked={stage3Open}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/stage3?from=${section}` : "/stage/stage3")
                      }
                    />
                  )}
                  {/* ミーティングの 上級（自分で 選ぶ。初級を 終えて いなくても 選べる。docs/design/03_ステージ2.md §9） */}
                  {tab === 3 && (
                    <button
                      type="button"
                      className="glass pop flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                      disabled={!stage3Open}
                      onClick={() => navigate("/stage/stage3-adv")}
                      data-testid="stage3-adv-start"
                    >
                      <span className="flex flex-col">
                        <span className="text-ink text-lg font-extrabold">
                          🔥 <RubyText text={t("life.adv")} />
                          {stage3AdvCleared && " ✓"}
                        </span>
                        <span className="text-cocoa text-sm font-bold">
                          <RubyText text={t("meet.advLead")} />
                        </span>
                      </span>
                      <span aria-hidden className="text-2xl">
                        ▶
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {quizOpen && (
        <div
          className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-[#3b2c23]/45 p-3"
          data-testid={quizOpen === "weekly" ? "weekly-quiz" : "daily-quiz"}
        >
          <div className="glass-rainbow pop w-full max-w-3xl rounded-[30px] p-5">
            <WordQuiz mode={quizOpen} onClose={() => setQuizOpen(null)} />
          </div>
        </div>
      )}
      {certsOpen && (
        <div
          className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-[#3b2c23]/45 p-3"
          data-testid="select-certs-panel"
        >
          <div className="glass-rainbow pop text-ink flex max-h-full w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-[30px] p-5">
            <div className="flex justify-end">
              <button
                type="button"
                className="btn btn-ghost px-3"
                onClick={() => setCertsOpen(false)}
                data-testid="select-certs-close"
              >
                <RubyText text={t("hud.close")} />
              </button>
            </div>
            <CertShelf />
          </div>
        </div>
      )}
      {avatarOpen && (
        <div className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-[#3b2c23]/45 p-3">
          <AvatarEditor mode="free" onDone={() => setAvatarOpen(false)} />
        </div>
      )}
    </main>
  );
}

function RouteStop({ label, color, ring }: { label: string; color: string; ring?: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm"
        style={{
          backgroundColor: color,
          boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
        }}
      />
      <span className="text-ink whitespace-nowrap">
        <RubyText text={label} />
      </span>
    </div>
  );
}

function RouteLine({ color }: { color: string }) {
  return <span className="mb-4 h-1 flex-1 rounded-full" style={{ backgroundColor: color }} />;
}

const STAGE2_TESTER_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "laptop", key: "s2t.stop1" },
  { img: "memo", key: "s2t.stop2" },
  { img: "hourglass", key: "s2t.stop3" },
  { img: "mic", key: "s2t.stop4" },
];

const STAGE3_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "office", key: "s2.stop1" },
  { img: "handshake", key: "s2.stop2" },
  { img: "ear", key: "s2.stop3" },
  { img: "mic", key: "s2.stop4" },
];

const LUNCH_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "door", key: "life.stop1" },
  { img: "menu", key: "life.stop2" },
  { img: "bento", key: "life.stop3" },
  { img: "yen", key: "life.stop4" },
];

const NOMIKAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "chair", key: "nomikai.stop1" },
  { img: "toast", key: "nomikai.stop2" },
  { img: "karaage", key: "nomikai.stop3" },
  { img: "wave", key: "nomikai.stop4" },
];
const KONBINI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "onigiri", key: "konbini.stop1" },
  { img: "receipt", key: "konbini.stop2" },
  { img: "chair", key: "konbini.stop3" },
];

const HOME_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "station", key: "kaerimichi.stop1" },
  { img: "transfer", key: "kaerimichi.stop2" },
  { img: "moon", key: "kaerimichi.stop3" },
];

const SHOGAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "chat", key: "shogai.stop1" },
  { img: "magnifier", key: "shogai.stop2" },
  { img: "mail", key: "shogai.stop3" },
];

const NIPPO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "clock", key: "nippo.stop1" },
  { img: "memo", key: "nippo.stop2" },
  { img: "wave", key: "nippo.stop3" },
];

const REVIEW_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "magnifier", key: "review.stop1" },
  { img: "wrench", key: "review.stop2" },
  { img: "chat", key: "review.stop3" },
];

const DENWA_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "phone", key: "denwa.stop1" },
  { img: "memo", key: "denwa.stop2" },
  { img: "bow", key: "denwa.stop3" },
];

const MAIL_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "clock", key: "nittei.stop1" },
  { img: "mail", key: "nittei.stop2" },
  { img: "handshake", key: "nittei.stop3" },
];

const SHITSUMON_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "stop", key: "shitsumon.stop1" },
  { img: "chat", key: "shitsumon.stop2" },
  { img: "bow", key: "shitsumon.stop3" },
];

const AME_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "umbrella", key: "ame.stop1" },
  { img: "station", key: "ame.stop2" },
  { img: "smartphone", key: "ame.stop3" },
];

const YAKUSHO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "ticket", key: "yakusho.stop1" },
  { img: "memo", key: "yakusho.stop2" },
  { img: "idcard", key: "yakusho.stop3" },
];

const GINKO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "ticket", key: "ginko.stop1" },
  { img: "memo", key: "ginko.stop2" },
  { img: "pin", key: "ginko.stop3" },
];

const SKILLSHEET_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "skillsheet.stop1" },
  { img: "speak", key: "skillsheet.stop2" },
  { img: "office", key: "skillsheet.stop3" },
];

const BOSAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "smartphone", key: "bosai.stop1" },
  { img: "pin", key: "bosai.stop2" },
  { img: "memo", key: "bosai.stop3" },
];

const GOMI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "gomi.stop1" },
  { img: "bento", key: "gomi.stop2" },
  { img: "speak", key: "gomi.stop3" },
];

const BYOIN_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "magnifier", key: "byoin.stop1" },
  { img: "memo", key: "byoin.stop2" },
  { img: "medicine", key: "byoin.stop3" },
];

const YUBIN_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "mail", key: "yubin.stop1" },
  { img: "smartphone", key: "yubin.stop2" },
  { img: "receipt", key: "yubin.stop3" },
];

const KUSURI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "smartphone", key: "kusuri.stop1" },
  { img: "speak", key: "kusuri.stop2" },
  { img: "medicine", key: "kusuri.stop3" },
];

const SUPER_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "tag", key: "supermarket.stop1" },
  { img: "egg", key: "supermarket.stop2" },
  { img: "receipt", key: "supermarket.stop3" },
];

const LUNCH2_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "pasta", key: "life2.stop1" },
  { img: "point", key: "life.stop2" },
  { img: "plate", key: "life.stop3" },
  { img: "yen", key: "life.stop4" },
];

/** ステージ2・3の 行き先チケットカード（ステージ1と 同じ 形）。 */
function StageTicketCard({
  stageNo,
  badgeKey,
  certificate = true,
  stageId,
  stage,
  stops,
  lockedKey,
  mascot,
  headerBg,
  badgeBg,
  unlocked,
  onHover,
  go,
}: {
  stageNo: number | string;
  /** バッジに「ステージ N」の 代わりに 出す 言葉（日本の 生活）。 */
  badgeKey?: UiKey;
  /** 修了証の ボタンを 出すか（生活の ステージは 食べ物ずかんが その 代わり）。 */
  certificate?: boolean;
  stageId: string;
  stage: {
    title: string;
    subtitle: string;
    chapters: { no: number; title: string }[];
    words: { word: string; en: string }[];
    sections: { id: string; chapter: number; title: string; words?: string[] }[];
  };
  stops: readonly { img: string; key: UiKey }[];
  lockedKey: UiKey;
  mascot: string;
  headerBg: string;
  badgeBg: string;
  unlocked: boolean;
  onHover: (on: boolean) => void;
  go: (section?: string) => void;
}) {
  const [, navigate] = useLocation();
  const progress = useGame((s) => s.stages[stageId]);
  const resetStage = useGame((s) => s.resetStage);
  const [chapters, setChapters] = useState(false);
  const cleared = Boolean(progress?.cleared);
  const resume = progress?.section;
  // 店で 見つけた ことば（07 の D5。3D の 町の 看板と 同じ 数）
  const notes = useGame((s) => s.words);
  const shopWords = shopWordCount(stageId, notes, (id) => Boolean(wordById(id)));
  return (
    <article
      className={`game-card pop flex flex-col overflow-hidden rounded-[28px] ${unlocked ? "" : "opacity-95"}`}
      data-testid={`stage-card-${stageNo}`}
      data-locked={!unlocked}
    >
      <div
        className={`relative flex items-center justify-between overflow-hidden px-5 py-3 ${headerBg}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3.5 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow ${badgeBg}`}
          >
            {badgeKey ? (
              <RubyText text={t(badgeKey)} />
            ) : (
              <>
                <RubyText text={t("select.stage")} /> {stageNo}
              </>
            )}
          </span>
          {cleared && (
            <span className="flex items-center gap-1 rounded-full bg-[#1f9b6c] px-3 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow">
              <GameIcon name="check" className="h-4 w-4 translate-y-[1px]" />
              <RubyText text={t("select.cleared")} />
            </span>
          )}
          {!unlocked && (
            <span className="flex items-center gap-1 rounded-full bg-[#6b5344] px-3 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow">
              <GameIcon name="lock" className="h-4 w-4 translate-y-[1px]" />
              <RubyText text={t(lockedKey)} />
            </span>
          )}
        </div>
        <img
          src={`${import.meta.env.BASE_URL}img/nexmax/${mascot}`}
          alt=""
          className="h-12 w-12 shrink-0 drop-shadow-[0_4px_8px_rgba(74,52,38,0.18)]"
        />
      </div>
      <div className="text-ink flex flex-1 flex-col gap-2.5 p-5">
        <div>
          <h2 className="text-xl leading-relaxed font-extrabold">
            <RubyText text={stage.title} />
          </h2>
          <p className="text-ink/85 text-sm font-bold">
            <RubyText text={stage.subtitle} />
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-[22px] border-[1.5px] border-[#e8d5b0] bg-[linear-gradient(180deg,#fbf3e1,#f5e7ca)] px-2.5 py-2 shadow-2xs">
          <span className="text-cocoa flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-full bg-[#eddcba] px-1 pt-1 text-center text-[10px] leading-[1.65] font-extrabold">
            <RubyText text={t("s2.flowLabel")} />
          </span>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-1 text-xs font-extrabold">
            {stops.map((stop, i) => (
              <span key={stop.key} className="contents">
                {i > 0 && (
                  <svg
                    viewBox="0 0 12 14"
                    className="h-3.5 w-2.5 shrink-0 text-[#f0b838]"
                    aria-hidden
                  >
                    <path d="M2 1.5 L10.5 7 L2 12.5 Z" fill="currentColor" />
                  </svg>
                )}
                <span className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl border border-[#efe2c6] bg-white/95 px-1 py-1.5 shadow-2xs">
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/flow/${stop.img}.webp`}
                    alt=""
                    className="h-9 w-9 object-contain"
                  />
                  <span className="text-ink text-[11px] leading-snug whitespace-nowrap">
                    <RubyText text={t(stop.key)} />
                  </span>
                </span>
              </span>
            ))}
          </div>
        </div>
        <p className="text-cocoa text-sm font-bold" data-testid={`${stageId}-info`}>
          <RubyText
            text={t("select.info", {
              scenes: stage.sections.length,
              words: stage.words.length,
            })}
          />
        </p>
        {shopWords.total > 0 && (
          <p
            className="flex items-center gap-2 text-sm font-extrabold text-[#8a4b0f]"
            data-testid={`shop-words-${stageId}`}
            data-found={shopWords.found}
            data-total={shopWords.total}
          >
            <GameIcon
              name={shopWords.found >= shopWords.total ? "star" : "why"}
              className="h-4 w-4"
            />
            <RubyText text={t("town.cardWords")} />
            <span className="rounded-full bg-[#fff1c9] px-2 py-0.5">
              {shopWords.found} / {shopWords.total}
            </span>
          </p>
        )}
        <div className="mt-1 flex flex-wrap gap-2">
          {resume && unlocked ? (
            <>
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => go(resume)}
                onMouseEnter={() => onHover(true)}
                onMouseLeave={() => onHover(false)}
                data-testid={`${stageId}-continue`}
              >
                <IconPlay className="h-4 w-4" />
                <RubyText text={t("select.continue")} />
              </button>
              <button
                type="button"
                className="btn btn-sub"
                onClick={() => {
                  resetStage(stageId);
                  go();
                }}
              >
                <RubyText text={t("select.restart")} />
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-gold disabled:opacity-60"
              onClick={() => go()}
              onMouseEnter={() => onHover(unlocked)}
              onMouseLeave={() => onHover(false)}
              disabled={!unlocked}
              data-testid={`${stageId}-start`}
            >
              <IconPlay className="h-4 w-4" />
              <RubyText text={t("select.start")} />
            </button>
          )}
          {unlocked && (
            <button
              type="button"
              className="btn btn-sub"
              onClick={() => setChapters(!chapters)}
              data-testid={`${stageId}-chapters`}
            >
              <RubyText text={t("select.chapters")} />
            </button>
          )}
          {cleared && certificate && (
            <button
              type="button"
              className="btn btn-sky"
              onClick={() => navigate(`/certificate/${stageId}`)}
            >
              <RubyText text={t("select.certificate")} />
            </button>
          )}
        </div>
        {chapters && unlocked && (
          <SceneList
            stageId={stageId}
            chapters={stage.chapters}
            sections={stage.sections}
            go={(id) => go(id)}
          />
        )}
      </div>
    </article>
  );
}
