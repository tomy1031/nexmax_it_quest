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
import { RubyText } from "@/ui/RubyText";

const DiveScreen = lazy(() => import("@/app/DiveScreen"));
const StageScreen = lazy(() => import("@/app/StageScreen"));
const CertificatePage = lazy(() => import("@/app/CertificatePage"));
const FactoryScreen = lazy(() => import("@/app/FactoryScreen"));
const AdminScreen = lazy(() =>
  import("@/app/AdminScreen").then((m) => ({ default: m.AdminScreen })),
);

/**
 * 画面の プログラムを 読みこんで いる 間（3D の 部品は まだ 読まないので、進み具合の 数は 出せない）。
 * クリームの 地に、ネクマックスが ゆれて、下に「読み込み中」と 3つの はずむ 丸（灰色・紺の 幕に しない）。
 */
function Loading() {
  return (
    <div className="bg-paper relative grid h-full place-items-center overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="bg-sakura/40 absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl" />
        <span className="bg-leaf/15 absolute -right-28 -bottom-28 h-[26rem] w-[26rem] rounded-full blur-3xl" />
        <span className="bg-sun/20 absolute top-1/3 -right-20 h-64 w-64 rounded-full blur-3xl" />
      </div>
      <div className="relative flex flex-col items-center gap-2" data-testid="app-loading">
        <div className="relative grid h-44 w-44 place-items-center">
          <span
            aria-hidden
            className="bg-sky-soft absolute inset-2 rounded-full border-4 border-white shadow-[0_6px_14px_rgb(var(--shadow-rgb)/0.12)]"
          />
          <img
            src={`${import.meta.env.BASE_URL}img/nexmax/hello.webp`}
            alt=""
            className="bob relative h-40 w-40 drop-shadow-[0_6px_8px_rgba(74,52,38,0.16)]"
            draggable={false}
          />
        </div>
        <p className="text-ink text-2xl leading-[1.9] font-extrabold">
          <RubyText text={t("loading")} />
        </p>
        <div className="flex gap-2.5" aria-hidden>
          <span className="bg-sakura h-3.5 w-3.5 animate-bounce rounded-full" />
          <span className="bg-leaf-btn h-3.5 w-3.5 animate-bounce rounded-full [animation-delay:0.15s]" />
          <span className="bg-sun h-3.5 w-3.5 animate-bounce rounded-full [animation-delay:0.3s]" />
        </div>
      </div>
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
