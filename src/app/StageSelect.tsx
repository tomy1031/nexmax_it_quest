import { TownMap } from "@/app/TownMap";
import { currentSeason } from "@/lib/season";
import { shopWordCount } from "@/lib/word-places";
import { wordById } from "@/lib/words";
import { isTownNight, type TownRow } from "@/three/town-layout";
import { useEffect, useState } from "react";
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
import { IconCheck, IconPlay, IconShirt } from "@/ui/icons";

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
  const resetStage = useGame((s) => s.resetStage);
  const [chapters, setChapters] = useState(false);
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
          roof: "#2b3a67",
          wall: "#e3e8f5",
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
          roof: "#3a2a22",
          wall: "#f3d9b0",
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

  const go = (section?: string) =>
    navigate(section ? `/stage/stage1?from=${section}` : "/stage/stage1");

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
            town={{ rows: townRows, selected: tab, onSelect: setTab, night, season }}
          />
        </div>
      )}

      {/* 画面の上のナビゲーションと行き先ボード */}
      <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between overflow-y-auto px-4 py-4 md:px-6 md:py-5">
        {/* 上部バー */}
        <header className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="glass flex items-center gap-2.5 rounded-full px-4 py-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#24b878]" />
              <span className="text-ink text-sm font-extrabold">
                <RubyText text={t("select.plazaBadge")} />
              </span>
            </div>
            <h1 className="text-ink text-2xl font-extrabold drop-shadow-[0_2px_0_rgba(255,255,255,0.95)] md:text-3xl">
              <RubyText text={t("select.title")} />
            </h1>
            {profile.nickname && (
              <span className="rounded-full border-2 border-[#fff8e6] bg-[#5c463a] px-3.5 py-1 text-sm font-extrabold text-white shadow">
                <RubyText text={t("select.player", { name: profile.nickname })} />
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* 修了証の たな（メニューと 同じ もの。07 の E3） */}
            <button
              type="button"
              className="btn btn-sub"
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
              className="btn btn-primary"
              onClick={() => setAvatarOpen(true)}
              data-testid="select-avatar"
            >
              <IconShirt className="h-5 w-5" />
              <RubyText text={t("select.avatar")} />
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate("/")}>
              <RubyText text={t("select.back")} />
            </button>
          </div>
        </header>

        {/* メイン領域：左に 3D アバターとネクマックスのふきだし、右に行き先ボード */}
        <div className="mx-auto my-auto grid w-full max-w-6xl items-end gap-4 py-3 lg:grid-cols-[1fr_minmax(360px,470px)]">
          {/* 左下：ネクマックスとアバターの案内ふきだし（3D キャラを見せるため余白を広く）。
              右の カードが 高くて 画面より 長い ときも、左の 札が 画面の 下に かからない ように 下に はりつける */}
          <div className="pointer-events-auto flex flex-col items-start gap-2 pt-36 lg:sticky lg:bottom-1 lg:pt-0">
            <div className="glass pop max-w-sm rounded-[24px] px-4 py-3">
              <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#235d6e] px-3 py-0.5 text-xs font-extrabold text-white">
                <RubyText text={t("speaker.nexmax")} />
              </div>
              <p className="text-ink text-base font-extrabold">
                <RubyText text={t("select.welcome")} />
              </p>
            </div>
            <button
              type="button"
              className="rounded-full border-2 border-[#fff8e6] bg-[#5c463a]/90 px-3.5 py-1.5 text-xs font-extrabold text-white shadow transition hover:bg-[#6e5648]"
              onClick={triggerReaction}
              data-testid="select-avatar-action"
            >
              <RubyText text={t("select.tapAvatar")} />
            </button>
            {/* 今日の ことば 5問（毎日 すこしずつ。ことばノートの ことばから 出る）と、今週の テスト（7日に 1回） */}
            <div className="flex w-full items-stretch gap-2">
              <button
                type="button"
                className="cream-box pointer-events-auto flex w-full max-w-xs flex-col items-start gap-0.5 rounded-3xl px-4 py-3 text-left disabled:opacity-70"
                disabled={!dailyReady}
                onClick={() => {
                  playSfx("click");
                  setQuizOpen("daily");
                }}
                data-testid="daily-quiz-open"
                data-done={dailyDone ? "1" : "0"}
              >
                <span className="flex items-center gap-2 text-lg font-extrabold">
                  <RubyText text={t("daily.title")} />
                  {dailyDone && <IconCheck className="text-leaf h-5 w-5" />}
                </span>
                <span className="text-cocoa text-sm font-bold">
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
              </button>
              {weeklyShow && (
                <button
                  type="button"
                  className="pop pointer-events-auto flex w-52 shrink-0 flex-col items-start gap-0.5 rounded-3xl border-2 border-[#fff1c9] bg-[#b06d12] px-4 py-3 text-left text-white shadow-lg transition hover:-translate-y-0.5"
                  onClick={() => {
                    playSfx("click");
                    setQuizOpen("weekly");
                  }}
                  data-testid="weekly-quiz-open"
                >
                  <span className="flex items-center gap-1.5 text-lg font-extrabold whitespace-nowrap">
                    <span aria-hidden>🏆</span>
                    <RubyText text={t("weekly.title")} />
                  </span>
                  <span className="text-sm font-bold">
                    <RubyText text={t("weekly.lead", { n: Math.min(WEEKLY_COUNT, wordCount) })} />
                  </span>
                </button>
              )}
            </div>
            {/* 日本の なぜ？の 見つけた 数（07 の A8。メニューを 開かなくても 分かる） */}
            <div
              className="pointer-events-auto flex w-full max-w-xs items-center justify-between gap-2 rounded-3xl border-2 border-[#d9c3f0] bg-[#f6eeff] px-4 py-2 shadow"
              data-testid="select-whys"
              data-found={whysFound}
            >
              <span className="text-ink text-base font-extrabold">
                <RubyText text={t("why.label")} />
              </span>
              <span className="text-base font-extrabold text-[#6b3fa0]">
                {whysFound === 0 ? (
                  <RubyText text={t("select.whyNone")} />
                ) : (
                  `${whysFound} / ${WHYS.length}`
                )}
              </span>
            </div>
          </div>

          {/* 右側：ステージの行き先チケットカード */}
          <div className="pointer-events-auto flex flex-col gap-3">
            {/* 町の 地図（建物を 押して ステージを 選ぶ。カードは 1まいずつ 見せる） */}
            {/* 町の 一覧（3D の 町が 見えにくい 人の ため。押すと 3D の 建物と 同じ 動き） */}
            <TownMap
              selected={tab}
              onSelect={setTab}
              rows={townRows}
              night={night}
              season={season}
            />
            {tab === 1 && (
              <article
                className="glass pop flex flex-col overflow-hidden rounded-[28px]"
                data-testid="stage-card-1"
              >
                {/* チケットヘッダー帯 */}
                <div className="relative flex items-center justify-between overflow-hidden bg-[linear-gradient(135deg,#ffd9e9_0%,#d4f1ff_54%,#d6f5e3_100%)] px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#5c463a] px-3.5 py-1 text-sm font-extrabold text-white shadow">
                      <RubyText text={t("select.stage")} /> 1
                    </span>
                    {cleared && (
                      <span className="flex items-center gap-1 rounded-full bg-[#1f9b6c] px-3 py-1 text-sm font-extrabold text-white shadow">
                        <IconCheck className="h-4 w-4" />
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
                      <RouteStop label={t("select.stopHommachi")} color="#019a66" ring="#e5171f" />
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
                          className="btn btn-primary"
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
                          className="btn btn-ghost"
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
                        className="btn btn-primary"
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
                      className="btn btn-ghost"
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
                  navigate(section ? `/stage/kaerimichi?from=${section}` : "/stage/kaerimichi")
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
                go={(section) => navigate(section ? `/stage/ame?from=${section}` : "/stage/ame")}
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
                  navigate(section ? `/stage/supermarket?from=${section}` : "/stage/supermarket")
                }
              />
            )}

            {/* ステージ3（Aoba ミーティング。ステージ2を クリアすると 開く） */}
            {tab === 3 && (
              <StageTicketCard
                stageNo={3}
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
          </div>
        </div>
      </div>

      {quizOpen && (
        <div
          className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-[#3b2c23]/45 p-3"
          data-testid={quizOpen === "weekly" ? "weekly-quiz" : "daily-quiz"}
        >
          <div className="cream-box w-full max-w-3xl rounded-3xl p-5">
            <WordQuiz mode={quizOpen} onClose={() => setQuizOpen(null)} />
          </div>
        </div>
      )}
      {certsOpen && (
        <div
          className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-[#3b2c23]/45 p-3"
          data-testid="select-certs-panel"
        >
          <div className="glass pop text-ink flex max-h-full w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-[28px] p-5">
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

const STAGE2_TESTER_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "💻", key: "s2t.stop1" },
  { icon: "📝", key: "s2t.stop2" },
  { icon: "⏳", key: "s2t.stop3" },
  { icon: "🎤", key: "s2t.stop4" },
];

const STAGE3_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🏢", key: "s2.stop1" },
  { icon: "🤝", key: "s2.stop2" },
  { icon: "👂", key: "s2.stop3" },
  { icon: "🎤", key: "s2.stop4" },
];

const LUNCH_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🚪", key: "life.stop1" },
  { icon: "📋", key: "life.stop2" },
  { icon: "🍱", key: "life.stop3" },
  { icon: "💴", key: "life.stop4" },
];

const NOMIKAI_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🪑", key: "nomikai.stop1" },
  { icon: "🥂", key: "nomikai.stop2" },
  { icon: "🍗", key: "nomikai.stop3" },
  { icon: "👋", key: "nomikai.stop4" },
];
const KONBINI_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🍙", key: "konbini.stop1" },
  { icon: "🧾", key: "konbini.stop2" },
  { icon: "🪑", key: "konbini.stop3" },
];

const HOME_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🚉", key: "kaerimichi.stop1" },
  { icon: "🔁", key: "kaerimichi.stop2" },
  { icon: "🌙", key: "kaerimichi.stop3" },
];

const SHOGAI_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "💬", key: "shogai.stop1" },
  { icon: "🔍", key: "shogai.stop2" },
  { icon: "✉️", key: "shogai.stop3" },
];

const NIPPO_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🕠", key: "nippo.stop1" },
  { icon: "📝", key: "nippo.stop2" },
  { icon: "👋", key: "nippo.stop3" },
];

const REVIEW_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🔍", key: "review.stop1" },
  { icon: "🔧", key: "review.stop2" },
  { icon: "💬", key: "review.stop3" },
];

const DENWA_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "☎️", key: "denwa.stop1" },
  { icon: "📝", key: "denwa.stop2" },
  { icon: "🙇", key: "denwa.stop3" },
];

const SHITSUMON_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "⛔", key: "shitsumon.stop1" },
  { icon: "💬", key: "shitsumon.stop2" },
  { icon: "🙇", key: "shitsumon.stop3" },
];

const AME_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "☂️", key: "ame.stop1" },
  { icon: "🚉", key: "ame.stop2" },
  { icon: "📱", key: "ame.stop3" },
];

const YAKUSHO_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🎫", key: "yakusho.stop1" },
  { icon: "📝", key: "yakusho.stop2" },
  { icon: "🪪", key: "yakusho.stop3" },
];

const GINKO_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🎫", key: "ginko.stop1" },
  { icon: "📝", key: "ginko.stop2" },
  { icon: "🔢", key: "ginko.stop3" },
];

const KUSURI_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "📱", key: "kusuri.stop1" },
  { icon: "🗣️", key: "kusuri.stop2" },
  { icon: "💊", key: "kusuri.stop3" },
];

const SUPER_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🏷️", key: "supermarket.stop1" },
  { icon: "🥚", key: "supermarket.stop2" },
  { icon: "🧾", key: "supermarket.stop3" },
];

const LUNCH2_STOPS: readonly { icon: string; key: UiKey }[] = [
  { icon: "🍝", key: "life2.stop1" },
  { icon: "👉", key: "life.stop2" },
  { icon: "🍽️", key: "life.stop3" },
  { icon: "💴", key: "life.stop4" },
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
  stops: readonly { icon: string; key: UiKey }[];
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
      className={`glass pop flex flex-col overflow-hidden rounded-[28px] ${unlocked ? "" : "opacity-95"}`}
      data-testid={`stage-card-${stageNo}`}
      data-locked={!unlocked}
    >
      <div
        className={`relative flex items-center justify-between overflow-hidden px-5 py-3 ${headerBg}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3.5 py-1 text-sm font-extrabold text-white shadow ${badgeBg}`}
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
            <span className="flex items-center gap-1 rounded-full bg-[#1f9b6c] px-3 py-1 text-sm font-extrabold text-white shadow">
              <IconCheck className="h-4 w-4" />
              <RubyText text={t("select.cleared")} />
            </span>
          )}
          {!unlocked && (
            <span className="rounded-full bg-[#6b5344] px-3 py-1 text-sm font-extrabold text-white shadow">
              🔒 <RubyText text={t(lockedKey)} />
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
        <div className="cream-box rounded-2xl px-3.5 py-2">
          <p className="text-cocoa mb-1 text-xs font-extrabold">
            <RubyText text={t("s2.flowLabel")} />
          </p>
          <div className="flex items-center justify-between gap-1 text-xs font-extrabold">
            {stops.map((stop, i) => (
              <span key={stop.key} className="contents">
                {i > 0 && <RouteLine color="#9fd3b6" />}
                <span className="flex flex-col items-center gap-0.5">
                  <span className="text-lg leading-none">{stop.icon}</span>
                  <span className="text-ink whitespace-nowrap">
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
            <span aria-hidden>{shopWords.found >= shopWords.total ? "★" : "🔎"}</span>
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
                className="btn btn-primary"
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
                className="btn btn-ghost"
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
              className="btn btn-primary disabled:opacity-60"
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
              className="btn btn-ghost"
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
