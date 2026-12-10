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
const LibraryGameScreen = lazy(() =>
  import("@/app/library/LibraryScreen").then((m) => ({ default: m.LibraryGameScreen })),
);
const MangaReader = lazy(() => import("@/app/library/MangaReader"));
const ArticleView = lazy(() => import("@/app/library/ArticleView"));
const AdminScreen = lazy(() =>
  import("@/app/AdminScreen").then((m) => ({ default: m.AdminScreen })),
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
          <Route path="/library" component={LibraryScreen} />
          <Route path="/library/game/:id">{(params) => <LibraryGameScreen id={params.id} />}</Route>
          <Route path="/library/manga/:id">{(params) => <MangaReader id={params.id} />}</Route>
          <Route path="/library/article/:id">{(params) => <ArticleView id={params.id} />}</Route>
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
