import { isOptionalStageExperience } from "@/lib/stage-experiences";
import { TownMap } from "@/app/TownMap";
import { currentSeason } from "@/lib/season";
import { shopWordCount } from "@/lib/word-places";
import { wordById } from "@/lib/words";
import { areaProgress, isAreasNight, type AreaTheme, type TownArea } from "@/three/town-layout";
import {
  areaOfTab,
  areasOf,
  classOpenAreas,
  initialAreaOf,
  initialTabOf,
  lockedTextOf,
  stageStates,
  type StageTab,
} from "@/app/stage-order";
import { dayClockOfArea, stepMarks } from "@/app/day-clock";
import { useStageOrder } from "@/app/use-stage-order";
import { fetchOpenUntil, useAppSettings } from "@/lib/app-settings";
import { DayClock } from "@/ui/DayClock";
import { AdvancedStageCard } from "@/app/AdvancedStageCard";
import { StagePlayControls } from "@/app/StagePlayControls";
import { nextRequiredStage } from "@/app/stage-next";
import { lockExempt } from "@/stages/lock-gate";
import { sectionTitle } from "@/app/admin/stages";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import stage1 from "@content/stages/stage1.json";
import stage2 from "@content/stages/stage2.json";
import irai from "@content/stages/irai.json";
import ticket from "@content/stages/ticket.json";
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
import hyakkin from "@content/stages/hyakkin.json";
import hanko from "@content/stages/hanko.json";
import gomi from "@content/stages/gomi.json";
import kobe from "@content/stages/kobe.json";
import kyoto from "@content/stages/kyoto.json";
import nara from "@content/stages/nara.json";
import hanami from "@content/stages/hanami.json";
import matsuri from "@content/stages/matsuri.json";
import bonenkai from "@content/stages/bonenkai.json";
import hatsumode from "@content/stages/hatsumode.json";
import skillsheet from "@content/stages/skillsheet.json";
import hajimete from "@content/stages/hajimete.json";
import shiyosho from "@content/stages/shiyosho.json";
import shokudo from "@content/stages/shokudo.json";
import card from "@content/stages/card.json";
import kisha from "@content/stages/kisha.json";
import bosai from "@content/stages/bosai.json";
import taifu from "@content/stages/taifu.json";
import shucho from "@content/stages/shucho.json";
import nenmatsu from "@content/stages/nenmatsu.json";
import yubin from "@content/stages/yubin.json";
import ems from "@content/stages/ems.json";
import kyuryo from "@content/stages/kyuryo.json";
import keihi from "@content/stages/keihi.json";
import kenshin from "@content/stages/kenshin.json";
import heya from "@content/stages/heya.json";
import kintai from "@content/stages/kintai.json";
import horenso from "@content/stages/horenso.json";
import yukyu from "@content/stages/yukyu.json";
import ame from "@content/stages/ame.json";
import shogai from "@content/stages/shogai.json";
import nippo from "@content/stages/nippo.json";
import review from "@content/stages/review.json";
import denwa from "@content/stages/denwa.json";
import shitsumon from "@content/stages/shitsumon.json";
import mail from "@content/stages/mail.json";
import aobaSeiri from "@content/stages/aoba-seiri.json";
import aobaMiseru from "@content/stages/aoba-miseru.json";
import aobaUchiawase from "@content/stages/aoba-uchiawase.json";
import aobaKokai from "@content/stages/aoba-kokai.json";
import ticket2 from "@content/stages/ticket2.json";
import mittsu from "@content/stages/mittsu.json";
import sekkei from "@content/stages/sekkei.json";
import testStage from "@content/stages/test.json";
import mitsumoriStage from "@content/stages/mitsumori.json";
import youkenStage from "@content/stages/youken.json";
import security from "@content/stages/security.json";
import security2 from "@content/stages/security2.json";
import kaerimichi from "@content/stages/kaerimichi.json";
import idoShiru from "@content/stages/ido-shiru.json";
import idoChosa from "@content/stages/ido-chosa.json";
import idoKikaku from "@content/stages/ido-kikaku.json";
import idoCompe from "@content/stages/ido-compe.json";
import idoRelease from "@content/stages/ido-release.json";
import { useAuth } from "@/lib/auth";
import { isDevTools } from "@/lib/env";
import { playSfx } from "@/lib/audio";
import { renamedSection } from "@/lib/section-splits";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { QUIZ_MIN, WEEKLY_COUNT, dateKey, retryFor, weeklyDue } from "@/lib/word-quiz";
import type { ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import { useProgress } from "@react-three/drei";
import { LoadingStrip } from "@/ui/LoadingMeter";
import { MARKS } from "@/three/planet/marks";
import { OsakaPlanetScene } from "@/three/OsakaPlanetScene";
import { StageAvatarOverlay } from "@/three/StageAvatarOverlay";
import { SceneList } from "@/app/SceneList";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { WordQuiz, type QuizMode } from "@/ui/hud/WordQuiz";
import { ListenShortcut } from "@/ui/ListenShortcut";
import { WordSetShortcut } from "@/ui/WordSetShortcut";
import { CertShelf } from "@/ui/hud/Menu";
import { WHYS } from "@/lib/whys";
import { EmojiPic } from "@/ui/EmojiPic";
import { OwnFace } from "@/ui/avatar/OwnFace";
import { GameIcon } from "@/ui/GameIcon";
import { IconPlay } from "@/ui/icons";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { StarRating } from "@/ui/StarRating";
import { NippoResume } from "@/ui/nippo/NippoNote";

const BASE = import.meta.env.BASE_URL;
const REACTIONS: ChibiMotion[] = ["wave", "cheer", "twirl"];
const StageReviewContext = createContext<{
  reviewFor: string | null;
  setReviewFor: (stageId: string | null) => void;
}>({ reviewFor: null, setReviewFor: () => undefined });

/**
 * ステージ選択の背景画像（エリア別。今後の構成変更時も差し替えやすい 1か所管理）。
 */
const AREA_BG_IMG: Record<AreaTheme, string> = {
  join: "img/ui/bg-area-onboarding.webp",
  tickets: "img/ui/bg-area-work.webp",
  protect: "img/ui/bg-area-team.webp",
  request: "img/ui/bg-area-request.webp",
  ses: "img/ui/bg-area-ses.webp",
  aoba: "img/ui/bg-area-aoba.webp",
  deliver: "img/ui/bg-area-deliver.webp",
  ido: "img/ui/bg-area-ido.webp",
  marine: "img/ui/bg-area-work.webp",
  town1: "img/ui/bg-area-life.webp",
  town2: "img/ui/bg-area-kurashi.webp",
  // 町の 生活3（奈良・神戸・給料明細…。春）は、専用の 絵が できるまで 町の 生活1と 同じ 絵
  town3: "img/ui/bg-area-life.webp",
  // 秋の 町の 絵（台風・年末調整など、秋から 冬の ステージ）
  town4: "img/ui/bg-area-town3.webp",
  // 季節の 行事。専用の 絵が できるまで 町の 生活の 絵
  town5: "img/ui/bg-area-kurashi.webp",
};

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
  seiri: "yen",
  miseru: "chat",
  uchiawase: "speak",
  kokai: "laptop",
  ticket2: "ticket",
  mittsu: "hourglass",
  sekkei: "laptop",
  test: "memo",
  youken: "mail",
  mitsumori: "yen",
  ame: "umbrella",
  3: "office",
  shogai: "magnifier",
  life2: "pasta",
  konbini: "onigiri",
  supermarket: "tag",
  kusuri: "medicine",
  byoin: "ear",
  heya: "tag",
  keihi: "yen",
  kenshin: "medicine",
  yakusho: "idcard",
  ginko: "yen",
  hyakkin: "tag",
  hanko: "idcard",
  gomi: "clock",
  yubin: "receipt",
  ems: "mail",
  bosai: "smartphone",
  taifu: "ooame",
  shucho: "kaban",
  nenmatsu: "zeikin",
  security: "pin",
  security2: "chat",
  irai: "menu",
  ticket: "magnifier",
  kintai: "clock",
  horenso: "speak",
  yukyu: "wave",
  kyuryo: "yen",
  kyoto: "ticket",
  nara: "ticket",
  hanami: "ticket",
  matsuri: "ticket",
  bonenkai: "toast",
  hatsumode: "bow",
  kobe: "ticket",
  skillsheet: "handshake",
  "ido-shiru": "ticket",
  hajimete: "idcard",
  "ido-chosa": "magnifier",
  shiyosho: "memo",
  shokudo: "karaage",
  card: "idcard",
  kisha: "memo",
  "ido-kikaku": "memo",
  "ido-compe": "speak",
  "ido-release": "phone",
};

/** ステージ数ごとの 曲がり道ノード座標（%）。左下の 3D アバターと重ならない 芝生エリアに 配置。 */
function stagePathCoords(count: number): { x: number; y: number }[] {
  const presets: Record<number, { x: number; y: number }[]> = {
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

/**
 * エリア選択（ぐるぐる回せる 3D「バーチャル空間 Osaka」球体マップ）→
 * ステージ選択（nanobanana イラスト背景 ＋ 3D アバター ＋ ステージ道 ＋ 右の詳細カード）。
 */
// 一覧と地球儀は同じ印。鍵のエリアでも詳細は見られ、開く条件は各ステージで伝える。
function AreaMark({
  area,
  at = "-top-1 -left-1",
}: {
  area: TownArea<StageTab>;
  /** 印を 置く 角（Tailwind の 位置）。 */
  at?: string;
}) {
  const mark = area.spots.some((s) => s.isNew && !s.cleared)
    ? "star"
    : area.spots.every((s) => s.cleared)
      ? "check"
      : area.spots.every((s) => s.locked)
        ? "lock"
        : null;
  if (!mark) return null;
  const label =
    mark === "star"
      ? t("select.nextTitle")
      : mark === "check"
        ? t("select.cleared")
        : t("select.locked");
  return (
    <span
      className={`pointer-events-none absolute ${at} grid size-5 place-items-center rounded-full bg-white shadow-sm`}
      data-status={mark}
    >
      <GameIcon name={mark} className="size-4" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** 両方の ステージ選択で、押せない 理由と 今日の 記録を 同じように 出す。 */
function DailyQuizShortcut({
  wide,
  ready,
  done,
  streak,
  retry,
  onOpen,
}: {
  wide?: boolean;
  ready: boolean;
  done: boolean;
  streak?: number;
  retry: boolean;
  onOpen: () => void;
}) {
  const statusId = useId();
  const status = !ready
    ? t("quiz.need")
    : done && streak !== undefined
      ? t("daily.streak", { n: streak })
      : null;
  return (
    <div className="flex max-w-full min-w-0 flex-col items-start gap-1">
      <button
        type="button"
        className={`${CHIP} text-left transition enabled:hover:-translate-y-0.5`}
        disabled={!ready}
        onClick={onOpen}
        aria-describedby={status ? statusId : undefined}
        data-testid="daily-quiz-open"
        data-done={done ? "1" : "0"}
      >
        <GameIcon name="quiz" className="size-6 shrink-0" />
        {/* まだ 押せない ときは 字を うすく する（ボタンごと 透かすと、うしろの 地球儀と 重なって 読めない） */}
        <span
          className={`text-xs font-extrabold ${ready ? "text-ink" : "text-[#75685c]"} ${wide ? "sm:text-sm" : ""}`}
        >
          <RubyText text={t("daily.title")} />
        </span>
        {retry && !done && (
          <span className="tag tag-teal px-2 text-[10px]">
            <RubyText text={t("daily.retry")} />
          </span>
        )}
        {done && <GameIcon name="check" className="size-4 shrink-0" />}
      </button>
      {status && (
        <span
          id={statusId}
          className="text-ink max-w-full rounded-full bg-[#fffaeb]/95 px-3 pt-1.5 pb-0.5 text-xs leading-relaxed font-bold"
          data-testid="daily-quiz-status"
        >
          <RubyText text={status} />
        </span>
      )}
    </div>
  );
}

/** 背景を共有するタブでは待ち直さない。絵やアバターの到着が遅くても操作は続けられる。 */
function AreaBackdrop({ src, night }: { src: string; night: boolean }) {
  const [ready, setReady] = useState(false);
  const { active, progress } = useProgress();
  return (
    <>
      <img
        src={`${BASE}${src}`}
        alt=""
        onLoad={() => setReady(true)}
        onError={() => setReady(true)}
        className={`h-full w-full object-cover transition-all duration-500 ${
          night ? "brightness-60 saturate-85" : ""
        }`}
        data-testid="area-bg-image"
      />
      {(!ready || active) && <LoadingStrip progress={active ? progress : undefined} />}
    </>
  );
}

export function StageSelect() {
  const [reviewFor, setReviewFor] = useState<string | null>(null);
  return (
    <StageReviewContext.Provider value={{ reviewFor, setReviewFor }}>
      <StageSelectView />
    </StageReviewContext.Provider>
  );
}

function StageSelectView() {
  const [, navigate] = useLocation();
  const progress = useGame((s) => s.stages.stage1);
  const avatar = useGame((s) => s.avatar);
  const profile = useGame((s) => s.profile);
  const { reviewFor, setReviewFor } = useContext(StageReviewContext);
  const reviewFromPlanet = useRef(false);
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
  // テストで まちがえた ことばが 今日の 5問に 先に 出る（札に 一言 出す）
  const retryToday = useGame((s) => retryFor(s.retry, today).length > 0);
  const [reactionIdx, setReactionIdx] = useState(0);
  const [motion, setMotion] = useState<ChibiMotion>("wave");
  const [hoverStart, setHoverStart] = useState(false);
  const cleared = Boolean(progress?.cleared);
  const search = useSearch();
  // 管理者（DB の profiles.is_admin）は、全部の ステージを はじめから 開ける（tomy さん 2026-12-09）
  const isAdmin = useAuth((s) => s.isAdmin);
  const unlockParam = isAdmin || (isDevTools && new URLSearchParams(search).get("unlock") === "1");
  // 開く 条件・次に 遊ぶ ステージ（docs/design/12_1日目の流れ.md §2。画面に よらない 計算は stage-order.ts）
  const savedStages = useGame((s) => s.stages);
  // 台本を 作り直して 場面の id が 変わった ステージは、「つづきから」の 場所を 今の id に 直す
  useEffect(() => {
    for (const [id, s] of Object.entries(savedStages)) {
      if (!s?.section) continue;
      const now = renamedSection(id, s.section);
      if (now !== s.section) useGame.getState().setSection(id, now);
    }
  }, [savedStages]);
  // 先生が 授業で 開いた エリア（「今日は ここまで」と 同じ 設定。画面を 開く たびに 読み直す）
  const openUntil = useAppSettings((s) => s.openUntil);
  useEffect(() => {
    void fetchOpenUntil();
  }, []);
  const classOpen = useMemo(() => classOpenAreas(openUntil), [openUntil]);
  // 先生が 管理者の 画面で 決めた 並び（隠した ステージは 出さない。05_先生の画面.md §15）
  const order = useStageOrder();
  const areas = useMemo(() => areasOf(order), [order]);
  const states = stageStates(savedStages, unlockParam, classOpen, order);
  const isOpen = (tab: StageTab) => states.find((s) => s.node.tab === tab)?.open ?? false;
  const stage2Open = isOpen(2);
  const securityOpen = isOpen("security");
  const security2Open = isOpen("security2");
  const iraiOpen = isOpen("irai");
  const ticketOpen = isOpen("ticket");
  const ticket2Open = isOpen("ticket2");
  const mittsuOpen = isOpen("mittsu");
  const kintaiOpen = isOpen("kintai");
  const horensoOpen = isOpen("horenso");
  const yukyuOpen = isOpen("yukyu");
  const stage3Open = isOpen(3);
  const shogaiOpen = isOpen("shogai");
  const nippoOpen = isOpen("nippo");
  const reviewOpen = isOpen("review");
  const skillOpen = isOpen("skillsheet");
  const idoShiruOpen = isOpen("ido-shiru");
  const hajimeteOpen = isOpen("hajimete");
  const idoChosaOpen = isOpen("ido-chosa");
  const shiyoshoOpen = isOpen("shiyosho");
  const shokudoOpen = isOpen("shokudo");
  const cardOpen = isOpen("card");
  const kishaOpen = isOpen("kisha");
  const idoKikakuOpen = isOpen("ido-kikaku");
  const idoCompeOpen = isOpen("ido-compe");
  const idoReleaseOpen = isOpen("ido-release");
  const denwaOpen = isOpen("denwa");
  const shitsumonOpen = isOpen("shitsumon");
  const mailOpen = isOpen("mail");
  const seiriOpen = isOpen("seiri");
  const miseruOpen = isOpen("miseru");
  const uchiawaseOpen = isOpen("uchiawase");
  const kokaiOpen = isOpen("kokai");
  const sekkeiOpen = isOpen("sekkei");
  const testOpen = isOpen("test");
  const youkenOpen = isOpen("youken");
  const mitsumoriOpen = isOpen("mitsumori");
  const lunchOpen = isOpen("life");
  const lunch2Open = isOpen("life2");
  const nomikaiOpen = isOpen("nomikai");
  const konbiniOpen = isOpen("konbini");
  const superOpen = isOpen("supermarket");
  const kusuriOpen = isOpen("kusuri");
  const byoinOpen = isOpen("byoin");
  const heyaOpen = isOpen("heya");
  const keihiOpen = isOpen("keihi");
  const kenshinOpen = isOpen("kenshin");
  const yakushoOpen = isOpen("yakusho");
  const ginkoOpen = isOpen("ginko");
  const hyakkinOpen = isOpen("hyakkin");
  const hankoOpen = isOpen("hanko");
  const gomiOpen = isOpen("gomi");
  const kyotoOpen = isOpen("kyoto");
  const naraOpen = isOpen("nara");
  const hanamiOpen = isOpen("hanami");
  const matsuriOpen = isOpen("matsuri");
  const bonenkaiOpen = isOpen("bonenkai");
  const hatsumodeOpen = isOpen("hatsumode");
  const kobeOpen = isOpen("kobe");
  const bosaiOpen = isOpen("bosai");
  const taifuOpen = isOpen("taifu");
  const shuchoOpen = isOpen("shucho");
  const nenmatsuOpen = isOpen("nenmatsu");
  const yubinOpen = isOpen("yubin");
  const emsOpen = isOpen("ems");
  const kyuryoOpen = isOpen("kyuryo");
  const ameOpen = isOpen("ame");
  const homeOpen = isOpen("kaerimichi");
  // 上級は きほんを クリアすると 開く。前に 上級を 始めた 人は、そのまま 続けられる
  const advOpen = (basic: string, adv: string) => {
    const a = savedStages[adv];
    return unlockParam || Boolean(savedStages[basic]?.cleared || a?.section || a?.cleared);
  };
  const advCleared = Boolean(savedStages["lunch-adv"]?.cleared);
  const nomikaiAdvCleared = Boolean(savedStages["nomikai-adv"]?.cleared);
  const denwaAdvCleared = Boolean(savedStages["denwa-adv"]?.cleared);
  const shitsumonAdvCleared = Boolean(savedStages["shitsumon-adv"]?.cleared);
  const stage3AdvCleared = Boolean(savedStages["stage3-adv"]?.cleared);

  const searchParams = useMemo(() => new URLSearchParams(search), [search]);
  const areaQuery = searchParams.get("area") as AreaTheme | null;
  // URL の ?area= で 開ける エリア
  const validArea = areaQuery && areas.some((a) => a.id === areaQuery) ? areaQuery : null;
  const startInArea = Boolean(validArea) || searchParams.get("view") === "area";
  const [view, setView] = useState<"planet" | "area">(() => (startInArea ? "area" : "planet"));
  // はじめは 始めて いる いちばん 後ろの エリアと、その エリアで 次に 遊ぶ ステージを 開く（?area= が あれば その エリア）
  const [activeArea, setActiveArea] = useState<AreaTheme>(() => validArea ?? initialAreaOf(states));
  const [tab, setTab] = useState<StageTab>(() =>
    initialTabOf(states, validArea ?? initialAreaOf(states)),
  );
  // 先生の 設定が あとから 届いて、選んで いた ステージが 隠れた・ほかの エリアへ 動いた とき
  if (!states.some((s) => s.node.tab === tab && s.node.area === activeArea)) {
    const area = areas.some((a) => a.id === activeArea) ? activeArea : initialAreaOf(states);
    if (area !== activeArea) setActiveArea(area);
    setTab(initialTabOf(states, area));
  }
  const [pickedArea, setPickedArea] = useState<AreaTheme | null>(null);
  const [focusedArea, setFocusedArea] = useState<AreaTheme | null>(null);
  const [enteringArea, setEnteringArea] = useState<AreaTheme | null>(null);
  const pinElsRef = useRef<Partial<Record<AreaTheme, HTMLButtonElement | null>>>({});
  const libraryPinRef = useRef<HTMLButtonElement | null>(null);
  const markElsRef = useRef<Partial<Record<string, HTMLElement | null>>>({});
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

  // 町の エリアと 建物（並び・開く 条件は src/app/stage-order.ts の データ 1か所）
  const townAreas: TownArea<StageTab>[] = areas.map((area) => ({
    ...area,
    spots: states
      .filter((s) => s.node.area === area.id)
      .map((s) => ({
        id: s.node.tab,
        order: s.order,
        kind: s.node.kind,
        label: t(s.node.labelKey),
        icon: s.node.icon,
        roof: s.node.roof,
        wall: s.node.wall,
        cleared: s.cleared,
        ...(s.cleared ? { stars: savedStages[s.node.save]?.stars ?? 5 } : {}),
        locked: !s.open,
        // 「次は これ」の 印は 1つだけ（§7）
        isNew: s.next,
        ...(s.node.words ? { words: shopWords(s.node.save) } : {}),
        ...(s.node.adv ? { adv: { cleared: Boolean(savedStages[s.node.adv]?.cleared) } } : {}),
        ...(s.node.lanterns ? { lanterns: true } : {}),
      })),
  }));

  const allSpots = townAreas.flatMap((a) => a.spots);
  const totalCleared = allSpots.filter((s) => s.cleared).length;
  const totalStages = allSpots.length;
  const nextTask = nextRequiredStage(savedStages, openUntil, {
    unlockAll: unlockParam,
    sectionExempt: lockExempt(),
  });
  const reviewTask = [...states]
    .reverse()
    .find(
      (state) =>
        state.open &&
        state.started &&
        state.node.road === "work" &&
        !isOptionalStageExperience(state.node.save),
    );
  const selectedArea = enteringArea ?? pickedArea ?? focusedArea ?? activeArea;

  const selectStage = (id: StageTab, review = false) => {
    playSfx("click");
    reviewFromPlanet.current = review;
    setReviewFor(
      review ? (states.find((state) => state.node.tab === id)?.node.save ?? null) : null,
    );
    setTab(id);
    setActiveArea(areaOfTab(id, order));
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

  // 選んで いる エリアの タブを 横の 帯の 見える 所へ（8つの エリアでも、はじめに 開く 後ろの エリアが 見える）
  const areaTabRefs = useRef<Partial<Record<AreaTheme, HTMLButtonElement | null>>>({});
  useEffect(() => {
    if (view !== "area") return;
    const el = areaTabRefs.current[activeArea];
    const nav = el?.parentElement;
    if (!el || !nav) return;
    const left = el.offsetLeft - nav.offsetLeft;
    if (left < nav.scrollLeft || left + el.offsetWidth > nav.scrollLeft + nav.clientWidth)
      nav.scrollTo({
        left: Math.max(0, left - 8),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }, [activeArea, view]);

  // 今の エリアの 日の 時計（無い エリアでは 出さない）
  const activeDay = dayClockOfArea(activeArea, order);

  const selectArea = (areaId: AreaTheme) => {
    playSfx("click");
    applyAreaSelection(areaId);
  };

  /** 惑星マップからエリアを選んだときのズームイン遷移。 */
  const enterAreaFromPlanet = (areaId: AreaTheme) => {
    if (enteringArea) return;
    playSfx("ok");
    setPickedArea(null);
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

  /**
   * 惑星マップでのエリアクリック（2段階）:
   * 1回目クリックでそのエリアに回転して吹き出しを表示し、再度クリックでエリア画面へ遷移する。
   */
  const handlePlanetAreaClick = (areaId: AreaTheme) => {
    if (enteringArea) return;
    if (pickedArea === areaId) {
      enterAreaFromPlanet(areaId);
      return;
    }
    playSfx("click");
    setPickedArea(areaId);
    setFocusedArea(areaId);
  };

  const season = currentSeason();
  const night = isAreasNight(townAreas);
  const currentAreaObj = townAreas.find((a) => a.id === activeArea) ?? townAreas[0]!;
  const currentAreaProg = areaProgress(currentAreaObj);
  const pathPoints = stagePathCoords(currentAreaObj.spots.length);

  // テスト用ハンドル（全ステージ・表示中エリアの 状態を確認）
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

  const openLibrary = () => {
    playSfx("click");
    navigate("/library?from=/stages");
  };
  /** 右上共通のトップメニュー（ライブラリ・修了証・アバターづくり・タイトルへ） */
  // data-pin-avoid: 地球儀の 札が この 下に 入らない ように、よける 所の 印
  const topMenuButtons = (
    <div data-pin-avoid className="flex flex-wrap items-center gap-2">
      <button type="button" className={TOP_MENU} onClick={openLibrary} data-testid="select-library">
        <GameIcon name="library" className="h-5 w-5 translate-y-[1px]" />
        <RubyText text={t("library.entry")} />
      </button>
      <button
        type="button"
        className={TOP_MENU}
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
        className="btn btn-sky px-4 pt-2.5 pb-1.5 text-sm leading-snug"
        onClick={() => setAvatarOpen(true)}
        data-testid="select-avatar"
      >
        <OwnFace />
        <RubyText text={t("select.avatar")} />
      </button>
      <button type="button" className={TOP_MENU} onClick={() => navigate("/")}>
        <GameIcon name="home" className="h-5 w-5 translate-y-[1px]" />
        <RubyText text={t("select.back")} />
      </button>
    </div>
  );

  useEffect(() => {
    if (view !== "area" || !reviewFromPlanet.current) return;
    reviewFromPlanet.current = false;
    const frame = window.requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>('[data-testid="scene-list"] button')?.focus(),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [view, reviewFor]);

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
          {/* 14 エリアが 720px の 高さに 入る ように、数字（0/4）と 同じ ことを 言う 棒（route-bar）は 出さない。つぎに 進む エリア（data-next）だけ ほかの 行の 2つ分 */}
          <style>{`
            .osaka-route { border: 4px solid #fff; border-radius: 28px; padding: 8px;
              background: #fffaebf2; box-shadow: 0 8px 26px #12364c2e; }
            .osaka-route { overscroll-behavior:contain; scrollbar-width:thin; }
            .osaka-route [data-current="true"], .osaka-pins [data-current="true"] {
              box-shadow: 0 0 0 2px #fff,0 0 0 4px #0b6771,0 6px 10px #12364c28;
            }
            .osaka-route button { min-width:0; border-radius: 18px; }
            .osaka-route button:focus-visible { outline:3px solid #184985; outline-offset:1px; }
            @media (min-width: 1120px) and (min-height: 650px) {
              .osaka-globe { right: 318px; }
              .osaka-route { position:absolute; right:20px; top:70px; bottom:6px;
                width:300px; grid-template-columns:1fr; grid-auto-rows:minmax(39px,1fr); overflow-y:auto;
                padding:6px 8px; gap:2px; }
              .osaka-route button { padding: 0 10px; gap: 10px; }
              .osaka-route .route-bar { display:none; }
              .osaka-route button > img { width: min(5.2vh,46px); height: min(5.2vh,46px); }
              .osaka-route button[data-next="true"] { grid-row: span 2; }
              .osaka-route button[data-next="true"] > img { width: min(11vh,92px); height: min(11vh,92px); }
              .osaka-route button[data-next="true"] .route-title { font-size: 18px; }
              .osaka-route button[data-next="true"] .route-description { font-size: 14px; }
              .osaka-route .route-title { font-size: 14px; }
              .osaka-route .route-description { font-size: 12px; }
              .osaka-guide { padding-right: 318px; }
              .osaka-drag { margin-left: 0; }
            }
            @media (max-height: 649px), (max-width: 1119px) {
              .osaka-globe { top: 12%; bottom: 27%; }
              .osaka-drag { margin-left: 0; }
              .osaka-route { gap:4px; padding:5px; max-height:32vh; overflow:auto; }
              .osaka-route button { padding:4px 6px; gap:4px; }
              .osaka-route button > img { width:32px; height:32px; }
              .osaka-route button { min-height:54px; }
              .osaka-route .route-description { line-height:1.6; }
              .osaka-pins button { font-size:11px; padding:3px 6px; }
              .osaka-pins button > img { width:20px;height:20px; }
              .osaka-guide { row-gap:4px; }
              .osaka-guide > div { gap:4px; }
              .osaka-guide button { padding-inline:8px; }
            }
            @media (max-width:1119px) and (min-width:930px) {
              .osaka-heading button { padding-inline:8px;font-size:12px; }
              .osaka-heading > div { gap:4px; }
              .osaka-heading > div:first-child > * { padding-inline:7px;font-size:11px; }
            }
            /* In portrait, reserve a row for the canvas between the HUD and dock. */
            @media (max-width:560px) and (orientation:portrait) {
              [data-testid="osaka-planet-screen"] { display:grid; grid-template-columns:minmax(0,1fr);
                grid-template-rows:auto auto minmax(140px,1fr) auto; row-gap:5px; padding:8px 10px; }
              .osaka-hud { display:contents; }
              .osaka-heading { grid-row:1;grid-column:1;z-index:20;gap:5px; }
              .osaka-heading > div:first-child { gap:4px; }
              .osaka-heading > div:first-child > * { padding:4px 7px;font-size:10px; }
              .osaka-heading h1, .osaka-heading [data-testid="select-progress"] span { font-size:11px; }
              .osaka-heading > div:last-child { width:100%;display:grid;
                grid-template-columns:repeat(2,minmax(0,1fr));gap:4px; }
              .osaka-heading button { display:flex;justify-content:center;font-size:11px; min-height:36px;
                padding:3px 4px; gap:5px; }
              .osaka-heading button svg { width:16px;height:16px; }
              .osaka-drag { grid-row:2;grid-column:1;z-index:20;width:100%;
                align-items:stretch;gap:4px;margin:0; }
              .osaka-drag > * { min-width:0; }
              .osaka-next-task { width:100%; padding:6px 8px; gap:6px; }
              .osaka-next-task > span:first-of-type { font-size:12px; }
              .osaka-task-extras { gap:4px; }
              .osaka-task-extras > * { font-size:10px;gap:4px;padding:4px 6px; }
              .osaka-task-extras svg { width:14px;height:14px; }
              .osaka-task-extras .osaka-drag-hint { font-size:10px; }
              .osaka-globe { position:relative; inset:auto; grid-row:3;grid-column:1; min-width:0;
                margin-inline:-5px; align-self:stretch; }
              .osaka-footer { grid-row:4;grid-column:1;z-index:20;margin-top:0;gap:5px; }
              .osaka-guide > div { width:100%;column-gap:4px;row-gap:3px; }
              .osaka-guide .osaka-welcome { height:44px;padding:0 4px;gap:3px;border-width:2px; }
              .osaka-guide .osaka-welcome > span { position:absolute;width:1px;height:1px;padding:0;
                overflow:hidden; clip:rect(0,0,0,0);white-space:nowrap; }
              .osaka-guide .osaka-welcome > img { width:36px;height:36px;margin-top:-6px; }
              .osaka-guide [data-testid="select-whys"] { padding:3px 6px; gap:2px; }
              .osaka-guide [data-testid="select-whys"] span { font-size:10px; }
              /* Keep the three shortcuts on one row so the globe keeps its height. */
              .osaka-guide [data-testid="wset-open"], .osaka-guide [data-testid="listen-open"] {
                padding:4px 7px;gap:2px;min-height:36px; }
              .osaka-guide [data-testid="wset-open"] span, .osaka-guide [data-testid="listen-open"] span {
                font-size:11px; }
              .osaka-guide [data-testid="wset-open"] img, .osaka-guide [data-testid="listen-open"] img {
                width:16px;height:16px; }
              .osaka-guide [data-testid="select-whys"] img { display:none; }
              .osaka-guide [data-testid="daily-quiz-status"] { padding:1px 4px;font-size:10px; }
              .osaka-route { max-height:25dvh; gap:3px; border-radius:18px; }
              .osaka-route button { border-radius:13px;min-height:47px;gap:3px; }
              .osaka-route button > img { width:24px;height:24px; }
            }
          `}</style>
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{
              backgroundImage: night
                ? "radial-gradient(ellipse at 35% 42%, #445a99, #101b40)"
                : `linear-gradient(180deg,#0479bd28,transparent 52%,#fff4df52),url(${BASE}img/ui/bg-sky-clouds.webp)`,
            }}
          />
          {/* 3D 球体背景（アバターづくり中は一時非表示） */}
          {!avatarOpen && (
            <div className="osaka-globe absolute inset-0">
              <OsakaPlanetScene
                areas={townAreas}
                hoveredArea={null}
                focusedArea={focusedArea}
                enteringArea={enteringArea}
                night={night}
                season={season}
                onSelectArea={handlePlanetAreaClick}
                onHoverArea={() => undefined}
                pinElsRef={pinElsRef}
                libraryPinRef={libraryPinRef}
                markElsRef={markElsRef}
                onSelectLibrary={openLibrary}
              >
                <div className="osaka-pins pointer-events-none absolute inset-0 z-10 overflow-hidden">
                  {/* 名所の 名前（正面に 来た 物だけ。知らない 物の 名前と 意味が わかる ように、英語を 添える） */}
                  {MARKS.map(({ id }) => (
                    <span
                      key={id}
                      ref={(el) => {
                        markElsRef.current[id] = el;
                      }}
                      data-testid={`planet-mark-${id}`}
                      aria-hidden="true"
                      style={{ opacity: 0 }}
                      className="osaka-mark pointer-events-none absolute top-0 left-0 z-[5] flex flex-col items-center rounded-xl bg-[#143c4c] px-2 pt-1.5 pb-1 whitespace-nowrap text-white shadow-[0_3px_8px_#10385866] transition-opacity duration-200"
                    >
                      <span className="text-[11px] leading-snug font-extrabold">
                        <RubyText text={t(`planet.mark.${id}`)} />
                      </span>
                      <span className="text-[10px] leading-tight font-bold">
                        {t(`planet.markEn.${id}`)}
                      </span>
                      <span
                        aria-hidden
                        className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-[#143c4c]"
                      />
                    </span>
                  ))}
                  {/* 図書館の 建物の 札（押すと ライブラリ。キーボードでは 上の「ライブラリ」） */}
                  <button
                    ref={libraryPinRef}
                    type="button"
                    onClick={openLibrary}
                    data-testid="planet-library"
                    aria-hidden="true"
                    tabIndex={-1}
                    style={{ opacity: 0, pointerEvents: "none" }}
                    className="absolute top-0 left-0 flex items-center gap-1 rounded-full border-[3px] border-white bg-[#27517b] px-2.5 pt-1.5 pb-0.5 text-xs font-black whitespace-nowrap text-white shadow-[0_4px_0_#19537240,0_7px_14px_#10385836]"
                  >
                    <RubyText text={t("library.entry")} />
                    <span
                      aria-hidden
                      className="absolute -bottom-2 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-[#27517b]"
                    />
                  </button>
                  {townAreas.map((area) => {
                    const next = area.spots.some((spot) => spot.isNew && !spot.cleared);
                    const isPicked = pickedArea === area.id;
                    const isCurrent = selectedArea === area.id;
                    return (
                      <button
                        key={area.id}
                        ref={(el) => {
                          pinElsRef.current[area.id] = el;
                        }}
                        type="button"
                        onClick={() => handlePlanetAreaClick(area.id)}
                        data-testid={`planet-area-${area.id}`}
                        data-current={isCurrent}
                        data-picked={isPicked}
                        aria-hidden="true"
                        tabIndex={-1}
                        style={{ opacity: 0, pointerEvents: "none" }}
                        className={`absolute top-0 left-0 flex items-center gap-1.5 rounded-full border-[3px] bg-white px-2.5 py-1 text-xs font-black whitespace-nowrap shadow-[0_4px_0_#19537240,0_7px_14px_#10385836] ${
                          isPicked
                            ? "border-[#07696e] text-[#164c54]"
                            : next || isCurrent
                              ? "border-[#ffca47] text-[#164c54]"
                              : "border-white text-[#275065]"
                        }`}
                      >
                        <AreaMark area={area} />
                        <img src={`${BASE}${area.iconImg}`} alt="" className="h-7 w-7 shrink-0" />
                        <span className="flex flex-col items-start leading-tight">
                          <span>
                            <RubyText text={t(area.badgeKey)} />
                          </span>
                          {isPicked && (
                            <span className="text-[11px] font-bold text-[#405a66]">
                              <RubyText text={t(area.subKey)} />
                            </span>
                          )}
                        </span>
                        {isPicked && (
                          <span
                            className="ml-1 rounded-full bg-[#07696e] px-2 pt-1 pb-0.5 text-[11px] font-extrabold text-white"
                            data-testid={`planet-area-enter-${area.id}`}
                          >
                            <RubyText text={t("select.enterArea")} /> ▶
                          </span>
                        )}
                        <span
                          aria-hidden
                          className="absolute -bottom-2 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-white"
                        />
                      </button>
                    );
                  })}
                </div>
              </OsakaPlanetScene>
            </div>
          )}

          {enteringArea && <LoadingStrip />}
          {/* ズームイン時のやさしい光フラッシュ */}
          {enteringArea && (
            <div className="pointer-events-none absolute inset-0 z-20 animate-pulse bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.68)_0%,rgba(255,255,255,0)_72%)]" />
          )}

          {/* 惑星画面の 上下 HUD */}
          <div className="osaka-hud pointer-events-none relative z-20 flex h-full flex-col justify-between px-4 py-3.5 md:px-6">
            {/* 上部ヘッダー（1280px で 1 行にすっきり収まるレイアウト） */}
            <header className="osaka-heading pointer-events-auto mx-auto flex w-full max-w-[1260px] flex-wrap items-center justify-between gap-2">
              <div data-pin-avoid className="flex flex-wrap items-center gap-1.5">
                <div className="flex h-11 items-center gap-1.5 rounded-full border-[3px] border-white bg-[var(--c-teal)] px-4 pt-1.5 text-white shadow-[var(--lift-s)]">
                  <h1 className="text-base leading-snug font-black">
                    <RubyText text={t("select.osakaWorld")} />
                  </h1>
                </div>
                {profile.nickname && (
                  <span
                    title={profile.nickname}
                    className="text-ink flex h-11 max-w-[13ch] items-center truncate rounded-full bg-[#fffaeb]/95 px-3.5 pt-0.5 text-sm font-extrabold shadow-[var(--lift-s)]"
                  >
                    <RubyText text={t("select.player", { name: profile.nickname })} />
                  </span>
                )}
                <div
                  className="flex h-11 items-center gap-1.5 rounded-full bg-[#fffaeb]/95 px-3.5 pt-1 shadow-[var(--lift-s)]"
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

            {/* 仕事へ 進む ボタンと、日報・復習は 別の 行に する。 */}
            <div className="osaka-drag mx-auto mt-1.5 flex max-w-[min(100%,460px)] flex-col items-start gap-2">
              {nextTask && (
                <button
                  type="button"
                  data-testid="next-stage-shortcut"
                  data-pin-avoid
                  data-stage={nextTask.stageId}
                  data-section={nextTask.sectionId}
                  className="osaka-next-task sticky-note text-ink pointer-events-auto flex min-h-14 min-w-0 items-center gap-3 px-4 pt-3 pb-2.5 text-left text-lg font-black transition hover:scale-[1.02] focus-visible:outline-4 focus-visible:outline-[#184985]"
                  onClick={() => {
                    playSfx("click");
                    navigate(nextTask.href);
                  }}
                >
                  <GameIcon name="star" className="size-9 shrink-0" />
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 leading-relaxed">
                    <span className="text-xs text-[#72501d]">
                      <RubyText text={t("select.nextItTask")} />
                    </span>
                    <RubyText text={t(nextTask.titleKey)} />
                    {nextTask.sectionId && (
                      <span className="text-[11px] text-[#72501d]" data-testid="next-stage-section">
                        <RubyText text={sectionTitle(nextTask.stageId, nextTask.sectionId)} />
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--c-green)] px-4 pt-2.5 pb-1.5 text-base leading-snug text-white shadow-[0_3px_0_var(--c-green-deep)]">
                    <RubyText text={t(nextTask.sectionId ? "select.continue" : "select.start")} />
                    <IconPlay className="h-3.5 w-3.5" />
                  </span>
                </button>
              )}
              <div
                data-pin-avoid
                className="osaka-task-extras flex min-w-0 flex-wrap items-center gap-2"
              >
                <NippoResume />
                {reviewTask && (
                  <button
                    type="button"
                    className="btn btn-sub pointer-events-auto min-h-11 px-3 py-1 text-xs"
                    data-testid="next-stage-review"
                    onClick={() => selectStage(reviewTask.node.tab, true)}
                  >
                    <RubyText text={t("select.chapters")} />
                  </button>
                )}
                <div className="osaka-drag-hint text-ink pointer-events-auto flex items-center gap-2 rounded-full bg-[#fffaeb]/95 px-3.5 pt-2.5 pb-1.5 text-xs leading-snug font-extrabold shadow-[var(--lift-s)]">
                  <EmojiPic ch="🌏" className="-mt-0.5 text-lg" />
                  <RubyText text={t("select.planetDrag")} />
                </div>
              </div>
            </div>

            {/* 下部：エリアのクイックドック ＋ 今日の5問・なぜ？ */}
            <div className="osaka-footer mx-auto mt-auto flex w-full max-w-[1260px] flex-col gap-2">
              <div className="osaka-guide flex flex-wrap items-end justify-between gap-2">
                {/* 左下：ネクマックスの案内 ＋ 今日の5問・なぜ？ */}
                <div
                  data-pin-avoid
                  className="pointer-events-auto flex flex-wrap items-center gap-2"
                >
                  <div className="osaka-welcome flex h-14 items-center gap-2 rounded-full border-4 border-white bg-[#fffaeb] px-3 shadow-[var(--lift-s)]">
                    <img
                      src={`${BASE}img/nexmax/guide.webp`}
                      alt=""
                      className="-mt-5 h-14 w-14 shrink-0 drop-shadow"
                    />
                    <span className="text-ink pt-1.5 text-sm leading-snug font-extrabold sm:text-base">
                      <RubyText text={t("select.planetSub")} />
                    </span>
                    <SpeakButton
                      text={t("select.planetSub")}
                      who="nexmax"
                      variant="icon"
                      testid="select-welcome-speak"
                    />
                  </div>
                  <DailyQuizShortcut
                    wide
                    ready={dailyReady}
                    done={dailyDone}
                    streak={daily?.streak}
                    retry={retryToday}
                    onOpen={() => {
                      playSfx("click");
                      setQuizOpen("daily");
                    }}
                  />
                  <WordSetShortcut wide />
                  <ListenShortcut wide />
                  {weeklyShow && (
                    <button
                      type="button"
                      className="btn btn-gold px-4 pt-2.5 pb-1.5 text-sm leading-snug"
                      onClick={() => {
                        playSfx("click");
                        setQuizOpen("weekly");
                      }}
                      data-testid="weekly-quiz-open"
                    >
                      <GameIcon name="trophy" className="h-4 w-4 translate-y-[1px]" />
                      <RubyText text={t("weekly.title")} />
                      {/* 問題の 数（weekly.lead の %n%） */}
                      <span
                        className="rounded-full bg-[#5c463a] px-1.5 py-0.5 text-[10px] leading-none font-black text-white"
                        title={t("weekly.lead", { n: Math.min(WEEKLY_COUNT, wordCount) })}
                      >
                        {Math.min(WEEKLY_COUNT, wordCount)}
                      </span>
                    </button>
                  )}
                  <div className={`${CHIP} pr-4`} data-testid="select-whys" data-found={whysFound}>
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

              {/* エリアのクイック選択バー（広い画面は右側、狭い画面は下。1回目クリックで地球が回転＆吹き出し表示、再度クリックでズームイン） */}
              <nav
                aria-label={t("select.areaNav")}
                data-pin-avoid
                className="osaka-route pointer-events-auto grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {townAreas.map((area) => {
                  const prog = areaProgress(area);
                  const active = selectedArea === area.id;
                  const picked = pickedArea === area.id;
                  // 次に 遊ぶ ステージが ある エリアに 水色の 印（1つだけ）
                  const hasNext = area.spots.some((s) => s.isNew && !s.cleared);
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => handlePlanetAreaClick(area.id)}
                      data-current={active}
                      data-picked={picked}
                      aria-current={active ? "location" : undefined}
                      data-next={hasNext}
                      data-testid={`area-tab-${area.id}`}
                      className={`relative flex items-center gap-2.5 px-3 py-2 text-left transition ${
                        active
                          ? "bg-[var(--c-teal)] text-white"
                          : hasNext
                            ? "text-ink bg-[#fff0bd]"
                            : "text-ink bg-white/85 hover:bg-[#dff5f1]"
                      }`}
                    >
                      <img
                        src={`${BASE}${area.iconImg}`}
                        alt=""
                        className="h-11 w-11 shrink-0 drop-shadow-[0_2px_4px_rgba(74,52,38,0.18)]"
                      />
                      <AreaMark area={area} />
                      <span className="flex min-w-0 flex-1 flex-col leading-tight">
                        <span className="route-title flex items-center gap-1.5 text-xs font-black">
                          <RubyText text={t(area.badgeKey)} />
                          <span
                            className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${active ? "bg-white/20 text-white" : "bg-[var(--paper-2)] text-[#5b4335]"}`}
                          >
                            {prog.done}/{prog.total}
                          </span>
                        </span>
                        <span
                          className={`route-description text-[11px] leading-[1.6] font-bold ${active ? "text-white" : "text-cocoa"}`}
                        >
                          <RubyText text={t(area.subKey)} />
                        </span>
                        <span aria-hidden className="route-bar mt-1 flex h-1 gap-0.5">
                          {area.spots.map((spot, index) => (
                            <span
                              key={index}
                              className={`flex-1 rounded-full ${spot.cleared ? "bg-[#56d4a1]" : spot.isNew ? "bg-[#f5ae26]" : active ? "bg-white/30" : "bg-[#deeaec]"}`}
                            />
                          ))}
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

      <style>{`
      [data-testid="stage-select-screen"] button:focus-visible {outline:3px solid #123b6c; outline-offset:2px;box-shadow:0 0 0 6px #fff;}
      @media(min-width:930px) and (max-width:1199px), (min-width:930px) and (max-height:690px) {
        .stage-board { grid-template-columns:minmax(0,1fr) minmax(350px,38%); }
        .stage-board .stage-route { min-height:355px; }
        .stage-board .stage-player {transform:scale(.74); transform-origin:left bottom;}
        .stage-board .stage-node {width:50px;height:50px;}
        .stage-board .stage-node > img:first-child {width:36px; height:36px;}
        .stage-board .stage-label {padding-inline:6px;font-size:11px;}
        .stage-heading button {font-size:12px;padding-inline:8px;}
        .stage-heading > div {gap:4px;}
        .stage-board article > div {padding-block:8px;}
      }
      @media(prefers-reduced-motion: reduce){
        [data-testid="stage-select-screen"] *,[data-testid="osaka-planet-screen"] * { animation:none!important; transition:none!important; }
      }
      `}</style>
      {/* ═══ STEP 2: ステージ選択画面（nanobanana 背景画像 ＋ 3D アバター ＋ ステージ道 ＋ 右の詳細カード） ═══ */}
      {view === "area" && (
        <>
          {/* nanobanana 生成の エリア別イラスト背景（今後の構成変更時も差し替え可能） */}
          <div className="absolute inset-0">
            <AreaBackdrop
              key={AREA_BG_IMG[activeArea]}
              src={AREA_BG_IMG[activeArea]}
              night={night}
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
              <header className="stage-heading pointer-events-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sub px-4 pt-2.5 pb-1.5 text-sm leading-snug"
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

                  {/* 全ステージ一覧ドロワー開閉 */}
                  <button
                    type="button"
                    className="btn btn-sub px-4 pt-2.5 pb-1.5 text-sm leading-snug"
                    onClick={() => {
                      playSfx("click");
                      setListOpen((v) => !v);
                    }}
                    data-testid="toggle-all-list"
                  >
                    <GameIcon name="flag" className="h-4 w-4 translate-y-[1px]" />
                    <RubyText text={t(listOpen ? "select.closeAllList" : "select.openAllList")} />
                  </button>

                  <div
                    className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#fffaeb]/95 px-3.5 pt-1 shadow-[var(--lift-s)]"
                    data-testid="select-progress"
                  >
                    <GameIcon name="flag" className="h-4 w-4 translate-y-[1px]" />
                    <span className="text-leaf text-xs font-black">
                      <RubyText
                        text={t("select.progressCount", { done: totalCleared, total: totalStages })}
                      />
                    </span>
                  </div>
                </div>

                {topMenuButtons}
              </header>

              {/*
                エリアの 札（別の エリアへ 1回で 移る）。選んで いない 札は のこりの はばを 同じ 大きさで 分け合い、
                エリアが 増えて せまく なると 絵を 省いて 名前と 数だけに する（1280 の はばに 14こまで 入る）。
                それより せまい 画面では 横に 動かせて、選んだ 札は 見える 所に 入る。
              */}
              <nav
                aria-label={t("select.areaNav")}
                className="pretty-scroll pointer-events-auto flex min-w-0 items-stretch gap-1.5 overflow-x-auto px-1 pt-1 pb-1"
              >
                {townAreas.map((area) => {
                  const on = area.id === activeArea;
                  const prog = areaProgress(area);
                  // 次に 遊ぶ ステージが ある エリアに 水色の 印（1つだけ）
                  const hasNext = area.spots.some((s) => s.isNew && !s.cleared);
                  return (
                    <button
                      key={area.id}
                      type="button"
                      aria-pressed={on}
                      ref={(el) => {
                        areaTabRefs.current[area.id] = el;
                      }}
                      onClick={() => selectArea(area.id)}
                      data-testid={`area-tab-${area.id}`}
                      data-next={hasNext}
                      title={t(area.subKey)}
                      className={`relative flex min-h-11 items-center justify-center rounded-full pt-1.5 pb-1 text-left text-xs font-extrabold shadow-[var(--lift-s)] transition ${
                        on ? "shrink-0 gap-1.5 px-3" : "@container min-w-[4.25rem] flex-1 px-1"
                      } ${
                        on
                          ? "border-[3px] border-white bg-[var(--c-teal)] text-white"
                          : hasNext
                            ? "text-ink bg-[#ffeeb0] hover:-translate-y-0.5"
                            : "text-ink bg-[#fffaeb]/95 hover:-translate-y-0.5"
                      }`}
                    >
                      <img
                        src={`${BASE}${area.iconImg}`}
                        alt=""
                        className={`shrink-0 ${on ? "h-7 w-7" : "mr-1 hidden h-6 w-6 @min-[5.1rem]:block"}`}
                      />
                      {/* 選んで いない 札の 印は 左下（せまい 札でも 名前の 字に 重ならない） */}
                      <AreaMark area={area} at={on ? "-top-1 -left-1" : "bottom-0 left-0.5"} />
                      <span
                        className={`flex leading-tight ${on ? "items-center gap-1.5" : "flex-col items-end gap-0.5"}`}
                      >
                        <span className="whitespace-nowrap">
                          <RubyText text={t(area.badgeKey)} />
                        </span>
                        {/* 選んだ 札にだけ エリアの 名前（入社の 日 など）を 出す */}
                        {on && (
                          <span className="whitespace-nowrap">
                            <RubyText text={t(area.subKey)} />
                          </span>
                        )}
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-black ${
                            on ? "bg-white/25 text-white" : "text-cocoa bg-[#f3e4c5]"
                          }`}
                        >
                          {prog.done}/{prog.total}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </nav>
              {/* 1日の 時計（今の エリアが 1日目などの 日に 入る とき。押すと その ステージを 選ぶ。12 §7-2） */}
              {activeDay && (
                <div
                  className="glass pop pointer-events-auto w-full max-w-[560px] rounded-[22px] px-3 py-1"
                  key={activeDay.id}
                >
                  <DayClock
                    day={activeDay}
                    marks={stepMarks(activeDay, savedStages)}
                    selected={order.find((n) => n.tab === tab)?.save}
                    onPick={(step) => selectStage(step.node.tab)}
                    testid="select-day-clock"
                  />
                </div>
              )}
            </div>

            {/* メイン：左〜中央「ステージ道マップ＋3D アバター」、右「ステージ詳細カード（＋一覧）」 */}
            <div className="stage-board mx-auto grid w-full max-w-[1260px] flex-1 items-end gap-3 pt-1 lg:grid-cols-[1fr_minmax(380px,430px)]">
              {/* 左〜中央：イラスト背景上の ステージ道 ＋ 3D アバター ＋ 下部進み具合 */}
              <div
                className="stage-route relative flex h-full min-h-[430px] flex-col justify-end lg:sticky lg:top-0 lg:self-start"
                // 右の カードが 長くて 画面が 動く ときも、道と アバターは 見える 高さに おさめる
                style={{ maxHeight: `calc(100dvh - ${activeDay ? 13.5 : 8.75}rem)` }}
              >
                {/* 曲がり道 SVG（点線パス）＋ ステージノード */}
                <div
                  className="pointer-events-none absolute inset-0 bottom-20"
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
                        {/* 小道（ふち・砂の 色・まん中の 点線） */}
                        {(
                          [
                            ["rgba(255,255,255,0.92)", 34, undefined],
                            ["#f6dfb2", 24, undefined],
                            ["#ffffff", 4, "1 14"],
                          ] as const
                        ).map(([stroke, width, dash]) => (
                          <path
                            key={width}
                            d={smoothPath(pathPoints)}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={width}
                            strokeDasharray={dash}
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                          />
                        ))}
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
                        onKeyDown={(event) => {
                          const n = currentAreaObj.spots.length;
                          const key = event.key;
                          const index =
                            key === "Home"
                              ? 0
                              : key === "End"
                                ? n - 1
                                : key === "ArrowLeft" || key === "ArrowUp"
                                  ? (idx + n - 1) % n
                                  : key === "ArrowRight" || key === "ArrowDown"
                                    ? (idx + 1) % n
                                    : null;
                          if (index === null) return;
                          event.preventDefault();
                          const spot = currentAreaObj.spots[index];
                          if (spot) {
                            selectStage(spot.id);
                            event.currentTarget.parentElement
                              ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                              [index]?.focus();
                          }
                        }}
                        style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                        className={`group pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-transform duration-150 ${
                          on ? "z-20 scale-108" : "z-10 hover:scale-105"
                        }`}
                      >
                        {/* 選択中のステージの光の輪 */}
                        {on && (
                          <span
                            aria-hidden
                            className="pointer-events-none absolute -top-2.5 h-24 w-24 rounded-full bg-[#ffe46b]/55 blur-[5px]"
                          />
                        )}

                        {/* 丸いステージアイコンバッジ */}
                        <span
                          className={`stage-node relative grid h-[4.75rem] w-[4.75rem] place-items-center rounded-full border-[5px] shadow-[0_5px_0_rgba(110,84,58,0.28),0_12px_18px_rgba(74,52,38,0.22)] transition ${
                            on
                              ? "border-[#ffcf4a] bg-[#fff6d2]"
                              : s.cleared
                                ? "border-[#58c997] bg-[#e9faf1]"
                                : s.locked
                                  ? "border-white bg-[#efe6d6]"
                                  : "border-white bg-[#fffaeb]"
                          }`}
                        >
                          <img
                            src={`${BASE}img/ui/flow/${flowImg}.webp`}
                            alt=""
                            className={`h-12 w-12 object-contain ${s.locked ? "opacity-80" : ""}`}
                          />
                          {/* 状態バッジ（クリア✓・ロック🔒・NEW★） */}
                          {s.cleared && (
                            <GameIcon
                              name="check"
                              className="pointer-events-none absolute -top-1.5 -right-2 h-8 w-8"
                            />
                          )}
                          {!s.cleared && s.locked && (
                            <GameIcon
                              name="lock"
                              className="pointer-events-none absolute -top-1 -right-1.5 h-7 w-7"
                            />
                          )}
                          {s.isNew && !s.cleared && (
                            <GameIcon
                              name="star"
                              className="pointer-events-none absolute -top-1.5 -right-2 h-8 w-8"
                            />
                          )}
                        </span>

                        {/* ステージ名ピル（ふりがなつき） */}
                        <span
                          className={`stage-label relative mt-1.5 flex items-center gap-1 rounded-full px-3.5 pt-2.5 pb-1 text-sm leading-snug font-extrabold whitespace-nowrap shadow-[var(--lift-s)] ${
                            on ? "bg-[var(--c-teal)] text-white" : "text-ink bg-[#fffaeb]"
                          }`}
                        >
                          <RubyText text={s.label} />
                        </span>

                        {/* クリア時の 星評価（1〜5） */}
                        {s.cleared && (
                          <span className="mt-1 rounded-full bg-[#fffaeb] px-2 py-0.5 shadow-[var(--lift-s)]">
                            <StarRating
                              stars={s.stars ?? 5}
                              size="xs"
                              testid={`stage-stars-${s.id}`}
                            />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* 左下前景の 3D アバター ＋ ネクマックス（透過 3D キャンバス ＋ 金の台座） */}
                {!avatarOpen && (
                  <div className="stage-player pointer-events-none absolute bottom-[7.25rem] left-1 z-20 flex flex-col items-center">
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
                      className="btn btn-sub pointer-events-auto -mt-1 px-3 pt-2 pb-1 text-xs leading-snug"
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
                    className="flex h-11 items-center gap-2.5 rounded-full bg-[#fffaeb]/95 px-4 pt-1 shadow-[var(--lift-s)]"
                    data-testid="area-progress"
                  >
                    <span className="text-ink text-xs font-extrabold">
                      <RubyText
                        text={t("select.areaProgress", { area: t(currentAreaObj.badgeKey) })}
                      />
                    </span>
                    <div className="h-3 w-20 overflow-hidden rounded-full bg-[#eadfc8]" aria-hidden>
                      <div
                        className="h-full rounded-full bg-[var(--c-green)] transition-[width]"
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

                  <DailyQuizShortcut
                    ready={dailyReady}
                    done={dailyDone}
                    streak={daily?.streak}
                    retry={retryToday}
                    onOpen={() => {
                      playSfx("click");
                      setQuizOpen("daily");
                    }}
                  />

                  <WordSetShortcut />
                  <ListenShortcut />

                  {weeklyShow && (
                    <button
                      type="button"
                      className="btn btn-gold px-4 pt-2.5 pb-1.5 text-sm leading-snug"
                      onClick={() => {
                        playSfx("click");
                        setQuizOpen("weekly");
                      }}
                      data-testid="weekly-quiz-open"
                    >
                      <GameIcon name="trophy" className="h-4 w-4 translate-y-[1px]" />
                      <RubyText text={t("weekly.title")} />
                      {/* 問題の 数（weekly.lead の %n%） */}
                      <span
                        className="rounded-full bg-[#5c463a] px-1.5 py-0.5 text-[10px] leading-none font-black text-white"
                        title={t("weekly.lead", { n: Math.min(WEEKLY_COUNT, wordCount) })}
                      >
                        {Math.min(WEEKLY_COUNT, wordCount)}
                      </span>
                    </button>
                  )}

                  <div className={`${CHIP} pr-4`} data-testid="select-whys" data-found={whysFound}>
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
                      className="game-card pop flex flex-col overflow-hidden rounded-[var(--r-card)]"
                      data-testid="stage-card-1"
                    >
                      {/* チケットヘッダー帯 */}
                      <div className="relative flex min-h-24 items-center justify-between gap-1 overflow-hidden bg-[linear-gradient(115deg,#d3f6e9,#d6effb)] py-2 pr-3 pl-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-[1.4rem] bg-[#11666b] px-4 pt-2.5 pb-1.5 text-sm leading-snug font-extrabold text-white">
                            <RubyText text={t("cert.stage")} />
                          </span>
                          {cleared && (
                            <span className="flex items-center gap-1 rounded-full bg-[#1f9b6c] px-3 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow">
                              <GameIcon name="check" className="h-4 w-4 translate-y-[1px]" />
                              <RubyText text={t("select.cleared")} />
                            </span>
                          )}
                        </div>
                        <StagePhotos sections={stage1.sections} mascot="guide.webp" />
                      </div>

                      <div className="text-ink flex flex-1 flex-col gap-2 px-5 pt-3 pb-3">
                        <div>
                          <h2 className="text-xl leading-relaxed font-black text-balance">
                            <RubyText text={stage1.title} />
                          </h2>
                          <p className="text-ink/85 text-sm font-bold">
                            <RubyText text={stage1.subtitle} />
                          </p>
                        </div>

                        <StagePlayControls stageId="stage1" onPlay={go} onHover={setHoverStart}>
                          <button
                            type="button"
                            className="btn btn-sub min-h-11"
                            onClick={() => setReviewFor(reviewFor === "stage1" ? null : "stage1")}
                            aria-expanded={reviewFor === "stage1"}
                            data-testid="stage1-chapters"
                          >
                            <RubyText text={t("select.chapters")} />
                          </button>
                          {cleared && (
                            <button
                              type="button"
                              className="btn btn-sky min-h-11"
                              onClick={() => navigate("/certificate/stage1")}
                            >
                              <RubyText text={t("select.certificate")} />
                            </button>
                          )}
                        </StagePlayControls>

                        {/* ミニ路線バー（家 → 天王寺 → 本町 → 阿波座） */}
                        <div className="rounded-[var(--r-box)] bg-[var(--paper-2)] px-4 pt-3 pb-2">
                          <p className="text-cocoa mb-2 text-sm font-extrabold">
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

                        {reviewFor === "stage1" && (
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

                  {/* 先輩の 依頼（1日目の 午後。docs/design/12_1日目の流れ.md §5-3） */}
                  {tab === "irai" && (
                    <StageTicketCard
                      stageNo="irai"
                      badgeKey="select.irai"
                      stageId="irai"
                      stage={irai}
                      stops={IRAI_STOPS}
                      mascot="listen.webp"
                      headerBg="bg-[linear-gradient(135deg,#dce8f6_0%,#eef4fb_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f5f8f]"
                      unlocked={iraiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/irai?from=${section}` : "/stage/irai")
                      }
                    />
                  )}

                  {/* はじめての チケット（2週目の 月曜日と 水曜日。docs/design/20_はじめてのチケット.md） */}
                  {tab === "ticket" && (
                    <StageTicketCard
                      stageNo="ticket"
                      badgeKey="select.ticket"
                      stageId="ticket"
                      stage={ticket}
                      stops={TICKET_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dce8f6_0%,#eef4fb_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f5f8f]"
                      unlocked={ticketOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ticket?from=${section}` : "/stage/ticket")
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

                  {/* ランチの 上級（きほんを クリアすると 開く。管理者は 全解放） */}
                  {tab === "life" && (
                    <AdvancedStageCard
                      id="lunch-adv"
                      unlocked={advOpen("lunch", "lunch-adv")}
                      cleared={advCleared}
                      stars={savedStages["lunch-adv"]?.stars}
                    />
                  )}

                  {/* 日本の 生活 2（食品サンプルの 店。docs/design/08_ランチと飲み会.md §2-2） */}
                  {tab === "life2" && (
                    <StageTicketCard
                      stageNo="life2"
                      badgeKey="select.life2"
                      stageId="lunch2"
                      stage={lunch2}
                      stops={LUNCH2_STOPS}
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

                  {/* 飲み会の 上級（きほんを クリアすると 開く。管理者は 全解放） */}
                  {tab === "nomikai" && (
                    <AdvancedStageCard
                      id="nomikai-adv"
                      unlocked={advOpen("nomikai", "nomikai-adv")}
                      cleared={nomikaiAdvCleared}
                      stars={savedStages["nomikai-adv"]?.stars}
                    />
                  )}

                  {/* コンビニで 昼ご飯（docs/design/08_ランチと飲み会.md §4） */}
                  {tab === "konbini" && (
                    <StageTicketCard
                      stageNo="konbini"
                      badgeKey="select.konbini"
                      stageId="konbini"
                      stage={konbini}
                      stops={KONBINI_STOPS}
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

                  {/* 勤怠と 退勤（1日目の 夕方。docs/design/12_1日目の流れ.md §5-4） */}
                  {tab === "kintai" && (
                    <StageTicketCard
                      stageNo="kintai"
                      badgeKey="select.kintai"
                      stageId="kintai"
                      stage={kintai}
                      stops={KINTAI_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe6cc_0%,#fff6ea_55%,#e3ecfb_100%)]"
                      badgeBg="bg-[#1d3557]"
                      unlocked={kintaiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kintai?from=${section}` : "/stage/kintai")
                      }
                    />
                  )}

                  {/* 3つの 伝え方（第4週の 金曜の レクチャー。docs/design/19_案件の構成.md §5） */}
                  {tab === "horenso" && (
                    <StageTicketCard
                      stageNo="horenso"
                      badgeKey="select.horenso"
                      stageId="horenso"
                      stage={horenso}
                      stops={HORENSO_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dce8f6_0%,#eef2f8_55%,#fff1e2_100%)]"
                      badgeBg="bg-[#1d3557]"
                      unlocked={horensoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/horenso?from=${section}` : "/stage/horenso")
                      }
                    />
                  )}

                  {/* 有給休暇（2日目以降。docs/design/12_1日目の流れ.md §6 の 11） */}
                  {tab === "yukyu" && (
                    <StageTicketCard
                      stageNo="yukyu"
                      badgeKey="select.yukyu"
                      stageId="yukyu"
                      stage={yukyu}
                      stops={YUKYU_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dff3ea_0%,#f4fbf6_55%,#fff1e2_100%)]"
                      badgeBg="bg-[#2f6f5e]"
                      unlocked={yukyuOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/yukyu?from=${section}` : "/stage/yukyu")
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

                  {/* 2つ目の チケット（docs/design/32_1人で進める仕事.md） */}
                  {tab === "ticket2" && (
                    <StageTicketCard
                      stageNo="ticket2"
                      badgeKey="select.ticket2"
                      stageId="ticket2"
                      stage={ticket2}
                      stops={TICKET2_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#fde8cc_0%,#fff6e8_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#9a5a14]"
                      unlocked={ticket2Open}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ticket2?from=${section}` : "/stage/ticket2")
                      }
                    />
                  )}
                  {/* 仕事が 3つ 来る 日（docs/design/32_1人で進める仕事.md §3） */}
                  {tab === "mittsu" && (
                    <StageTicketCard
                      stageNo="mittsu"
                      badgeKey="select.mittsu"
                      stageId="mittsu"
                      stage={mittsu}
                      stops={MITTSU_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#f3e3cf_0%,#fdf6ec_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#7a4c1e]"
                      unlocked={mittsuOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/mittsu?from=${section}` : "/stage/mittsu")
                      }
                    />
                  )}
                  {/* テスト：自分で 確かめる（Aoba の 予約の ページ。docs/design/19_案件の構成.md §17） */}
                  {tab === "test" && (
                    <StageTicketCard
                      stageNo="test"
                      badgeKey="select.test"
                      stageId="test"
                      stage={testStage}
                      stops={TEST_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dcf3e8_0%,#f3faf6_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f7a5c]"
                      unlocked={testOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/test?from=${section}` : "/stage/test")
                      }
                    />
                  )}

                  {/* 受託：要件定義（%client%。docs/design/19_案件の構成.md §18） */}
                  {tab === "youken" && (
                    <StageTicketCard
                      stageNo="youken"
                      badgeKey="select.youken"
                      stageId="youken"
                      stage={youkenStage}
                      stops={YOUKEN_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dde8f8_0%,#f3f7fd_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f5f9e]"
                      unlocked={youkenOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/youken?from=${section}` : "/stage/youken")
                      }
                    />
                  )}

                  {/* 受託：見積もり（%client%。docs/design/19_案件の構成.md §20） */}
                  {tab === "mitsumori" && (
                    <StageTicketCard
                      stageNo="mitsumori"
                      badgeKey="select.mitsumori"
                      stageId="mitsumori"
                      stage={mitsumoriStage}
                      stops={MITSUMORI_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dde8f8_0%,#f3f7fd_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f5f9e]"
                      unlocked={mitsumoriOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/mitsumori?from=${section}` : "/stage/mitsumori")
                      }
                    />
                  )}

                  {/* SES：スキルシートと 面接（docs/design/12_スキルシートと面接.md） */}
                  {tab === "skillsheet" && (
                    <StageTicketCard
                      stageNo="skillsheet"
                      badgeKey="select.skillsheet"
                      stageId="skillsheet"
                      stage={skillsheet}
                      stops={SKILLSHEET_STOPS}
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

                  {/* 自社開発：IDO を 知る（docs/design/19_案件の構成.md §23） */}
                  {tab === "ido-shiru" && (
                    <StageTicketCard
                      stageNo="ido-shiru"
                      badgeKey="select.idoShiru"
                      stageId="ido-shiru"
                      stage={idoShiru}
                      stops={IDO_SHIRU_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe3d6_0%,#fff6ea_55%,#e3f3ff_100%)]"
                      badgeBg="bg-[#a8432c]"
                      unlocked={idoShiruOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ido-shiru?from=${section}` : "/stage/ido-shiru")
                      }
                    />
                  )}

                  {/* SES：はじめての 日（docs/design/13_はじめての日.md） */}
                  {tab === "hajimete" && (
                    <StageTicketCard
                      stageNo="hajimete"
                      badgeKey="select.hajimete"
                      stageId="hajimete"
                      stage={hajimete}
                      stops={HAJIMETE_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d7f1ec_0%,#f3f7f4_55%,#ffe6dd_100%)]"
                      badgeBg="bg-[#2f7f86]"
                      unlocked={hajimeteOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/hajimete?from=${section}` : "/stage/hajimete")
                      }
                    />
                  )}

                  {/* 自社開発：現地調査（docs/design/19_案件の構成.md §24） */}
                  {tab === "ido-chosa" && (
                    <StageTicketCard
                      stageNo="ido-chosa"
                      badgeKey="select.idoChosa"
                      stageId="ido-chosa"
                      stage={idoChosa}
                      stops={IDO_CHOSA_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe3d6_0%,#fff6ea_55%,#e8f6e0_100%)]"
                      badgeBg="bg-[#a8432c]"
                      unlocked={idoChosaOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ido-chosa?from=${section}` : "/stage/ido-chosa")
                      }
                    />
                  )}

                  {/* SES：仕様書の とおりに 作る（docs/design/19_案件の構成.md §9・§10） */}
                  {tab === "shiyosho" && (
                    <StageTicketCard
                      stageNo="shiyosho"
                      badgeKey="select.shiyosho"
                      stageId="shiyosho"
                      stage={shiyosho}
                      stops={SHIYOSHO_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#e6e2fa_0%,#f5f4fb_55%,#dff0ff_100%)]"
                      badgeBg="bg-[#5a4fb0]"
                      unlocked={shiyoshoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/shiyosho?from=${section}` : "/stage/shiyosho")
                      }
                    />
                  )}

                  {/* SES：社員食堂（docs/design/19_案件の構成.md §2） */}
                  {tab === "shokudo" && (
                    <StageTicketCard
                      stageNo="shokudo"
                      badgeKey="select.shokudo"
                      stageId="shokudo"
                      stage={shokudo}
                      stops={SHOKUDO_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe6dd_0%,#f3f7f4_55%,#d7f1ec_100%)]"
                      badgeBg="bg-[#d9674f]"
                      unlocked={shokudoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/shokudo?from=${section}` : "/stage/shokudo")
                      }
                    />
                  )}

                  {/* SES：カードが ない！（docs/design/19_案件の構成.md §13） */}
                  {tab === "card" && (
                    <StageTicketCard
                      stageNo="card"
                      badgeKey="select.card"
                      stageId="card"
                      stage={card}
                      stops={CARD_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dff0f4_0%,#f4f8f9_55%,#e3f3ee_100%)]"
                      badgeBg="bg-[#2f6f86]"
                      unlocked={cardOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/card?from=${section}` : "/stage/card")
                      }
                    />
                  )}

                  {/* SES：帰社日（docs/design/19_案件の構成.md §14） */}
                  {tab === "kisha" && (
                    <StageTicketCard
                      stageNo="kisha"
                      badgeKey="select.kisha"
                      stageId="kisha"
                      stage={kisha}
                      stops={KISHA_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#e3ebf6_0%,#f5f8fc_55%,#eaf1f9_100%)]"
                      badgeBg="bg-[#3d5a80]"
                      unlocked={kishaOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kisha?from=${section}` : "/stage/kisha")
                      }
                    />
                  )}

                  {/* 自社開発：物語と 売り方（企画シート。docs/design/19_案件の構成.md §25） */}
                  {tab === "ido-kikaku" && (
                    <>
                      <StageTicketCard
                        stageNo="ido-kikaku"
                        badgeKey="select.idoKikaku"
                        stageId="ido-kikaku"
                        stage={idoKikaku}
                        stops={IDO_KIKAKU_STOPS}
                        mascot="guide.webp"
                        headerBg="bg-[linear-gradient(135deg,#ffe3d6_0%,#fff6ea_55%,#e8f6e0_100%)]"
                        badgeBg="bg-[#a8432c]"
                        unlocked={idoKikakuOpen}
                        onHover={setHoverStart}
                        go={(section) =>
                          navigate(
                            section ? `/stage/ido-kikaku?from=${section}` : "/stage/ido-kikaku",
                          )
                        }
                      />
                      {/* 授業の チーム課題（プノンペンの IDO）。ステージの 外から 開く（§25-5） */}
                      <button
                        type="button"
                        className="btn btn-sky self-start"
                        onClick={() => navigate("/ido-team")}
                        data-testid="ido-team-open"
                      >
                        <RubyText text={t("idoTeam.open")} />
                      </button>
                    </>
                  )}

                  {/* 自社開発：社内コンペ（docs/design/19_案件の構成.md §26） */}
                  {tab === "ido-compe" && (
                    <>
                      <StageTicketCard
                        stageNo="ido-compe"
                        badgeKey="select.idoCompe"
                        stageId="ido-compe"
                        stage={idoCompe}
                        stops={IDO_COMPE_STOPS}
                        mascot="cheer.webp"
                        headerBg="bg-[linear-gradient(135deg,#ffe3d6_0%,#fff6ea_55%,#e8f6e0_100%)]"
                        badgeBg="bg-[#a8432c]"
                        unlocked={idoCompeOpen}
                        onHover={setHoverStart}
                        go={(section) =>
                          navigate(
                            section ? `/stage/ido-compe?from=${section}` : "/stage/ido-compe",
                          )
                        }
                      />
                      {/* 授業の チームの 発表（企画シートから スライドが できる）。ステージの 外から 開く（§26-5） */}
                      <button
                        type="button"
                        className="btn btn-sky self-start"
                        onClick={() => navigate("/ido-happyo")}
                        data-testid="ido-happyo-open"
                      >
                        <RubyText text={t("teamHappyo.open")} />
                      </button>
                    </>
                  )}

                  {tab === "ido-release" && (
                    <>
                      <StageTicketCard
                        stageNo="ido-release"
                        badgeKey="select.idoRelease"
                        stageId="ido-release"
                        stage={idoRelease}
                        stops={IDO_RELEASE_STOPS}
                        mascot="guide.webp"
                        headerBg="bg-[linear-gradient(135deg,#ffe3d6_0%,#fff6ea_55%,#e8f6e0_100%)]"
                        badgeBg="bg-[#a8432c]"
                        unlocked={idoReleaseOpen}
                        onHover={setHoverStart}
                        go={(section) =>
                          navigate(
                            section ? `/stage/ido-release?from=${section}` : "/stage/ido-release",
                          )
                        }
                      />
                    </>
                  )}

                  {/* 会社の 電話（伝言メモ。docs/design/09_チケットと朝礼.md §11） */}
                  {tab === "denwa" && (
                    <StageTicketCard
                      stageNo="denwa"
                      badgeKey="select.denwa"
                      stageId="denwa"
                      stage={denwa}
                      stops={DENWA_STOPS}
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

                  {/* 整理と 見積もり（Aoba の 受託。docs/design/19_案件の構成.md §15） */}
                  {tab === "seiri" && (
                    <StageTicketCard
                      stageNo="seiri"
                      badgeKey="select.seiri"
                      stageId="aoba-seiri"
                      stage={aobaSeiri}
                      stops={SEIRI_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#e3f4d6_0%,#f4faec_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#4a7a2e]"
                      unlocked={seiriOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section ? `/stage/aoba-seiri?from=${section}` : "/stage/aoba-seiri",
                        )
                      }
                    />
                  )}
                  {/* ページを 見せる（Aoba の 受託。docs/design/26_ページを見せる.md） */}
                  {tab === "miseru" && (
                    <StageTicketCard
                      stageNo="miseru"
                      badgeKey="select.miseru"
                      stageId="aoba-miseru"
                      stage={aobaMiseru}
                      stops={MISERU_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d8f0e2_0%,#eefaf3_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2c7a50]"
                      unlocked={miseruOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section ? `/stage/aoba-miseru?from=${section}` : "/stage/aoba-miseru",
                        )
                      }
                    />
                  )}
                  {/* 予約の ページの 打ち合わせ（Aoba の 受託） */}
                  {tab === "uchiawase" && (
                    <StageTicketCard
                      stageNo="uchiawase"
                      badgeKey="select.uchiawase"
                      stageId="aoba-uchiawase"
                      stage={aobaUchiawase}
                      stops={UCHIAWASE_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d3f1ec_0%,#eef9f6_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#1f6f66]"
                      unlocked={uchiawaseOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section
                            ? `/stage/aoba-uchiawase?from=${section}`
                            : "/stage/aoba-uchiawase",
                        )
                      }
                    />
                  )}
                  {/* 予約の ページの 公開（Aoba の 受託） */}
                  {tab === "kokai" && (
                    <StageTicketCard
                      stageNo="kokai"
                      badgeKey="select.kokai"
                      stageId="aoba-kokai"
                      stage={aobaKokai}
                      stops={KOKAI_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d8eef6_0%,#eef8fb_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2a6c86]"
                      unlocked={kokaiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(
                          section ? `/stage/aoba-kokai?from=${section}` : "/stage/aoba-kokai",
                        )
                      }
                    />
                  )}
                  {/* 設計書を 読む（Aoba の 予約の ページ。docs/design/19_案件の構成.md §16） */}
                  {tab === "sekkei" && (
                    <StageTicketCard
                      stageNo="sekkei"
                      badgeKey="select.sekkei"
                      stageId="sekkei"
                      stage={sekkei}
                      stops={SEKKEI_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dceff3_0%,#f1f8fa_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2f6d7c]"
                      unlocked={sekkeiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/sekkei?from=${section}` : "/stage/sekkei")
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
                  {/* 電話 の 上級（きほんを クリアすると 開く。管理者は 全解放） */}
                  {tab === "denwa" && (
                    <AdvancedStageCard
                      id="denwa-adv"
                      unlocked={advOpen("denwa", "denwa-adv")}
                      cleared={denwaAdvCleared}
                      stars={savedStages["denwa-adv"]?.stars}
                    />
                  )}

                  {/* 情報セキュリティの 研修（1日目の 午後。docs/design/12_1日目の流れ.md §5-2） */}
                  {tab === "security" && (
                    <StageTicketCard
                      stageNo="security"
                      badgeKey="select.security"
                      stageId="security"
                      stage={security}
                      stops={SECURITY_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d6e2f0_0%,#eef3f9_55%,#fff3e3_100%)]"
                      badgeBg="bg-[#2b4a6f]"
                      unlocked={securityOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/security?from=${section}` : "/stage/security")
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

                  {/* 質問 の 上級（きほんを クリアすると 開く。管理者は 全解放） */}
                  {tab === "shitsumon" && (
                    <AdvancedStageCard
                      id="shitsumon-adv"
                      unlocked={advOpen("shitsumon", "shitsumon-adv")}
                      cleared={shitsumonAdvCleared}
                      stars={savedStages["shitsumon-adv"]?.stars}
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

                  {/* ごみの 曜日と 分別（docs/design/08_ランチと飲み会.md §5-4） */}
                  {tab === "gomi" && (
                    <StageTicketCard
                      stageNo="gomi"
                      badgeKey="select.gomi"
                      stageId="gomi"
                      stage={gomi}
                      stops={GOMI_STOPS}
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

                  {/* 2週目の 週末: 京都の 伏見稲荷大社（docs/design/13_週ごとの並び.md §6-1） */}
                  {tab === "kyoto" && (
                    <StageTicketCard
                      stageNo="kyoto"
                      badgeKey="select.kyoto"
                      stageId="kyoto"
                      stage={kyoto}
                      stops={KYOTO_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe3da_0%,#fff6ec_55%,#e4f4ff_100%)]"
                      badgeBg="bg-[#c2452f]"
                      unlocked={kyotoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kyoto?from=${section}` : "/stage/kyoto")
                      }
                    />
                  )}

                  {/* はじめての 週末: 桜の 下で 花見（docs/design/13_週ごとの並び.md §17） */}
                  {tab === "hanami" && (
                    <StageTicketCard
                      stageNo="hanami"
                      badgeKey="select.hanami"
                      stageId="hanami"
                      stage={hanami}
                      stops={HANAMI_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffdbe7_0%,#fff5f0_55%,#dff2ff_100%)]"
                      badgeBg="bg-[#b83a68]"
                      unlocked={hanamiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/hanami?from=${section}` : "/stage/hanami")
                      }
                    />
                  )}

                  {/* 夏の 土曜日: 夏祭り（docs/design/13_週ごとの並び.md §20） */}
                  {tab === "matsuri" && (
                    <StageTicketCard
                      stageNo="matsuri"
                      badgeKey="select.matsuri"
                      stageId="matsuri"
                      stage={matsuri}
                      stops={MATSURI_STOPS}
                      mascot="cheer.webp"
                      headerBg="bg-[linear-gradient(135deg,#dfe6ff_0%,#fff2ea_55%,#ffe3d6_100%)]"
                      badgeBg="bg-[#a8372a]"
                      unlocked={matsuriOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/matsuri?from=${section}` : "/stage/matsuri")
                      }
                    />
                  )}

                  {/* 12月の 金曜日: 忘年会（同 §20） */}
                  {tab === "bonenkai" && (
                    <StageTicketCard
                      stageNo="bonenkai"
                      badgeKey="select.bonenkai"
                      stageId="bonenkai"
                      stage={bonenkai}
                      stops={BONENKAI_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe6cf_0%,#fff8ef_55%,#f6e3d6_100%)]"
                      badgeBg="bg-[#7a4030]"
                      unlocked={bonenkaiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/bonenkai?from=${section}` : "/stage/bonenkai")
                      }
                    />
                  )}

                  {/* 1月の はじめ: 初詣（同 §21） */}
                  {tab === "hatsumode" && (
                    <StageTicketCard
                      stageNo="hatsumode"
                      badgeKey="select.hatsumode"
                      stageId="hatsumode"
                      stage={hatsumode}
                      stops={HATSUMODE_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#ffe1d9_0%,#fffaf0_55%,#e4f3ea_100%)]"
                      badgeBg="bg-[#b03a2a]"
                      unlocked={hatsumodeOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/hatsumode?from=${section}` : "/stage/hatsumode")
                      }
                    />
                  )}

                  {/* 3週目の 週末: 奈良の 鹿と 大仏（docs/design/13_週ごとの並び.md §15） */}
                  {tab === "nara" && (
                    <StageTicketCard
                      stageNo="nara"
                      badgeKey="select.nara"
                      stageId="nara"
                      stage={nara}
                      stops={NARA_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#e3f2d4_0%,#fdf8e6_55%,#e4f4ff_100%)]"
                      badgeBg="bg-[#6d5230]"
                      unlocked={naraOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/nara?from=${section}` : "/stage/nara")
                      }
                    />
                  )}

                  {/* 部屋を 借りる（docs/design/25_生活のステージ2.md） */}
                  {tab === "heya" && (
                    <StageTicketCard
                      stageNo="heya"
                      badgeKey="select.heya"
                      stageId="heya"
                      stage={heya}
                      stops={HEYA_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#d3e8f2_0%,#fbf5e8_55%,#fdeedd_100%)]"
                      badgeBg="bg-[#2f6e8f]"
                      unlocked={heyaOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/heya?from=${section}` : "/stage/heya")
                      }
                    />
                  )}

                  {/* 100円ショップ（docs/design/27_買い物と印鑑.md） */}
                  {tab === "hyakkin" && (
                    <StageTicketCard
                      stageNo="hyakkin"
                      badgeKey="select.hyakkin"
                      stageId="hyakkin"
                      stage={hyakkin}
                      stops={HYAKKIN_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#fbdce6_0%,#fff6f1_55%,#e4f4ff_100%)]"
                      badgeBg="bg-[#c43d6b]"
                      unlocked={hyakkinOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/hyakkin?from=${section}` : "/stage/hyakkin")
                      }
                    />
                  )}

                  {/* はんこの 店（docs/design/27_買い物と印鑑.md） */}
                  {tab === "hanko" && (
                    <StageTicketCard
                      stageNo="hanko"
                      badgeKey="select.hanko"
                      stageId="hanko"
                      stage={hanko}
                      stops={HANKO_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#f8ddd6_0%,#fff8ee_55%,#f2ead9_100%)]"
                      badgeBg="bg-[#a02c2c]"
                      unlocked={hankoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/hanko?from=${section}` : "/stage/hanko")
                      }
                    />
                  )}

                  {/* 5月の 週末: 港の 町 神戸（docs/design/13_週ごとの並び.md §16） */}
                  {tab === "kobe" && (
                    <StageTicketCard
                      stageNo="kobe"
                      badgeKey="select.kobe"
                      stageId="kobe"
                      stage={kobe}
                      stops={KOBE_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dcecfb_0%,#fff6ec_55%,#fbe3dc_100%)]"
                      badgeBg="bg-[#2f5f9e]"
                      unlocked={kobeOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kobe?from=${section}` : "/stage/kobe")
                      }
                    />
                  )}

                  {/* 経費の 精算（docs/design/25_生活のステージ2.md） */}
                  {tab === "keihi" && (
                    <StageTicketCard
                      stageNo="keihi"
                      badgeKey="select.keihi"
                      stageId="keihi"
                      stage={keihi}
                      stops={KEIHI_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#f6dfcc_0%,#fbf5e8_55%,#e7f1f4_100%)]"
                      badgeBg="bg-[#8a4b2f]"
                      unlocked={keihiOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/keihi?from=${section}` : "/stage/keihi")
                      }
                    />
                  )}

                  {/* 健康診断（docs/design/25_生活のステージ2.md） */}
                  {tab === "kenshin" && (
                    <StageTicketCard
                      stageNo="kenshin"
                      badgeKey="select.kenshin"
                      stageId="kenshin"
                      stage={kenshin}
                      stops={KENSHIN_STOPS}
                      mascot="hello.webp"
                      headerBg="bg-[linear-gradient(135deg,#d3efe9_0%,#fbf8ec_55%,#fde9ec_100%)]"
                      badgeBg="bg-[#1f7a72]"
                      unlocked={kenshinOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kenshin?from=${section}` : "/stage/kenshin")
                      }
                    />
                  )}

                  {/* 地震と 台風の そなえ（docs/design/08_ランチと飲み会.md §5-6） */}
                  {/* 台風が 来る（docs/design/25_生活のステージ2.md §4） */}
                  {/* 東京へ 出張（docs/design/25_生活のステージ2.md §4） */}
                  {/* 年末調整（docs/design/25_生活のステージ2.md §4） */}
                  {tab === "nenmatsu" && (
                    <StageTicketCard
                      stageNo="nenmatsu"
                      badgeKey="select.nenmatsu"
                      stageId="nenmatsu"
                      stage={nenmatsu}
                      stops={NENMATSU_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#ece3f7_0%,#faf8fd_55%,#e0ecdf_100%)]"
                      badgeBg="bg-[#5b3f86]"
                      unlocked={nenmatsuOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/nenmatsu?from=${section}` : "/stage/nenmatsu")
                      }
                    />
                  )}

                  {tab === "shucho" && (
                    <StageTicketCard
                      stageNo="shucho"
                      badgeKey="select.shucho"
                      stageId="shucho"
                      stage={shucho}
                      stops={SHUCHO_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dbe5f5_0%,#f7f9fc_55%,#cfe3f1_100%)]"
                      badgeBg="bg-[#1d3a6b]"
                      unlocked={shuchoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/shucho?from=${section}` : "/stage/shucho")
                      }
                    />
                  )}

                  {tab === "taifu" && (
                    <StageTicketCard
                      stageNo="taifu"
                      badgeKey="select.taifu"
                      stageId="taifu"
                      stage={taifu}
                      stops={TAIFU_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dbe6f2_0%,#f3f6fa_55%,#cfdcea_100%)]"
                      badgeBg="bg-[#39506e]"
                      unlocked={taifuOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/taifu?from=${section}` : "/stage/taifu")
                      }
                    />
                  )}

                  {tab === "bosai" && (
                    <StageTicketCard
                      stageNo="bosai"
                      badgeKey="select.bosai"
                      stageId="bosai"
                      stage={bosai}
                      stops={BOSAI_STOPS}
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
                  {/* 見つけたら、伝えて、知らせる（3週目。docs/design/19_案件の構成.md §4） */}
                  {tab === "security2" && (
                    <StageTicketCard
                      stageNo="security2"
                      badgeKey="select.security2"
                      stageId="security2"
                      stage={security2}
                      stops={SECURITY2_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#d6e2f0_0%,#eef3f9_55%,#fde9e7_100%)]"
                      badgeBg="bg-[#2b4a6f]"
                      unlocked={security2Open}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/security2?from=${section}` : "/stage/security2")
                      }
                    />
                  )}

                  {/* 国際郵便を 送る（docs/design/25_生活のステージ2.md §4） */}
                  {tab === "ems" && (
                    <StageTicketCard
                      stageNo="ems"
                      badgeKey="select.ems"
                      stageId="ems"
                      stage={ems}
                      stops={EMS_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#fde3df_0%,#fbf6ee_55%,#dde8f7_100%)]"
                      badgeBg="bg-[#a3352c]"
                      unlocked={emsOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/ems?from=${section}` : "/stage/ems")
                      }
                    />
                  )}

                  {tab === "yubin" && (
                    <StageTicketCard
                      stageNo="yubin"
                      badgeKey="select.yubin"
                      stageId="yubin"
                      stage={yubin}
                      stops={YUBIN_STOPS}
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

                  {/* はじめての 給料明細（docs/design/08_ランチと飲み会.md §5-8） */}
                  {tab === "kyuryo" && (
                    <StageTicketCard
                      stageNo="kyuryo"
                      badgeKey="select.kyuryo"
                      stageId="kyuryo"
                      stage={kyuryo}
                      stops={KYURYO_STOPS}
                      mascot="guide.webp"
                      headerBg="bg-[linear-gradient(135deg,#dff3e6_0%,#f6f3ea_55%,#fff1cf_100%)]"
                      badgeBg="bg-[#2f6f5b]"
                      unlocked={kyuryoOpen}
                      onHover={setHoverStart}
                      go={(section) =>
                        navigate(section ? `/stage/kyuryo?from=${section}` : "/stage/kyuryo")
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
                  {/* ミーティングの 上級（きほんを クリアすると 開く。管理者は 全解放） */}
                  {tab === 3 && (
                    <AdvancedStageCard
                      id="stage3-adv"
                      unlocked={advOpen("stage3", "stage3-adv")}
                      cleared={stage3AdvCleared}
                      stars={savedStages["stage3-adv"]?.stars}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {quizOpen && (
        <div
          className="veil fixed inset-0 z-30 grid place-items-center overflow-y-auto p-3"
          data-testid={quizOpen === "weekly" ? "weekly-quiz" : "daily-quiz"}
        >
          <div className="glass-rainbow pop w-full max-w-3xl rounded-[var(--r-card)] p-5">
            <WordQuiz mode={quizOpen} onClose={() => setQuizOpen(null)} />
          </div>
        </div>
      )}
      {certsOpen && (
        <div
          className="veil fixed inset-0 z-30 grid place-items-center overflow-y-auto p-3"
          data-testid="select-certs-panel"
        >
          <div className="glass-rainbow pop text-ink flex max-h-full w-full max-w-4xl flex-col gap-3 overflow-y-auto rounded-[var(--r-card)] p-5">
            <div className="flex justify-end">
              <button
                type="button"
                className="btn btn-sub px-4 pt-2.5 pb-1.5 leading-snug"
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
        <div className="veil fixed inset-0 z-30 grid place-items-center overflow-y-auto p-3">
          <AvatarEditor mode="free" onDone={() => setAvatarOpen(false)} />
        </div>
      )}
    </main>
  );
}

/** 右上の 白い 丸い ボタン（ライブラリ・修了証・タイトルへ）。 */
const TOP_MENU =
  "flex h-11 items-center gap-1.5 rounded-full bg-[#fffaeb]/95 px-4 pt-1 text-sm leading-snug font-bold text-ink shadow-[var(--lift-s)] transition hover:-translate-y-0.5 hover:bg-white";
/** 下に ならぶ 丸い 札（今日の ことば・なぜ？）。 */
const CHIP =
  "flex h-11 max-w-full items-center gap-2 rounded-full bg-[#fffaeb]/95 px-3 pt-1 shadow-[var(--lift-s)]";

/** ステージの カードの 上の 写真（その ステージで 会う ことばの 絵 2まい）と ネクマックス。 */
function StagePhotos({
  sections,
  mascot,
}: {
  sections: readonly { words?: string[] }[];
  mascot: string;
}) {
  const photos = [...new Set(sections.flatMap((s) => s.words ?? []))]
    .map((id) => wordById(id))
    .filter((w) => w?.img)
    .slice(0, 2);
  return (
    <span aria-hidden className="relative flex h-20 shrink-0 items-center pr-10">
      {photos.map((w, i) => (
        <img
          key={w!.id}
          src={`${BASE}img/words/${w!.img}`}
          alt=""
          className={`h-[4.6rem] w-[4.6rem] rounded-xl border-4 border-white object-cover shadow-[var(--lift-s)] ${i ? "-ml-5 rotate-6" : "-rotate-6"}`}
        />
      ))}
      <img
        src={`${BASE}img/nexmax/${mascot}`}
        alt=""
        className="absolute -right-1 -bottom-1 h-[3.9rem] w-[3.9rem] object-contain drop-shadow-[0_4px_6px_rgba(74,52,38,0.22)]"
      />
    </span>
  );
}

/** 札の 間を なめらかに つなぐ 小道の 線（0〜100 の 座標）。 */
function smoothPath(points: readonly { x: number; y: number }[]): string {
  return points
    .map((p, i) => {
      const prev = points[i - 1];
      if (!prev) return `M${p.x},${p.y}`;
      const mid = (prev.x + p.x) / 2;
      return `C${mid},${prev.y} ${mid},${p.y} ${p.x},${p.y}`;
    })
    .join(" ");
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

const IRAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "ear", key: "irai.stop1" },
  { img: "magnifier", key: "irai.stop2" },
  { img: "chat", key: "irai.stop3" },
  { img: "memo", key: "irai.stop4" },
];

const KINTAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "laptop", key: "kintai.stop1" },
  { img: "chair", key: "kintai.stop2" },
  { img: "idcard", key: "kintai.stop3" },
];

const HORENSO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "horenso.stop1" },
  { img: "memo", key: "horenso.stop2" },
  { img: "point", key: "horenso.stop3" },
  { img: "chat", key: "horenso.stop4" },
];

const YUKYU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "hourglass", key: "yukyu.stop1" },
  { img: "pin", key: "yukyu.stop2" },
  { img: "handshake", key: "yukyu.stop3" },
];

const SECURITY_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "laptop", key: "security.stop1" },
  { img: "mail", key: "security.stop2" },
  { img: "smartphone", key: "security.stop3" },
  { img: "chat", key: "security.stop4" },
];

const SECURITY2_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "mail", key: "security2.stop1" },
  { img: "speak", key: "security2.stop2" },
  { img: "chat", key: "security2.stop3" },
];

const KYURYO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "smartphone", key: "kyuryo.stop1" },
  { img: "receipt", key: "kyuryo.stop2" },
  { img: "yen", key: "kyuryo.stop3" },
];

const HANAMI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "hanami.stop1" },
  { img: "bow", key: "hanami.stop2" },
  { img: "speak", key: "hanami.stop3" },
];

const MATSURI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "matsuri.stop1" },
  { img: "ticket", key: "matsuri.stop2" },
  { img: "speak", key: "matsuri.stop3" },
];

const BONENKAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "bonenkai.stop1" },
  { img: "toast", key: "bonenkai.stop2" },
  { img: "speak", key: "bonenkai.stop3" },
];

const HATSUMODE_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "hatsumode.stop1" },
  { img: "bow", key: "hatsumode.stop2" },
  { img: "speak", key: "hatsumode.stop3" },
];

const NARA_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "station", key: "nara.stop1" },
  { img: "bow", key: "nara.stop2" },
  { img: "speak", key: "nara.stop3" },
];

const KOBE_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "station", key: "kobe.stop1" },
  { img: "bow", key: "kobe.stop2" },
  { img: "speak", key: "kobe.stop3" },
];

const KYOTO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "station", key: "kyoto.stop1" },
  { img: "bow", key: "kyoto.stop2" },
  { img: "speak", key: "kyoto.stop3" },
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

const SKILLSHEET_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "skillsheet.stop1" },
  { img: "speak", key: "skillsheet.stop2" },
  { img: "office", key: "skillsheet.stop3" },
];

const IDO_SHIRU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "office", key: "idoShiru.stop1" },
  { img: "smartphone", key: "idoShiru.stop2" },
  { img: "memo", key: "idoShiru.stop3" },
];

const SHIYOSHO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "wrench", key: "shiyosho.stop1" },
  { img: "magnifier", key: "shiyosho.stop2" },
  { img: "speak", key: "shiyosho.stop3" },
];

const HAJIMETE_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "idcard", key: "hajimete.stop1" },
  { img: "pin", key: "hajimete.stop2" },
  { img: "memo", key: "hajimete.stop3" },
];

const TICKET_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "tkt.stop1" },
  { img: "memo", key: "tkt.stop2" },
  { img: "magnifier", key: "tkt.stop3" },
  { img: "chat", key: "tkt.stop4" },
];

const IDO_CHOSA_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "magnifier", key: "idoChosa.stop1" },
  { img: "point", key: "idoChosa.stop2" },
  { img: "tag", key: "idoChosa.stop3" },
];

const SHOKUDO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "door", key: "shokudo.stop1" },
  { img: "idcard", key: "shokudo.stop2" },
  { img: "chat", key: "shokudo.stop3" },
];

const CARD_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "idcard", key: "card.stop1" },
  { img: "speak", key: "card.stop2" },
  { img: "memo", key: "card.stop3" },
];

const KISHA_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "idcard", key: "kisha.stop1" },
  { img: "memo", key: "kisha.stop2" },
  { img: "speak", key: "kisha.stop3" },
];

const IDO_KIKAKU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "idoKikaku.stop1" },
  { img: "yen", key: "idoKikaku.stop2" },
  { img: "smartphone", key: "idoKikaku.stop3" },
];

const IDO_COMPE_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "idoCompe.stop1" },
  { img: "speak", key: "idoCompe.stop2" },
  { img: "wave", key: "idoCompe.stop3" },
];

const IDO_RELEASE_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "laptop", key: "idoRelease.stop1" },
  { img: "tag", key: "idoRelease.stop2" },
  { img: "chat", key: "idoRelease.stop3" },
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

const SEIRI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "seiri.stop1" },
  { img: "yen", key: "seiri.stop2" },
  { img: "mail", key: "seiri.stop3" },
];

const MISERU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "laptop", key: "miseru.stop1" },
  { img: "chat", key: "miseru.stop2" },
  { img: "magnifier", key: "miseru.stop3" },
];

const UCHIAWASE_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "uchiawase.stop1" },
  { img: "chat", key: "uchiawase.stop2" },
  { img: "memo", key: "uchiawase.stop3" },
];

const TICKET2_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "tkt2.stop1" },
  { img: "laptop", key: "tkt2.stop2" },
  { img: "stop", key: "tkt2.stop3" },
  { img: "wrench", key: "tkt2.stop4" },
];

const MITTSU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "mittsu.stop1" },
  { img: "wrench", key: "mittsu.stop2" },
  { img: "clock", key: "mittsu.stop3" },
  { img: "speak", key: "mittsu.stop4" },
];

const KOKAI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "magnifier", key: "kokai.stop1" },
  { img: "speak", key: "kokai.stop2" },
  { img: "laptop", key: "kokai.stop3" },
];

const SEKKEI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "ticket", key: "sekkei.stop1" },
  { img: "magnifier", key: "sekkei.stop2" },
  { img: "chat", key: "sekkei.stop3" },
  { img: "wrench", key: "sekkei.stop4" },
];

const YOUKEN_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "mail", key: "youken.stop1" },
  { img: "clock", key: "youken.stop3" },
  { img: "speak", key: "youken.stop5" },
  { img: "handshake", key: "youken.stop8" },
];

const MITSUMORI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "laptop", key: "mitsumori.stop2" },
  { img: "point", key: "mitsumori.stop4" },
  { img: "yen", key: "mitsumori.stop9" },
  { img: "handshake", key: "mitsumori.stop12" },
];

const TEST_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "test.stop1" },
  { img: "laptop", key: "test.stop2" },
  { img: "stop", key: "test.stop3" },
  { img: "chat", key: "test.stop4" },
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

const HYAKKIN_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "magnifier", key: "hyakkin.stop1" },
  { img: "yen", key: "hyakkin.stop2" },
  { img: "speak", key: "hyakkin.stop3" },
];
const HANKO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "hanko.stop1" },
  { img: "ear", key: "hanko.stop2" },
  { img: "receipt", key: "hanko.stop3" },
];
const HEYA_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "speak", key: "heya.stop1" },
  { img: "magnifier", key: "heya.stop2" },
  { img: "yen", key: "heya.stop3" },
];
const KEIHI_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "ear", key: "keihi.stop1" },
  { img: "magnifier", key: "keihi.stop2" },
  { img: "memo", key: "keihi.stop3" },
];
const KENSHIN_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "memo", key: "kenshin.stop1" },
  { img: "ear", key: "kenshin.stop2" },
  { img: "magnifier", key: "kenshin.stop3" },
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

const EMS_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "mail", key: "ems.stop1" },
  { img: "memo", key: "ems.stop2" },
  { img: "speak", key: "ems.stop3" },
];
const TAIFU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "ooame", key: "taifu.stop1" },
  { img: "memo", key: "taifu.stop2" },
  { img: "speak", key: "taifu.stop3" },
];
const SHUCHO_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "kaban", key: "shucho.stop1" },
  { img: "memo", key: "shucho.stop2" },
  { img: "speak", key: "shucho.stop3" },
];
const NENMATSU_STOPS: readonly { img: string; key: UiKey }[] = [
  { img: "zeikin", key: "nenmatsu.stop1" },
  { img: "memo", key: "nenmatsu.stop2" },
  { img: "speak", key: "nenmatsu.stop3" },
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
  mascot: string;
  headerBg: string;
  badgeBg: string;
  unlocked: boolean;
  onHover: (on: boolean) => void;
  go: (section?: string) => void;
}) {
  const order = useStageOrder();
  const [, navigate] = useLocation();
  const progress = useGame((s) => s.stages[stageId]);
  const { reviewFor, setReviewFor } = useContext(StageReviewContext);
  const cleared = Boolean(progress?.cleared);
  // 店で 見つけた ことば（07 の D5。3D の 町の 看板と 同じ 数）
  const notes = useGame((s) => s.words);
  const shopWords = shopWordCount(stageId, notes, (id) => Boolean(wordById(id)));
  return (
    <article
      className="game-card pop flex flex-col overflow-hidden rounded-[var(--r-card)]"
      data-testid={`stage-card-${stageNo}`}
      data-locked={!unlocked}
    >
      <div
        className={`relative flex min-h-24 items-center justify-between gap-1 overflow-hidden py-2 pr-3 pl-5 ${headerBg}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-[1.4rem] px-4 pt-2.5 pb-1.5 text-sm leading-snug font-extrabold text-white ${badgeBg}`}
          >
            {badgeKey ? (
              <RubyText text={t(badgeKey)} />
            ) : (
              <>
                <RubyText text={t("select.stage")} /> {stageNo}
              </>
            )}
          </span>
          {isOptionalStageExperience(stageId) && (
            <span
              className="text-ink rounded-full bg-white/90 px-2.5 pt-2 pb-1 text-xs leading-snug font-bold"
              data-testid="optional-experience-badge"
            >
              <RubyText text={t("experience.optional")} />
            </span>
          )}
          {cleared && (
            <span className="flex items-center gap-1 rounded-full bg-[#1f9b6c] px-3 pt-2 pb-1 text-sm leading-snug font-extrabold text-white shadow">
              <GameIcon name="check" className="h-4 w-4 translate-y-[1px]" />
              <RubyText text={t("select.cleared")} />
            </span>
          )}
          {cleared && (
            <span className="flex items-center rounded-full border border-[#e6d4b3] bg-white/95 px-2.5 py-1 shadow-xs">
              <StarRating stars={progress?.stars ?? 5} size="sm" testid={`${stageId}-stars`} />
            </span>
          )}
        </div>
        <StagePhotos sections={stage.sections} mascot={mascot} />
      </div>
      <div className="text-ink flex flex-1 flex-col gap-2.5 px-5 pt-3.5 pb-4">
        <div>
          <h2 className="text-2xl leading-relaxed font-black">
            <RubyText text={stage.title} />
          </h2>
          <p className="text-ink/85 text-sm font-bold">
            <RubyText text={stage.subtitle} />
          </p>
        </div>
        <div className="flex flex-col gap-1 rounded-[var(--r-box)] bg-[var(--paper-2)] px-3 pt-2.5 pb-1.5">
          <span className="text-cocoa text-xs leading-[1.7] font-extrabold">
            <RubyText text={t("s2.flowLabel")} />
          </span>
          <div className="flex min-w-0 items-start justify-between gap-1 text-xs font-extrabold">
            {stops.map((stop, i) => (
              <span key={stop.key} className="contents">
                {i > 0 && (
                  <svg
                    viewBox="0 0 12 14"
                    className="mt-5 h-4 w-3 shrink-0 text-[#f0b838]"
                    aria-hidden
                  >
                    <path d="M2 1.5 L10.5 7 L2 12.5 Z" fill="currentColor" />
                  </svg>
                )}
                <span className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/flow/${stop.img}.webp`}
                    alt=""
                    className="h-14 w-14 object-contain"
                  />
                  {/* 長い ときは 言葉の 間で 折る（となりの 字に 重ならない） */}
                  <span
                    className="text-ink text-center text-xs leading-[1.75] break-keep"
                    data-testid="flow-stop"
                  >
                    <RubyText text={t(stop.key)} />
                  </span>
                </span>
              </span>
            ))}
          </div>
        </div>
        {!unlocked && (
          <p className="text-ink flex items-center gap-2 text-base leading-relaxed font-extrabold">
            <GameIcon name="lock" className="h-7 w-7 shrink-0" />
            <RubyText text={lockedTextOf(stageNo as StageTab, order) ?? ""} />
          </p>
        )}
        <StagePlayControls stageId={stageId} unlocked={unlocked} onPlay={go} onHover={onHover}>
          {unlocked && (
            <button
              type="button"
              className="btn btn-sub min-h-11"
              onClick={() => setReviewFor(reviewFor === stageId ? null : stageId)}
              aria-expanded={reviewFor === stageId}
              data-testid={`${stageId}-chapters`}
            >
              <RubyText text={t("select.chapters")} />
            </button>
          )}
          {cleared && certificate && (
            <button
              type="button"
              className="btn btn-sky min-h-11"
              onClick={() => navigate(`/certificate/${stageId}`)}
            >
              <RubyText text={t("select.certificate")} />
            </button>
          )}
        </StagePlayControls>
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
        {reviewFor === stageId && unlocked && (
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
