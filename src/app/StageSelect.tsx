import { IconLock, LOCK_BG, TownMap } from "@/app/TownMap";
import { currentSeason } from "@/lib/season";
import { shopWordCount } from "@/lib/word-places";
import { wordById } from "@/lib/words";
import { isTownNight, type TownRow } from "@/three/town-layout";
import { useEffect, useRef, useState } from "react";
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
import yakusho from "@content/stages/yakusho.json";
import ginko from "@content/stages/ginko.json";
import ame from "@content/stages/ame.json";
import shogai from "@content/stages/shogai.json";
import nippo from "@content/stages/nippo.json";
import review from "@content/stages/review.json";
import denwa from "@content/stages/denwa.json";
import shitsumon from "@content/stages/shitsumon.json";
import kaerimichi from "@content/stages/kaerimichi.json";
import { useAuth } from "@/lib/auth";
import { isDevTools } from "@/lib/env";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { QUIZ_MIN, WEEKLY_COUNT, dateKey, retryFor, weeklyDue } from "@/lib/word-quiz";
import type { ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { StageHubScene } from "@/three/StageHubScene";
import { SceneList } from "@/app/SceneList";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { WordQuiz, type QuizMode } from "@/ui/hud/WordQuiz";
import { CertShelf } from "@/ui/hud/Menu";
import { WHYS } from "@/lib/whys";
import { RubyText } from "@/ui/RubyText";
import { IconBook, IconCheck, IconPlay, IconShirt } from "@/ui/icons";

const REACTIONS: ChibiMotion[] = ["wave", "cheer", "twirl"];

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
  | "yakusho"
  | "ginko"
  | "ame"
  | "shogai"
  | "nippo"
  | "review"
  | "denwa"
  | "shitsumon";

/**
 * ステージ選択（バーチャル大阪プラザ）。
 * ダイブ直後に広がる 3D 広場の中で、自分のアバターとネクマックスが出迎え、
 * 行き先ボード（ステージカード）から冒険へ出発できる（tomy さん 2026-11-24）。
 */
export function StageSelect() {
  const [, navigate] = useLocation();
  const progress = useGame((s) => s.stages.stage1);
  const avatar = useGame((s) => s.avatar);
  const profile = useGame((s) => s.profile);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState<QuizMode | null>(null);
  const [certsOpen, setCertsOpen] = useState(false);
  const whysFound = useGame((s) => s.whys.length);
  const daily = useGame((s) => s.daily);
  const wordCount = useGame((s) => Object.keys(s.words).length);
  const dailyReady = wordCount >= QUIZ_MIN;
  const today = dateKey();
  const dailyDone = daily?.last === today;
  // 大きい テスト（D4）: 前から 7日 たつと 出る。まちがえた ことばは 次の 日の 5問に 先に 入る
  const weekly = useGame((s) => s.weekly);
  const weeklyShow = weeklyDue(weekly, today, wordCount);
  const retryToday = useGame((s) => retryFor(s.retry, today).length > 0);
  const [reactionIdx, setReactionIdx] = useState(0);
  const [motion, setMotion] = useState<ChibiMotion>("wave");
  const [hoverStart, setHoverStart] = useState(false);
  // アバターに マウスを 乗せて いる 間だけ、「クリックで アクション」の 小さい 札を 出す
  const [avatarHover, setAvatarHover] = useState(false);
  const cleared = Boolean(progress?.cleared);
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
  // 日本の 生活（先輩と ランチ）。入社式の あとの 話なので、ステージ1を クリアすると 開く。ステージ2は 待たせない
  const progressLunch = useGame((s) => s.stages.lunch);
  const lunchOpen =
    cleared || unlockParam || Boolean(progressLunch?.cleared || progressLunch?.section);
  const lunchNew = lunchOpen && !progressLunch;
  const advCleared = useGame((s) => Boolean(s.stages["lunch-adv"]?.cleared));
  const nomikaiAdvCleared = useGame((s) => Boolean(s.stages["nomikai-adv"]?.cleared));
  // 食品サンプルの 店（2日目の 昼）。ステージ2の 日の 話なので、ステージ2を クリアすると 開く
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
  // 日曜日の スーパー（休みの 日）。コンビニと 同じく、ステージ2を クリアすると 開く
  const progressSuper = useGame((s) => s.stages.supermarket);
  const superOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressSuper?.cleared || progressSuper?.section);
  const superNew = superOpen && !progressSuper;
  // 風邪を ひいた 朝（薬局）。スーパーと 同じく、ステージ2を クリアすると 開く
  const progressKusuri = useGame((s) => s.stages.kusuri);
  const kusuriOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressKusuri?.cleared || progressKusuri?.section);
  const kusuriNew = kusuriOpen && !progressKusuri;
  // 区役所（住所の 届け出）。薬局と 同じく、ステージ2を クリアすると 開く
  const progressYakusho = useGame((s) => s.stages.yakusho);
  const yakushoOpen =
    Boolean(progress2?.cleared) ||
    unlockParam ||
    Boolean(progressYakusho?.cleared || progressYakusho?.section);
  const yakushoNew = yakushoOpen && !progressYakusho;
  // 銀行（口座を 作る）。区役所を クリアすると 開く（住民票の 住所で 申込書を 書く）
  const progressGinko = useGame((s) => s.stages.ginko);
  const ginkoOpen =
    Boolean(progressYakusho?.cleared) ||
    unlockParam ||
    Boolean(progressGinko?.cleared || progressGinko?.section);
  const ginkoNew = ginkoOpen && !progressGinko;
  // 帰りの 電車（飲み会の あと、夜の 駅）。飲み会（初級）を クリアすると 開く
  // 雨の 朝（電車が おくれる）。ステージ1を クリアすると 開く
  const progressAme = useGame((s) => s.stages.ame);
  const ameOpen = cleared || unlockParam || Boolean(progressAme?.cleared || progressAme?.section);
  const ameNew = ameOpen && !progressAme;
  const progressHome = useGame((s) => s.stages.kaerimichi);
  const homeOpen =
    Boolean(progressNomikai?.cleared) ||
    unlockParam ||
    Boolean(progressHome?.cleared || progressHome?.section);
  const homeNew = homeOpen && !progressHome;
  // 始めて いる ステージの タブを 開く（3 → 2 → 1）
  const [tab, setTab] = useState<StageTab>(() => (progress3 ? 3 : progress2 ? 2 : 1));
  // 自分で 建物（札）を 選んだか。選ぶ 前と あとで、ネクマックスの 案内を かえる
  const [picked, setPicked] = useState(false);
  const pick = (id: StageTab) => {
    setTab(id);
    setPicked(true);
  };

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
  // 町（うしろの 3D の 町と、右上の 一覧の 両方で 使う。docs/design/00_全体設計.md §2.1）
  const townRows: TownRow<StageTab>[] = [
    {
      labelKey: "select.rowWork",
      spots: [
        {
          id: 1,
          kind: "flat",
          label: `${t("select.stage")} 1`,
          icon: "🚉",
          roof: "#e0745f",
          wall: "#fff1d6",
          cleared,
          locked: false,
          isNew: false,
        },
        {
          id: 2,
          kind: "tall",
          label: `${t("select.stage")} 2`,
          icon: "🏢",
          roof: "#5b8fc7",
          wall: "#e3f0fb",
          cleared: Boolean(progress2?.cleared),
          locked: !stage2Open,
          isNew: stage2New,
        },
        {
          id: "nippo",
          kind: "flat",
          label: t("select.tabNippo"),
          icon: "📝",
          roof: "#e08a3c",
          wall: "#fff3e3",
          cleared: Boolean(progressNippo?.cleared),
          locked: !nippoOpen,
          isNew: nippoNew,
        },
        {
          id: "review",
          kind: "flat",
          label: t("select.tabReview"),
          icon: "🔍",
          roof: "#6e5ab8",
          wall: "#efeafb",
          cleared: Boolean(progressReview?.cleared),
          locked: !reviewOpen,
          isNew: reviewNew,
        },
        {
          id: "denwa",
          kind: "flat",
          label: t("select.tabDenwa"),
          icon: "☎️",
          roof: "#3c8f9e",
          wall: "#e4f4f6",
          cleared: Boolean(progressDenwa?.cleared),
          locked: !denwaOpen,
          isNew: denwaNew,
        },
        {
          id: "shitsumon",
          kind: "flat",
          label: t("select.tabShitsumon"),
          icon: "💬",
          roof: "#3f7fbf",
          wall: "#e6f0fa",
          cleared: Boolean(progressShitsumon?.cleared),
          locked: !shitsumonOpen,
          isNew: shitsumonNew,
        },
        {
          id: 3,
          kind: "shop",
          label: `${t("select.stage")} 3`,
          icon: "🍵",
          roof: "#4f9a6b",
          wall: "#e6f5e0",
          cleared: Boolean(progress3?.cleared),
          locked: !stage3Open,
          isNew: stage3New,
        },
        {
          id: "shogai",
          kind: "tall",
          label: t("select.tabShogai"),
          icon: "🚨",
          roof: "#c0392b",
          wall: "#fbeaea",
          cleared: Boolean(progressShogai?.cleared),
          locked: !shogaiOpen,
          isNew: shogaiNew,
        },
        {
          id: "kaerimichi",
          kind: "flat",
          label: t("select.tabKaerimichi"),
          icon: "🌙",
          roof: "#4a5a9a",
          wall: "#e6ecfa",
          cleared: Boolean(progressHome?.cleared),
          locked: !homeOpen,
          isNew: homeNew,
        },
        {
          id: "ame",
          kind: "flat",
          label: t("select.tabAme"),
          icon: "☔",
          roof: "#4a7fb0",
          wall: "#eef4fa",
          cleared: Boolean(progressAme?.cleared),
          locked: !ameOpen,
          isNew: ameNew,
        },
      ],
    },
    {
      labelKey: "select.rowLife",
      spots: [
        {
          id: "life",
          words: shopWords("lunch"),
          kind: "shop",
          label: t("select.tabLunch"),
          icon: "🍱",
          roof: "#b8462f",
          wall: "#fbe9d0",
          cleared: Boolean(progressLunch?.cleared),
          locked: !lunchOpen,
          isNew: lunchNew,
          adv: { cleared: advCleared },
        },
        {
          id: "nomikai",
          lanterns: true,
          words: shopWords("nomikai"),
          kind: "shop",
          label: t("select.tabNomikai"),
          icon: "🏮",
          roof: "#7a4a3a",
          wall: "#f8dfb6",
          cleared: Boolean(progressNomikai?.cleared),
          locked: !nomikaiOpen,
          isNew: nomikaiNew,
          adv: { cleared: nomikaiAdvCleared },
        },
        {
          id: "life2",
          words: shopWords("lunch2"),
          kind: "shop",
          label: t("select.tabSample"),
          icon: "🍝",
          roof: "#e8a13a",
          wall: "#fff6d8",
          cleared: Boolean(progressLunch2?.cleared),
          locked: !lunch2Open,
          isNew: lunch2New,
        },
        {
          id: "konbini",
          words: shopWords("konbini"),
          kind: "flat",
          label: t("select.tabKonbini"),
          icon: "🏪",
          roof: "#1fa39a",
          wall: "#f4fbfb",
          cleared: Boolean(progressKonbini?.cleared),
          locked: !konbiniOpen,
          isNew: konbiniNew,
        },
        {
          id: "supermarket",
          words: shopWords("supermarket"),
          kind: "flat",
          label: t("select.tabSuper"),
          icon: "🛒",
          roof: "#d9534f",
          wall: "#fff4ec",
          cleared: Boolean(progressSuper?.cleared),
          locked: !superOpen,
          isNew: superNew,
        },
        {
          id: "kusuri",
          words: shopWords("kusuri"),
          kind: "shop",
          label: t("select.tabKusuri"),
          icon: "💊",
          roof: "#3aa0d8",
          wall: "#f2fbff",
          cleared: Boolean(progressKusuri?.cleared),
          locked: !kusuriOpen,
          isNew: kusuriNew,
        },
        {
          id: "yakusho",
          words: shopWords("yakusho"),
          kind: "tall",
          label: t("select.tabYakusho"),
          icon: "🏛️",
          roof: "#2f5d8a",
          wall: "#f3f0e6",
          cleared: Boolean(progressYakusho?.cleared),
          locked: !yakushoOpen,
          isNew: yakushoNew,
        },
        {
          id: "ginko",
          words: shopWords("ginko"),
          kind: "tall",
          label: t("select.tabGinko"),
          icon: "🏦",
          roof: "#2f7d5b",
          wall: "#f4f1e8",
          cleared: Boolean(progressGinko?.cleared),
          locked: !ginkoOpen,
          isNew: ginkoNew,
        },
      ],
    },
  ];
  const season = currentSeason();
  const night = isTownNight(townRows);

  // 今 選んで いる 建物と、その カードの 中身
  const spot = townRows.flatMap((r) => r.spots).find((s) => s.id === tab)!;
  const card = STAGE_CARDS[tab];
  // 案内は 1つだけ: 選ぶ 前は「行き先を 選ぼう」、選んだ あとは「はじめるを 押そう」。まだ 開いて いない ときは、先に する こと
  const resumeHere = useGame((s) => Boolean(s.stages[card.stageId]?.section));
  const guide = !picked
    ? t("select.welcome")
    : spot.locked
      ? t(card.lockedKey)
      : t(resumeHere ? "select.pressContinue" : "select.pressStart");

  return (
    <main className="bg-pastel-page relative h-full w-full overflow-hidden">
      {/* 3D バーチャル大阪プラザ（アバターづくりモーダル中は 1 コンテキストに絞るため一時非表示） */}
      {!avatarOpen && (
        <div className="absolute inset-0">
          <StageHubScene
            avatar={avatar}
            motion={activeMotion}
            expression={activeExpr}
            onAvatarClick={triggerReaction}
            onAvatarHover={setAvatarHover}
            town={{ rows: townRows, selected: tab, onSelect: pick, night, season }}
          />
        </div>
      )}

      {/* 画面の上のナビゲーションと行き先ボード。lg より 広い 画面では 1画面に おさめる（右の カードの 中だけが 動く） */}
      <div className="pointer-events-none relative z-10 flex h-full flex-col gap-3 overflow-y-auto px-4 py-3 md:px-6">
        {/* 上部バー */}
        <header className="pointer-events-auto mx-auto flex w-full max-w-[1240px] shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="glass hidden items-center gap-2.5 rounded-full px-4 py-1.5 xl:flex">
              <span className="bg-leaf inline-block h-2.5 w-2.5 rounded-full" />
              <span className="text-ink text-sm font-extrabold">
                <RubyText text={t("select.plazaBadge")} />
              </span>
            </div>
            <h1 className="text-ink text-2xl font-extrabold drop-shadow-[0_2px_0_rgba(255,255,255,0.95)] md:text-3xl">
              <RubyText text={t("select.title")} />
            </h1>
            {profile.nickname && (
              <span className="pill pill-cocoa border-paper border-2 px-3.5 py-1 text-sm">
                <RubyText text={t("select.player", { name: profile.nickname })} />
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* 修了証の たな（メニューと 同じ もの。07 の E3） */}
            <button
              type="button"
              className="btn btn-sub min-h-12"
              onClick={() => {
                playSfx("click");
                setCertsOpen(true);
              }}
              data-testid="select-certs"
            >
              <span aria-hidden>📜</span>
              <RubyText text={t("certShelf.title")} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-12"
              onClick={() => setAvatarOpen(true)}
              data-testid="select-avatar"
            >
              <IconShirt className="h-5 w-5" />
              <RubyText text={t("select.avatar")} />
            </button>
            <button type="button" className="btn btn-ghost min-h-12" onClick={() => navigate("/")}>
              <RubyText text={t("select.back")} />
            </button>
          </div>
        </header>

        {/* メイン領域：左に 3D アバターとネクマックスのふきだし、右に行き先ボード */}
        <div className="mx-auto grid w-full max-w-[1240px] gap-4 lg:min-h-[520px] lg:flex-1 lg:grid-cols-[minmax(0,1fr)_500px] lg:grid-rows-[minmax(0,1fr)]">
          {/* 左下：ネクマックスの 案内（1つだけ）と、今日の ことば・日本の なぜ？。
              3D の 町の 建物を かくさない ように 下に はりつけ、アバターより 左に おさめる */}
          <div className="pointer-events-none relative flex w-[372px] max-w-full flex-col items-stretch gap-2 self-end pt-36 lg:w-[292px] lg:pt-0 xl:w-[372px] [&>*]:pointer-events-auto">
            {/* アバターの 遊び（押すと 動く）は 案内に しない。アバターに 乗せた ときだけ 小さく 出す */}
            {avatarHover && (
              <span className="pill pill-cocoa fade-in border-paper pointer-events-none! absolute -top-12 left-0 border-2 px-3.5 py-1 text-sm">
                <RubyText text={t("select.tapAvatar")} />
              </span>
            )}
            <button
              type="button"
              className="btn btn-sub sr-only min-h-11 text-sm focus-visible:not-sr-only"
              onClick={triggerReaction}
              data-testid="select-avatar-action"
            >
              <RubyText text={t("select.tapAvatar")} />
            </button>
            <div
              className="glass relative mt-3 rounded-[24px] px-4 pt-5 pb-2.5"
              data-testid="select-guide"
            >
              <span className="nameplate absolute -top-3.5 left-4 text-sm [--p-bg:var(--color-sky-btn)]">
                <RubyText text={t("speaker.nexmax")} />
              </span>
              <p
                key={guide}
                className="pop text-ink text-xl leading-[1.8] font-extrabold"
                aria-live="polite"
              >
                <RubyText text={guide} />
              </p>
            </div>
            {/* 今日の ことば 5問（毎日 すこしずつ。ことばノートの ことばから 出る）と、今週の テスト（7日に 1回） */}
            <button
              type="button"
              className="glass flex items-center gap-2.5 rounded-[22px] px-3.5 py-2 text-left transition duration-150 hover:-translate-y-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              disabled={!dailyReady}
              onClick={() => {
                playSfx("click");
                setQuizOpen("daily");
              }}
              data-testid="daily-quiz-open"
              data-done={dailyDone ? "1" : "0"}
            >
              <span
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-white ${
                  dailyDone ? "bg-leaf-btn" : dailyReady ? "bg-teal-btn" : LOCK_BG
                }`}
              >
                {dailyDone ? (
                  <IconCheck className="h-6 w-6" />
                ) : dailyReady ? (
                  <IconBook className="h-6 w-6" />
                ) : (
                  <IconLock className="h-5 w-5" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-ink flex items-center justify-between gap-2 text-lg leading-[1.7] font-extrabold">
                  <RubyText text={t("daily.title")} />
                  {dailyReady && <GoMark />}
                </span>
                <span className="text-cocoa text-sm leading-[1.7] font-bold">
                  <RubyText
                    text={
                      !dailyReady
                        ? t("quiz.need")
                        : dailyDone
                          ? t("daily.streak", { n: daily?.streak ?? 1 })
                          : retryToday
                            ? t("daily.retry")
                            : t("daily.lead")
                    }
                  />
                </span>
              </span>
            </button>
            {weeklyShow && (
              <button
                type="button"
                className="pop border-amber-deep bg-amber-btn flex items-center gap-3 rounded-[22px] border-2 px-3.5 py-2 text-left text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.25),0_4px_0_var(--color-amber-deep),0_10px_18px_rgb(150_96_10/0.25)] transition duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
                onClick={() => {
                  playSfx("click");
                  setQuizOpen("weekly");
                }}
                data-testid="weekly-quiz-open"
              >
                <span
                  aria-hidden
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/20 text-2xl leading-none"
                >
                  🏆
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-lg leading-[1.7] font-extrabold whitespace-nowrap">
                    <RubyText text={t("weekly.title")} />
                  </span>
                  <span className="text-sm leading-[1.7] font-bold">
                    <RubyText text={t("weekly.lead", { n: Math.min(WEEKLY_COUNT, wordCount) })} />
                  </span>
                </span>
                <IconPlay className="h-5 w-5 shrink-0" />
              </button>
            )}
            {/* 日本の なぜ？の 見つけた 数（07 の A8。メニューを 開かなくても 分かる） */}
            <div
              className="glass flex items-center justify-between gap-2 rounded-[20px] px-3.5 py-1.5"
              data-testid="select-whys"
              data-found={whysFound}
            >
              <span className="pill pill-grape py-0.5 text-base whitespace-nowrap lg:text-sm xl:text-base">
                <RubyText text={t("why.label")} />
              </span>
              <span className="text-grape-deep text-base leading-[1.8] font-extrabold whitespace-nowrap lg:text-sm xl:text-base">
                {whysFound === 0 ? (
                  <RubyText text={t("select.whyNone")} />
                ) : (
                  `${whysFound} / ${WHYS.length}`
                )}
              </span>
            </div>
          </div>

          {/* 右側：町の 地図（エリアの タブ ＋ 道の 上の 札）と、選んだ ステージの 行き先チケットカード（1まいだけ） */}
          <div className="pointer-events-none flex flex-col gap-3 lg:min-h-0 [&>*]:pointer-events-auto">
            <TownMap selected={tab} onSelect={pick} rows={townRows} night={night} season={season} />
            <StageTicketCard
              key={String(tab)}
              tab={tab}
              info={card}
              unlocked={!spot.locked}
              onHover={setHoverStart}
            />
          </div>
        </div>
      </div>

      {quizOpen && (
        <div
          className="scrim fade-in fixed inset-0 z-30 grid place-items-center overflow-y-auto p-3"
          data-testid={quizOpen === "weekly" ? "weekly-quiz" : "daily-quiz"}
        >
          <div className="glass-light pop w-full max-w-3xl rounded-[28px] p-5">
            <WordQuiz mode={quizOpen} onClose={() => setQuizOpen(null)} />
          </div>
        </div>
      )}
      {certsOpen && (
        <div
          className="scrim fade-in fixed inset-0 z-30 grid place-items-center overflow-y-auto p-3"
          data-testid="select-certs-panel"
        >
          <div className="glass-light pop soft-scroll text-ink flex max-h-full w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-[28px] p-5">
            <div className="flex justify-end">
              <button
                type="button"
                className="btn btn-ghost min-h-11 px-4"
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
        <div className="scrim fade-in fixed inset-0 z-30 grid place-items-center overflow-y-auto p-3">
          <AvatarEditor mode="free" onDone={() => setAvatarOpen(false)} />
        </div>
      )}
    </main>
  );
}

/** 「押すと 始まる」の 印（カードの 右はしの 丸い ▶）。 */
function GoMark() {
  return (
    <span
      aria-hidden
      className="bg-cocoa-btn grid h-7 w-7 shrink-0 place-items-center rounded-full text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_0_var(--color-cocoa-deep)]"
    >
      <IconPlay className="h-3.5 w-3.5" />
    </span>
  );
}

function RouteStop({ label, color, ring }: { label: string; color: string; ring?: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span
        className="inline-block h-4 w-4 rounded-full border-2 border-white shadow-sm"
        style={{
          backgroundColor: color,
          boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
        }}
      />
      <span className="text-ink text-[15px] leading-[1.5] font-extrabold whitespace-nowrap">
        <RubyText text={label} />
      </span>
    </div>
  );
}

function RouteLine({ color }: { color: string }) {
  return <span className="mt-1.5 h-1 flex-1 rounded-full" style={{ backgroundColor: color }} />;
}

type Stops = readonly { icon: string; key: UiKey }[];

const STAGE2_TESTER_STOPS: Stops = [
  { icon: "💻", key: "s2t.stop1" },
  { icon: "📝", key: "s2t.stop2" },
  { icon: "⏳", key: "s2t.stop3" },
  { icon: "🎤", key: "s2t.stop4" },
];

const STAGE3_STOPS: Stops = [
  { icon: "🏢", key: "s2.stop1" },
  { icon: "🤝", key: "s2.stop2" },
  { icon: "👂", key: "s2.stop3" },
  { icon: "🎤", key: "s2.stop4" },
];

const LUNCH_STOPS: Stops = [
  { icon: "🚪", key: "life.stop1" },
  { icon: "📋", key: "life.stop2" },
  { icon: "🍱", key: "life.stop3" },
  { icon: "💴", key: "life.stop4" },
];

const NOMIKAI_STOPS: Stops = [
  { icon: "🪑", key: "nomikai.stop1" },
  { icon: "🥂", key: "nomikai.stop2" },
  { icon: "🍗", key: "nomikai.stop3" },
  { icon: "👋", key: "nomikai.stop4" },
];
const KONBINI_STOPS: Stops = [
  { icon: "🍙", key: "konbini.stop1" },
  { icon: "🧾", key: "konbini.stop2" },
  { icon: "🪑", key: "konbini.stop3" },
];

const HOME_STOPS: Stops = [
  { icon: "🚉", key: "kaerimichi.stop1" },
  { icon: "🔁", key: "kaerimichi.stop2" },
  { icon: "🌙", key: "kaerimichi.stop3" },
];

const SHOGAI_STOPS: Stops = [
  { icon: "💬", key: "shogai.stop1" },
  { icon: "🔍", key: "shogai.stop2" },
  { icon: "✉️", key: "shogai.stop3" },
];

const NIPPO_STOPS: Stops = [
  { icon: "🕠", key: "nippo.stop1" },
  { icon: "📝", key: "nippo.stop2" },
  { icon: "👋", key: "nippo.stop3" },
];

const REVIEW_STOPS: Stops = [
  { icon: "🔍", key: "review.stop1" },
  { icon: "🔧", key: "review.stop2" },
  { icon: "💬", key: "review.stop3" },
];

const DENWA_STOPS: Stops = [
  { icon: "☎️", key: "denwa.stop1" },
  { icon: "📝", key: "denwa.stop2" },
  { icon: "🙇", key: "denwa.stop3" },
];

const SHITSUMON_STOPS: Stops = [
  { icon: "⛔", key: "shitsumon.stop1" },
  { icon: "💬", key: "shitsumon.stop2" },
  { icon: "🙇", key: "shitsumon.stop3" },
];

const AME_STOPS: Stops = [
  { icon: "☂️", key: "ame.stop1" },
  { icon: "🚉", key: "ame.stop2" },
  { icon: "📱", key: "ame.stop3" },
];

const YAKUSHO_STOPS: Stops = [
  { icon: "🎫", key: "yakusho.stop1" },
  { icon: "📝", key: "yakusho.stop2" },
  { icon: "🪪", key: "yakusho.stop3" },
];

const GINKO_STOPS: Stops = [
  { icon: "🎫", key: "ginko.stop1" },
  { icon: "📝", key: "ginko.stop2" },
  { icon: "🔢", key: "ginko.stop3" },
];

const KUSURI_STOPS: Stops = [
  { icon: "📱", key: "kusuri.stop1" },
  { icon: "🗣️", key: "kusuri.stop2" },
  { icon: "💊", key: "kusuri.stop3" },
];

const SUPER_STOPS: Stops = [
  { icon: "🏷️", key: "supermarket.stop1" },
  { icon: "🥚", key: "supermarket.stop2" },
  { icon: "🧾", key: "supermarket.stop3" },
];

const LUNCH2_STOPS: Stops = [
  { icon: "🍝", key: "life2.stop1" },
  { icon: "👉", key: "life.stop2" },
  { icon: "🍽️", key: "life.stop3" },
  { icon: "💴", key: "life.stop4" },
];

/** カードに 出す ステージの 中身（台本の JSON から 要る 所だけ）。 */
type StageData = {
  title: string;
  subtitle: string;
  chapters: { no: number; title: string }[];
  words: { word: string; en: string }[];
  sections: { id: string; chapter: number; title: string; words?: string[] }[];
};

/** 建物（タブ）ごとの カードの 決まった 所。開いて いるか・クリアしたかは 保存の データから 出す。 */
type CardInfo = {
  /** 保存の データと URL（/stage/<stageId>）の 名前。 */
  stageId: string;
  stage: StageData;
  /** バッジに「ステージ N」の 代わりに 出す 言葉（日本の 生活 など）。 */
  badgeKey?: UiKey;
  /** きょうの 流れ。"route" は ステージ1の 路線（家 → 天王寺 → 本町 → 阿波座）。 */
  stops: Stops | "route";
  /** まだ 開いて いない ときに 出す「先に する こと」。 */
  lockedKey: UiKey;
  /** 右上の ネクマックスの 絵（public/img/nexmax/）。 */
  mascot: string;
  /** 修了証の ボタンを 出すか（ランチの 店は 食べ物ずかんが その 代わり）。 */
  certificate?: boolean;
  /** 上級（自分で 選ぶ。はじめから 選んで よい。docs/design/07 の「初級と上級」・08 §3-1b）。 */
  adv?: { stageId: string; testid: string; leadKey: UiKey };
};

const STAGE_CARDS: Record<StageTab, CardInfo> = {
  1: {
    stageId: "stage1",
    stage: stage1,
    stops: "route",
    lockedKey: "select.locked",
    mascot: "guide.webp",
  },
  // ステージ2（テスター業務。ステージ1を クリアすると 開く）
  2: {
    stageId: "stage2",
    stage: stage2,
    stops: STAGE2_TESTER_STOPS,
    lockedKey: "s2.locked",
    mascot: "build.webp",
  },
  // ステージ3（Aoba ミーティング。ステージ2を クリアすると 開く）
  3: {
    stageId: "stage3",
    stage: stage3,
    stops: STAGE3_STOPS,
    lockedKey: "s3.locked",
    mascot: "hello.webp",
  },
  // 日本の 生活（先輩と ランチ。docs/design/08_ランチと飲み会.md）
  life: {
    stageId: "lunch",
    stage: lunch,
    badgeKey: "select.life",
    stops: LUNCH_STOPS,
    lockedKey: "life.locked",
    mascot: "cheer.webp",
    certificate: false,
    adv: { stageId: "lunch-adv", testid: "lunch-adv-start", leadKey: "life.advLead" },
  },
  // 日本の 生活 2（食品サンプルの 店。docs/design/08_ランチと飲み会.md §2-2）
  life2: {
    stageId: "lunch2",
    stage: lunch2,
    badgeKey: "select.life2",
    stops: LUNCH2_STOPS,
    lockedKey: "life2.locked",
    mascot: "hello.webp",
    certificate: false,
  },
  // はじめての 飲み会（入社の 日の 夜。docs/design/08_ランチと飲み会.md §3）
  nomikai: {
    stageId: "nomikai",
    stage: nomikai,
    badgeKey: "select.nomikai",
    stops: NOMIKAI_STOPS,
    lockedKey: "nomikai.locked",
    mascot: "cheer.webp",
    adv: { stageId: "nomikai-adv", testid: "nomikai-adv-start", leadKey: "nomikai.advLead" },
  },
  // コンビニで 昼ご飯（docs/design/08_ランチと飲み会.md §4）
  konbini: {
    stageId: "konbini",
    stage: konbini,
    badgeKey: "select.konbini",
    stops: KONBINI_STOPS,
    lockedKey: "konbini.locked",
    mascot: "guide.webp",
  },
  // 帰りの 電車（飲み会の あと。docs/design/08_ランチと飲み会.md §3-6）
  kaerimichi: {
    stageId: "kaerimichi",
    stage: kaerimichi,
    badgeKey: "select.kaerimichi",
    stops: HOME_STOPS,
    lockedKey: "kaerimichi.locked",
    mascot: "guide.webp",
  },
  // 夕方の 日報（お先に 失礼します。docs/design/09_チケットと朝礼.md §9）
  nippo: {
    stageId: "nippo",
    stage: nippo,
    badgeKey: "select.nippo",
    stops: NIPPO_STOPS,
    lockedKey: "nippo.locked",
    mascot: "guide.webp",
  },
  // レビューの コメント（自分の プルリクエスト。docs/design/09_チケットと朝礼.md §10）
  review: {
    stageId: "review",
    stage: review,
    badgeKey: "select.review",
    stops: REVIEW_STOPS,
    lockedKey: "review.locked",
    mascot: "guide.webp",
  },
  // 会社の 電話（伝言メモ。docs/design/09_チケットと朝礼.md §11）
  denwa: {
    stageId: "denwa",
    stage: denwa,
    badgeKey: "select.denwa",
    stops: DENWA_STOPS,
    lockedKey: "denwa.locked",
    mascot: "guide.webp",
  },
  // チャットで 質問（開発の 環境の エラー。docs/design/09_チケットと朝礼.md §12）
  shitsumon: {
    stageId: "shitsumon",
    stage: shitsumon,
    badgeKey: "select.shitsumon",
    stops: SHITSUMON_STOPS,
    lockedKey: "shitsumon.locked",
    mascot: "guide.webp",
  },
  // 本番で エラー（障害対応。docs/design/09_チケットと朝礼.md §8）
  shogai: {
    stageId: "shogai",
    stage: shogai,
    badgeKey: "select.shogai",
    stops: SHOGAI_STOPS,
    lockedKey: "shogai.locked",
    mascot: "guide.webp",
  },
  // 雨の 朝（電車が おくれる。docs/design/01_ステージ1.md の「雨の 朝」）
  ame: {
    stageId: "ame",
    stage: ame,
    badgeKey: "select.ame",
    stops: AME_STOPS,
    lockedKey: "ame.locked",
    mascot: "guide.webp",
  },
  // 風邪を ひいた 朝（薬局。docs/design/08_ランチと飲み会.md §5-1）
  kusuri: {
    stageId: "kusuri",
    stage: kusuri,
    badgeKey: "select.kusuri",
    stops: KUSURI_STOPS,
    lockedKey: "kusuri.locked",
    mascot: "guide.webp",
  },
  // 区役所（住所の 届け出。docs/design/08_ランチと飲み会.md §5-2）
  yakusho: {
    stageId: "yakusho",
    stage: yakusho,
    badgeKey: "select.yakusho",
    stops: YAKUSHO_STOPS,
    lockedKey: "yakusho.locked",
    mascot: "guide.webp",
  },
  // 銀行（口座を 作る。docs/design/08_ランチと飲み会.md §5-3）
  ginko: {
    stageId: "ginko",
    stage: ginko,
    badgeKey: "select.ginko",
    stops: GINKO_STOPS,
    lockedKey: "ginko.locked",
    mascot: "guide.webp",
  },
  // 日曜日の スーパー（休みの 日。docs/design/08_ランチと飲み会.md §5）
  supermarket: {
    stageId: "supermarket",
    stage: supermarket,
    badgeKey: "select.supermarket",
    stops: SUPER_STOPS,
    lockedKey: "supermarket.locked",
    mascot: "hello.webp",
  },
};

/**
 * 行き先チケットカード（選んだ ステージの 1まい）。上から、行き先の 札と 様子 → 題 → 説明 → きょうの 流れ → ボタン。
 * lg より 広い 画面では、まん中（題〜流れ）だけが たてに 動き、ボタンは いつも 見える。
 */
function StageTicketCard({
  tab,
  info,
  unlocked,
  onHover,
}: {
  tab: StageTab;
  info: CardInfo;
  unlocked: boolean;
  onHover: (on: boolean) => void;
}) {
  const { stageId, stage, stops, adv } = info;
  const [, navigate] = useLocation();
  const progress = useGame((s) => s.stages[stageId]);
  const resetStage = useGame((s) => s.resetStage);
  const advCleared = useGame((s) => Boolean(adv && s.stages[adv.stageId]?.cleared));
  const [chapters, setChapters] = useState(false);
  const cleared = Boolean(progress?.cleared);
  const resume = progress?.section;
  // 店で 見つけた ことば（07 の D5。3D の 町の 看板と 同じ 数）
  const notes = useGame((s) => s.words);
  const shopWords = shopWordCount(stageId, notes, (id) => Boolean(wordById(id)));
  const go = (section?: string) =>
    navigate(section ? `/stage/${stageId}?from=${section}` : `/stage/${stageId}`);

  // 「場面を 選ぶ」を 開いたら、一覧が 見える 所まで カードの 中を 動かす
  const body = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!chapters || !body.current || !list.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    body.current.scrollTo({ top: list.current.offsetTop - 8, behavior: calm ? "auto" : "smooth" });
  }, [chapters]);

  return (
    <article
      className="glass pop flex flex-col overflow-hidden rounded-[28px] lg:min-h-0"
      data-testid={`stage-card-${tab}`}
      data-locked={!unlocked}
    >
      {/* 上の 帯: 行き先の 札と 様子（チケットの 切り取り線） */}
      <div className="bg-paper-2 border-line flex shrink-0 items-center justify-between gap-2 border-b-2 border-dashed py-1.5 pr-4 pl-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pill pill-teal px-3.5 py-1 text-base">
            {info.badgeKey ? (
              <RubyText text={t(info.badgeKey)} />
            ) : (
              <>
                <RubyText text={t("select.stage")} /> {tab}
              </>
            )}
          </span>
          {cleared && (
            <span className="pill pill-leaf py-1 text-base">
              <IconCheck className="h-4 w-4" />
              <RubyText text={t("select.cleared")} />
            </span>
          )}
          {!unlocked && (
            <span className={`pill py-1 text-base ${LOCK_BG}`}>
              <IconLock className="h-4 w-4" />
              <RubyText text={t("select.lockTag")} />
            </span>
          )}
        </div>
        <img
          src={`${import.meta.env.BASE_URL}img/nexmax/${info.mascot}`}
          alt=""
          className="h-11 w-11 shrink-0 drop-shadow-[0_3px_5px_rgba(92,62,38,0.2)]"
        />
      </div>

      {/* まん中: 題・説明・きょうの 流れ */}
      <div
        ref={body}
        className="soft-scroll text-ink relative flex flex-col gap-3 px-5 pt-3 pb-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {/* まだ 開いて いない ときは、先に する ことを 1つ はっきり 出す */}
        {!unlocked && (
          <p
            className="bg-amber-soft border-amber-btn/50 text-amber-deep flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-lg leading-[1.8] font-extrabold"
            data-testid={`${stageId}-locked-note`}
          >
            <span className="bg-amber-btn grid h-9 w-9 shrink-0 place-items-center rounded-full text-white">
              <IconLock className="h-5 w-5" />
            </span>
            <RubyText text={t(info.lockedKey)} />
          </p>
        )}
        <div>
          <h2 className="text-[26px] leading-[1.6] font-extrabold">
            <RubyText text={stage.title} />
          </h2>
          <p className="text-cocoa text-lg leading-[1.75] font-bold">
            <RubyText text={stage.subtitle} />
          </p>
        </div>

        <div className="cream-box rounded-2xl px-3.5 pt-2 pb-2.5">
          <p className="text-cocoa mb-1.5 text-sm font-extrabold">
            <RubyText text={t(stops === "route" ? "select.routeLabel" : "s2.flowLabel")} />
          </p>
          {stops === "route" ? (
            // ミニ路線バー（家 → 天王寺 → 本町 → 阿波座。線の 色は 本物の 路線の 色）
            <div className="flex items-start justify-between gap-1">
              <RouteStop label={t("select.stopHome")} color="#f09c42" />
              <RouteLine color="#e2c8a0" />
              <RouteStop label={t("select.stopTennoji")} color="#e5171f" />
              <RouteLine color="#e5171f" />
              <RouteStop label={t("select.stopHommachi")} color="#019a66" ring="#e5171f" />
              <RouteLine color="#019a66" />
              <RouteStop label={t("select.stopAwaza")} color="#019a66" />
            </div>
          ) : (
            <div className="flex items-start justify-between gap-1">
              {stops.map((stop, i) => (
                <span key={stop.key} className="contents">
                  {i > 0 && <span className="bg-leaf-btn/35 mt-3.5 h-1 flex-1 rounded-full" />}
                  <span className="flex flex-col items-center gap-1">
                    <span aria-hidden className="text-[28px] leading-none">
                      {stop.icon}
                    </span>
                    <span className="text-ink text-[15px] leading-[1.5] font-extrabold whitespace-nowrap">
                      <RubyText text={t(stop.key)} />
                    </span>
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 学ぶ量の目安と、店で 見つけた ことば */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p
            className="text-cocoa text-base leading-[1.8] font-bold"
            data-testid={`${stageId}-info`}
          >
            <RubyText
              text={t("select.info", {
                scenes: stage.sections.length,
                words: stage.words.length,
              })}
            />
          </p>
          {shopWords.total > 0 && (
            <p
              className="text-amber-deep flex items-center gap-1.5 text-base leading-[1.8] font-extrabold"
              data-testid={`shop-words-${stageId}`}
              data-found={shopWords.found}
              data-total={shopWords.total}
            >
              <span aria-hidden>{shopWords.found >= shopWords.total ? "★" : "🔎"}</span>
              <RubyText text={t("town.cardWords")} />
              <span className="bg-amber-soft border-amber-btn/40 rounded-full border px-2 leading-[1.6]">
                {shopWords.found} / {shopWords.total}
              </span>
            </p>
          )}
        </div>

        {adv && (
          <p className="bg-amber-soft text-amber-deep rounded-2xl px-3.5 py-1.5 text-base leading-[1.8] font-bold">
            <span aria-hidden>🔥 </span>
            <RubyText text={t("select.townAdv")} />
            ：
            <RubyText text={t(adv.leadKey)} />
          </p>
        )}

        {chapters && unlocked && (
          <div ref={list}>
            <SceneList
              stageId={stageId}
              chapters={stage.chapters}
              sections={stage.sections}
              go={(id) => go(id)}
            />
          </div>
        )}
      </div>

      {/* 下: ボタン（いつも 見える。みどりは「はじめる／つづきから」の 1つだけ） */}
      <div className="border-line bg-paper-2 before:from-paper-2 relative flex shrink-0 flex-col gap-2 border-t-2 px-5 pt-3 pb-4 before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:hidden before:h-5 before:bg-linear-to-t before:to-transparent before:content-[''] lg:before:block">
        <div className="flex flex-wrap gap-2">
          {resume && unlocked ? (
            <>
              <button
                type="button"
                className="btn btn-primary min-h-14 min-w-[120px] flex-1 px-4 text-lg"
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
                className="btn btn-ghost min-h-14 px-3 text-[15px]"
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
              className="btn btn-primary min-h-14 min-w-[120px] flex-1 px-4 text-lg"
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
              className="btn btn-ghost min-h-14 px-3 text-[15px]"
              aria-expanded={chapters}
              onClick={() => setChapters(!chapters)}
              data-testid={`${stageId}-chapters`}
            >
              <RubyText text={t("select.chapters")} />
            </button>
          )}
          {cleared && info.certificate !== false && (
            <button
              type="button"
              className="btn btn-teal min-h-14 px-3 text-[15px]"
              onClick={() => navigate(`/certificate/${stageId}`)}
            >
              <RubyText text={t("select.certificate")} />
            </button>
          )}
        </div>
        {/* 上級（自分で 選ぶ。はじめから 選んで よい） */}
        {adv && (
          <button
            type="button"
            className="btn btn-amber min-h-[52px] w-full justify-between px-4 text-lg"
            disabled={!unlocked}
            onClick={() => navigate(`/stage/${adv.stageId}`)}
            data-testid={adv.testid}
          >
            <span className="flex items-center gap-2">
              <span aria-hidden>🔥</span>
              <span>
                <RubyText text={t("life.adv")} />
                {advCleared && " ✓"}
              </span>
            </span>
            <IconPlay className="h-4 w-4" />
          </button>
        )}
      </div>
    </article>
  );
}
