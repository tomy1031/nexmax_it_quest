import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Redirect, Route, Router, Switch, useLocation, useSearch } from "wouter";
import { PrepareHost } from "@/app/test-memo/PrepareHost";
import { TestMemoHost } from "@/app/test-memo/TestMemoHost";
import { TitleScreen } from "@/app/TitleScreen";
import { SettingsScreen } from "@/app/SettingsScreen";
import { StoryScreen } from "@/app/StoryScreen";
import { LoadingScreen } from "@/ui/LoadingMeter";
import { useSetupComplete } from "@/app/use-setup";
import { isDevelopmentServer, isSupabaseConfigured, ROUTER_BASE } from "@/lib/env";
import { useAuth } from "@/lib/auth";
import { useExperienceAccess } from "@/lib/experience-access";
import {
  clearLoginDestination,
  getLoginDestination,
  readLoginReturn,
  storeLoginDestination,
  type LoginReturnOutcome,
} from "@/lib/login-return";
import { useSettings } from "@/lib/store";
import { Cheers } from "@/ui/Cheers";
import { GlossOff } from "@/ui/GlossOff";
import { WordCardHost } from "@/ui/WordCardHost";

const StageSelect = lazy(() =>
  import("@/app/StageSelect").then((m) => ({ default: m.StageSelect })),
);
const DiveScreen = lazy(() => import("@/app/DiveScreen"));
const StageScreen = lazy(() => import("@/app/StageScreen"));
const CertificatePage = lazy(() => import("@/app/CertificatePage"));
const FactoryScreen = lazy(() => import("@/app/FactoryScreen"));
const LibraryScreen = lazy(() => import("@/app/library/LibraryScreen"));
const LibraryHome = lazy(() => import("@/app/library/LibraryEntry"));
const MangaReader = lazy(() => import("@/app/library/MangaReader"));
const ArticleView = lazy(() => import("@/app/library/ArticleView"));
const AdminScreen = lazy(() =>
  import("@/app/AdminScreen").then((m) => ({ default: m.AdminScreen })),
);
// 自己紹介タイム（先生の 端末・教室の 大きい 画面。docs/design/17_自己紹介.md）
const JikoTimeScreen = lazy(() =>
  import("@/app/admin/JikoTime").then((m) => ({ default: m.JikoTimeScreen })),
);
// 単語 セットと 単語 テスト（授業で 配る 1週分の 単語。docs/design/04_ことばと読む補助.md §12）
const WordSetsScreen = lazy(() => import("@/app/WordSetsScreen"));
const ListenScreen = lazy(() => import("@/app/ListenScreen"));
const SkitScreen = lazy(() => import("@/app/SkitScreen"));
const HappyoCardScreen = lazy(() => import("@/app/HappyoCardScreen"));
const MitsumoriCardScreen = lazy(() => import("@/app/MitsumoriCardScreen"));
const LiveReviewScreen = lazy(() =>
  import("@/app/admin/LiveReviewScreen").then((m) => ({ default: m.LiveReviewScreen })),
);
// オフラインの 準備と、遊びながら 取った メモ（管理者だけ。docs/design/35_オフラインの確認.md）
const OfflineScreen = lazy(() =>
  import("@/app/test-memo/OfflineScreen").then((m) => ({ default: m.OfflineScreen })),
);
// チームの 企画シート（プノンペンの IDO。授業の チーム課題。docs/design/19_案件の構成.md §25-5）
const IdoTeamScreen = lazy(() => import("@/app/IdoTeamScreen"));
// チームの 発表（企画シートから できる スライド。docs/design/19_案件の構成.md §26-5）
const IdoHappyoScreen = lazy(() => import("@/app/IdoHappyoScreen"));

// 画面の 部品の 一覧（先生と 作る 人の ための 画面。docs/design/34_画面の部品の一覧.md）
const UiListScreen = lazy(() => import("@/app/UiListScreen"));

/** 本人確認が済むまで、体験の部品を表示しない。 */
function NeedExperience({
  children,
  setup = false,
}: {
  children: React.ReactNode;
  setup?: boolean;
}) {
  const access = useExperienceAccess();
  const ok = useSetupComplete();
  if (access === "checking") return <LoadingScreen />;
  if (access !== "open" || (setup && !ok)) return <SaveDestination setup={access === "open"} />;
  return <>{children}</>;
}

function SaveDestination({ setup }: { setup: boolean }) {
  const [path, navigate] = useLocation();
  const search = useSearch();
  useEffect(() => {
    const dest = storeLoginDestination(path, search);
    navigate(setup && dest ? "/settings?setup=1" : "/", { replace: true });
  }, [navigate, path, search, setup]);
  return <LoadingScreen />;
}

// Supabase が URL の code を 消す 前に、ログインから 戻ったかを 覚える。
const initialLoginReturn =
  isSupabaseConfigured && typeof window !== "undefined"
    ? readLoginReturn(window.location, ROUTER_BASE)
    : null;

export function App() {
  const [loginReturn, setLoginReturn] = useState(initialLoginReturn);
  const textScale = useSettings((s) => s.textScale);
  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * textScale}px`;
  }, [textScale]);

  useEffect(() => {
    const b = import.meta.env.BASE_URL;
    const s = document.documentElement.style;
    s.setProperty("--ui-fuji", `url("${b}img/ui/bg-fuji.svg")`);
    s.setProperty("--ui-machi", `url("${b}img/ui/bg-machi.svg")`);
  }, []);

  // GitHub Pages では URL の頭にリポジトリの名前が付く（/nexmax_it_quest/stages など）
  return (
    <Router base={ROUTER_BASE}>
      <Suspense fallback={<LoadingScreen />}>
        <Switch>
          {/* タイトル・ことばの テスト・先生の 画面では、文の 中の ことばを 押せなく する（GlossOff） */}
          <Route path="/">
            <GlossOff>
              <TitleScreen />
            </GlossOff>
          </Route>
          <Route path="/settings">
            {loginReturn ? (
              <LoginReturn outcome={loginReturn} onDone={() => setLoginReturn(null)} />
            ) : (
              <SettingsRoute />
            )}
          </Route>
          <Route path="/story" component={StoryScreen} />
          <Route path="/dive">
            <NeedExperience setup>
              <DiveScreen />
            </NeedExperience>
          </Route>
          <Route path="/stages">
            <NeedExperience setup>
              <StageSelect />
            </NeedExperience>
          </Route>
          <Route path="/stage/:id">
            {/* パソコンの 準備の 中で 名前を 入れるので、このステージだけは 名前が 無くても 始められる */}
            {(params) => (
              <NeedExperience setup={params.id !== "junbi"}>
                <StageScreen stageId={params.id} />
              </NeedExperience>
            )}
          </Route>
          <Route path="/ido-happyo">
            <NeedExperience setup>
              <IdoHappyoScreen />
            </NeedExperience>
          </Route>
          <Route path="/ido-team">
            <NeedExperience setup>
              <IdoTeamScreen />
            </NeedExperience>
          </Route>
          <Route path="/certificate/:id">
            {(params) => <CertificatePage stageId={params.id} />}
          </Route>
          {/* ネクストメイクライブラリ（docs/design/11_ネクストメイクライブラリ.md。入口・まんが・読みもの・ゲーム）。全部 ログインした 人だけ（tomy さん 2026-12-24） */}
          {/* /library と /library/game/:id は 3D の 図書館（同じ 部品の まま ゲーム機に 寄る・はなれる。§9） */}
          <Route path={/^\/library(?:\/game\/(?<game>[^/]+))?\/?$/}>
            {(params: { game?: string }) => (
              <NeedExperience>
                <LibraryHome game={params.game ?? null} />
              </NeedExperience>
            )}
          </Route>
          {/* 2D の 本だな（3D の 中の 案内の 板から。「かるい」画面では /library が これ） */}
          <Route path="/library/shelf">
            <NeedExperience>
              <LibraryScreen />
            </NeedExperience>
          </Route>
          <Route path="/library/manga/:id">
            {(params) => (
              <NeedExperience>
                <MangaReader id={params.id} />
              </NeedExperience>
            )}
          </Route>
          <Route path="/library/article/:id">
            {(params) => (
              <NeedExperience>
                <ArticleView id={params.id} />
              </NeedExperience>
            )}
          </Route>
          {/* 単語 セット（設定が まだの 先生も 印刷できる ように、設定の 前でも 開ける） */}
          <Route path="/words">
            <Redirect to="/words/w1" />
          </Route>
          <Route path="/words/:set">{(params) => <WordSetsScreen setId={params.set} />}</Route>
          <Route path="/words/:set/test">
            {(params) => (
              <NeedExperience>
                <GlossOff>
                  <WordSetsScreen setId={params.set} test />
                </GlossOff>
              </NeedExperience>
            )}
          </Route>
          {/* 宿題の スキット（単語 セットと 同じく、設定の 前でも 開ける。先生が 印刷する） */}
          <Route path="/skits">
            <SkitScreen />
          </Route>
          <Route path="/skits/:id">{(params) => <SkitScreen skitId={params.id} />}</Route>
          {/* 聞く 練習（ステージで 聞いた 話を もう 一度 聞いて 打つ。docs/design/16_社長の話.md §11） */}
          <Route path="/listen">
            <NeedExperience setup>
              <ListenScreen />
            </NeedExperience>
          </Route>
          <Route path="/listen/:id">
            {(params) => (
              <NeedExperience setup>
                <ListenScreen listeningId={params.id} />
              </NeedExperience>
            )}
          </Route>
          <Route path="/happyo">
            <HappyoCardScreen />
          </Route>
          {/* 見積もりの 授業の 紙の カード（先生が 印刷する。docs/design/19_案件の構成.md §20-8） */}
          <Route path="/mitsumori-card">
            <MitsumoriCardScreen />
          </Route>
          <Route path="/admin/jiko">
            <GlossOff>
              <JikoTimeScreen />
            </GlossOff>
          </Route>
          <Route path="/admin/live-review">
            <GlossOff>
              <LiveReviewScreen />
            </GlossOff>
          </Route>
          <Route path="/admin/offline">
            <GlossOff>
              <OfflineScreen />
            </GlossOff>
          </Route>
          <Route path="/admin">
            <GlossOff>
              <AdminScreen />
            </GlossOff>
          </Route>
          <Route path="/ui" component={UiListScreen} />
          {isDevelopmentServer && <Route path="/factory" component={FactoryScreen} />}
          <Route>
            <Redirect to="/" />
          </Route>
        </Switch>
      </Suspense>
      {/* 「分かった！」の 小さい 演出（★・なぜ？・区切り）。どの 画面の 上にも 出す */}
      <Cheers />
      {/* ことばの カード。どの 画面でも、文の 中の ことばを 押すと 上に 出る */}
      <WordCardHost />
      {/* 遊びながら 取る メモの ボタン（管理者が 出した 端末だけ） */}
      <TestMemoHost />
      {/* オフラインの 準備の 進み具合（管理者だけ。準備を 続けながら ほかの 画面へ 進める） */}
      <PrepareHost />
    </Router>
  );
}

function SettingsRoute() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const ready = useSetupComplete();
  if (new URLSearchParams(search).get("setup") !== "1") return <SettingsScreen />;
  return (
    <SettingsScreen
      finishSetup={() => {
        if (!ready) return;
        const dest = getLoginDestination();
        clearLoginDestination();
        navigate(dest?.kind === "student" ? dest.path : "/", { replace: true });
      }}
    />
  );
}

/** Keep the registered Supabase callback and restore only validated application routes. */
function LoginReturn({ outcome, onDone }: { outcome: LoginReturnOutcome; onDone: () => void }) {
  const [, navigate] = useLocation();
  const authReady = useAuth((s) => s.ready || Boolean(s.problem));
  const session = useAuth((s) => s.session);
  const isAdmin = useAuth((s) => s.isAdmin);
  const adminStatus = useAuth((s) => s.adminStatus);
  const setup = useSetupComplete();
  const finished = useRef(false);

  useEffect(() => {
    if (finished.current || (outcome === "success" && !authReady)) return;
    const go = (path: string) => {
      finished.current = true;
      navigate(path, { replace: true });
      onDone();
    };
    if (outcome !== "success" || !session) {
      go(outcome === "cancelled" ? "/?login=cancelled" : "/?login=retry");
      return;
    }
    const dest = getLoginDestination();
    if (!dest) {
      go("/");
      return;
    }
    if (dest.kind === "teacher") {
      if (adminStatus === "checking") return;
      if (adminStatus === "unavailable") {
        go("/?login=teacher-retry");
        return;
      }
      clearLoginDestination();
      go(isAdmin ? dest.path : "/?login=teacher-denied");
      return;
    }
    if (!setup) {
      go("/settings?setup=1");
      return;
    }
    clearLoginDestination();
    go(dest.path);
  }, [outcome, authReady, session, isAdmin, adminStatus, setup, navigate, onDone]);
  return <LoadingScreen />;
}
