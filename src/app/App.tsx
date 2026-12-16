import { lazy, Suspense, useEffect } from "react";
import { Redirect, Route, Router, Switch } from "wouter";
import { TitleScreen } from "@/app/TitleScreen";
import { SettingsScreen } from "@/app/SettingsScreen";
import { StoryScreen } from "@/app/StoryScreen";
import { StageSelect } from "@/app/StageSelect";
import { useSetupComplete } from "@/app/use-setup";
import { ROUTER_BASE } from "@/lib/env";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { Cheers } from "@/ui/Cheers";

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
// 単語 セットと 単語 テスト（授業で 配る 20語。docs/design/04_ことばと読む補助.md §12）
const WordSetsScreen = lazy(() => import("@/app/WordSetsScreen"));
const SkitScreen = lazy(() => import("@/app/SkitScreen"));
const HappyoCardScreen = lazy(() => import("@/app/HappyoCardScreen"));
const KoeTimeScreen = lazy(() =>
  import("@/app/admin/KoeTime").then((m) => ({ default: m.KoeTimeScreen })),
);

function Loading() {
  return (
    <div className="grid h-full place-items-center text-white">
      <p className="animate-pulse text-lg font-bold">{t("loading")}</p>
    </div>
  );
}

/** 必須の設定がそろうまで、ステージの画面には入れない（企画メモ「最初は設定ボタンのみ押下可能」）。 */
function NeedSetup({ children }: { children: React.ReactNode }) {
  const ok = useSetupComplete();
  return ok ? <>{children}</> : <Redirect to="/" />;
}

export function App() {
  const textScale = useSettings((s) => s.textScale);
  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * textScale}px`;
  }, [textScale]);

  useEffect(() => {
    const b = import.meta.env.BASE_URL;
    const s = document.documentElement.style;
    s.setProperty("--ui-btn-primary", `url("${b}img/ui/btn-primary.webp")`);
    s.setProperty("--ui-btn-sub", `url("${b}img/ui/btn-sub.webp")`);
    s.setProperty("--ui-btn-sky", `url("${b}img/ui/btn-sky.webp")`);
    s.setProperty("--ui-btn-gold", `url("${b}img/ui/btn-gold.webp")`);
    s.setProperty("--ui-btn-coral", `url("${b}img/ui/btn-coral.webp")`);
    s.setProperty("--ui-panel-frame", `url("${b}img/ui/ui-panel-frame.webp")`);
  }, []);

  // GitHub Pages では URL の頭にリポジトリの名前が付く（/nexmax_it_quest/stages など）
  return (
    <Router base={ROUTER_BASE}>
      <Suspense fallback={<Loading />}>
        <Switch>
          <Route path="/" component={TitleScreen} />
          <Route path="/settings">
            <SettingsScreen />
          </Route>
          <Route path="/story" component={StoryScreen} />
          <Route path="/dive">
            <NeedSetup>
              <DiveScreen />
            </NeedSetup>
          </Route>
          <Route path="/stages">
            <NeedSetup>
              <StageSelect />
            </NeedSetup>
          </Route>
          <Route path="/stage/:id">
            {(params) => (
              <NeedSetup>
                <StageScreen stageId={params.id} />
              </NeedSetup>
            )}
          </Route>
          <Route path="/certificate/:id">
            {(params) => <CertificatePage stageId={params.id} />}
          </Route>
          {/* ネクストメイクライブラリ（docs/design/11_ネクストメイクライブラリ.md。入口・まんが・読みもの・ゲーム） */}
          {/* /library と /library/game/:id は 3D の 図書館（同じ 部品の まま ゲーム機に 寄る・はなれる。§9） */}
          <Route path={/^\/library(?:\/game\/(?<game>[^/]+))?\/?$/}>
            {(params: { game?: string }) => <LibraryHome game={params.game ?? null} />}
          </Route>
          {/* 2D の 本だな（3D の 中の 案内の 板から。「かるい」画面では /library が これ） */}
          <Route path="/library/shelf" component={LibraryScreen} />
          <Route path="/library/manga/:id">{(params) => <MangaReader id={params.id} />}</Route>
          <Route path="/library/article/:id">{(params) => <ArticleView id={params.id} />}</Route>
          {/* 単語 セット（設定が まだの 先生も 印刷できる ように、設定の 前でも 開ける） */}
          <Route path="/words">
            <Redirect to="/words/w1" />
          </Route>
          <Route path="/words/:set">{(params) => <WordSetsScreen setId={params.set} />}</Route>
          <Route path="/words/:set/test">
            {(params) => <WordSetsScreen setId={params.set} test />}
          </Route>
          {/* 宿題の スキット（単語 セットと 同じく、設定の 前でも 開ける。先生が 印刷する） */}
          <Route path="/skits">
            <SkitScreen />
          </Route>
          <Route path="/skits/:id">{(params) => <SkitScreen skitId={params.id} />}</Route>
          <Route path="/happyo">
            <HappyoCardScreen />
          </Route>
          <Route path="/admin/jiko" component={JikoTimeScreen} />
          <Route path="/admin/koe" component={KoeTimeScreen} />
          <Route path="/admin" component={AdminScreen} />
          <Route path="/factory" component={FactoryScreen} />
          <Route>
            <Redirect to="/" />
          </Route>
        </Switch>
      </Suspense>
      {/* 「分かった！」の 小さい 演出（★・なぜ？・区切り）。どの 画面の 上にも 出す */}
      <Cheers />
    </Router>
  );
}
