import { LoadingMeter, LoadingStrip } from "@/ui/LoadingMeter";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { nextRequiredStage } from "@/app/stage-next";
import { fetchOpenUntil, useAppSettings } from "@/lib/app-settings";
import { useAuth } from "@/lib/auth";
import { useGame } from "@/lib/store";
import { lockExempt } from "@/stages/lock-gate";
import { onFx } from "@/stages/events";
import { playActions, usePlay } from "@/stages/play-store";
import { NMChat } from "@/ui/hud/NMChat";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { DressCodePanel } from "@/ui/hud/DressCodePanel";
import { CommuteGuide } from "@/ui/hud/CommuteGuide";
import { MemoList } from "@/ui/hud/MemoPanel";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { t, type UiKey } from "@/lib/t";
import { ReportPanel } from "@/ui/hud/ReportPanel";
import { TalkPanel } from "@/ui/hud/TalkPanel";
import { ListeningPanel } from "@/ui/hud/ListeningPanel";
import { LineListeningPanel } from "@/ui/hud/LineListeningPanel";
import { WrapReportPanel } from "@/ui/hud/WrapReportPanel";
import { TeamPanel } from "@/ui/hud/TeamPanel";
import { KurashiPanel } from "@/ui/hud/KurashiPanel";
import { MarinePanel } from "@/ui/hud/MarinePanel";
import { MeetingPanel } from "@/ui/hud/MeetingPanel";
import { MinutesPanel } from "@/ui/hud/MinutesPanel";
import { TesterController } from "@/ui/hud/TesterController";
import { Certificate } from "@/ui/Certificate";
import { questEvents } from "@/stages/events";
import { FixCheckPanel } from "@/ui/hud/FixCheckPanel";
import { FoodBook, FoodMenuPanel, FoodServePanel } from "@/ui/hud/FoodMenu";
import { ResearchPanel } from "@/ui/hud/ResearchPanel";
import { TicketsPanel } from "@/ui/hud/TicketsPanel";
import { PullRequestPanel } from "@/ui/hud/PullRequestPanel";
import { MyPullPanel } from "@/ui/hud/MyPullPanel";
import { MailPanel } from "@/ui/hud/MailPanel";
import { IncidentPanel } from "@/ui/hud/IncidentPanel";
import { PaperFormPanel } from "@/ui/hud/PaperFormPanel";
import { PinPanel } from "@/ui/hud/PinPanel";
import { DengonPanel } from "@/ui/hud/DengonPanel";
import { ShitsumonPanel } from "@/ui/hud/ShitsumonPanel";
import { NitteiPanel } from "@/ui/hud/NitteiPanel";
import { AnpiPanel } from "@/ui/hud/AnpiPanel";
import { RedeliverPanel } from "@/ui/hud/RedeliverPanel";
import { InkanPanel } from "@/ui/hud/InkanPanel";
import { SignPanel } from "@/ui/hud/SignPanel";
import { SkillSheetPanel } from "@/ui/hud/SkillSheetPanel";
import { ShiryoPanel } from "@/ui/hud/ShiryoPanel";
import { KumitatePanel } from "@/ui/hud/KumitatePanel";
import { KyuryoPanel } from "@/ui/hud/KyuryoPanel";
import { SeikatsuPanel } from "@/ui/hud/SeikatsuPanel";
import { SecurityPanel } from "@/ui/hud/SecurityPanel";
import { IraiPanel } from "@/ui/hud/IraiPanel";
import { TicketPanel } from "@/ui/hud/TicketPanel";
import { KintaiPanel } from "@/ui/hud/KintaiPanel";
import { YukyuPanel } from "@/ui/hud/YukyuPanel";
import { isYukyuMode } from "@/lib/yukyu";
import { HorensoPanel } from "@/ui/hud/HorensoPanel";
import { DayClockAfter } from "@/ui/hud/DayClockPanels";
import { JikoListenPanel, JikoPrepPanel } from "@/ui/hud/JikoPanels";
import { IdoPanel } from "@/ui/hud/IdoPanel";
import { TsutaeruPanel } from "@/ui/hud/TsutaeruPanel";
import { KokaiPanel } from "@/ui/yoyaku/KokaiPanel";
import { SekkeishoPanel } from "@/ui/yoyaku/SekkeishoPanel";
import { UchiawasePanel } from "@/ui/yoyaku/UchiawasePanel";
import { VideoPanel } from "@/ui/yoyaku/VideoPanel";
import { MiseruPanel } from "@/ui/hud/MiseruPanel";
import { SeiriPanel } from "@/ui/hud/SeiriPanel";
import { SekkeiPanel } from "@/ui/hud/SekkeiPanel";
import { AiShigotoPanel } from "@/ui/hud/AiShigotoPanel";
import { CodePanel } from "@/ui/hud/CodePanel";
import { JunbanPanel } from "@/ui/hud/JunbanPanel";
import { FurikaeriPanel } from "@/ui/hud/FurikaeriPanel";
import { YoukenPanel } from "@/ui/hud/YoukenPanel";
import { postIdOf } from "@/lib/renraku";
import { Hanasu } from "@/ui/neon/Hanasu";
import { NeonPanel } from "@/ui/neon/NeonPanel";
import { IdoChosaPanel } from "@/ui/hud/IdoChosaPanel";
import { IdoPlanPanel } from "@/ui/hud/IdoPlanPanel";
import { IdoHappyoPanel } from "@/ui/hud/IdoHappyoPanel";
import { IdoReleasePanel } from "@/ui/hud/IdoReleasePanel";

/**
 * 修了証の あとに 続けて 遊べる ステージ（飲み会の あとは、そのまま 帰りの 電車）。
 * 町の 地図から 入る 道は 別に つなぐ（docs/design/08_ランチと飲み会.md §3-6）。
 */
const NEXT_STAGE: Record<string, { stage: string; key: UiKey }> = {
  nomikai: { stage: "kaerimichi", key: "kaerimichi.next" },
};

const JunbiPanel = lazy(() => import("@/ui/junbi/JunbiPanel"));
const MangaKashi = lazy(() =>
  import("@/ui/manga/MangaKashi").then((m) => ({ default: m.MangaKashi })),
);
const TakiPanel = lazy(() => import("@/ui/taki/TakiPanel").then((m) => ({ default: m.TakiPanel })));

/** 台本が開く画面（NMChat・着がえ・路線図・メモ・連絡・修了証）。閉じると台本が先へ進む。 */
export function Panels() {
  const panel = usePlay((s) => s.panel);
  const stageId = usePlay((s) => s.stageId);
  const [, navigate] = useLocation();
  if (!panel) return <PhoneOverlay />;
  const close = () => playActions.closePanel();
  const isNavigation = panel.id === "routemap-quiz" || panel.id === "route-search";
  // 声で 話す 練習は、3D の 相手が 見えるように 下に 出す（画面を 暗くしない）
  if (panel.id === "talk")
    return <TalkPanel key={panel.mode} talkId={panel.mode ?? ""} onDone={close} />;
  // リスニングも 3D（話す 人と 大きな 画面）が 上に 見えるように 下に 出す
  if (panel.id === "listening")
    return <ListeningPanel listeningId={panel.mode ?? ""} onDone={close} />;
  if (panel.id === "listening-lines")
    return <LineListeningPanel listeningId={panel.mode ?? ""} onDone={close} />;
  // 質問の 時間（ステージ3）も、ホワイトボードと 山本社長が 見える ように 下に 出す
  if (panel.id === "meeting") return <MeetingPanel meetingId={panel.mode ?? ""} onDone={close} />;
  // 議事録（ミーティングの 上級）は 作業の 画面なので、画面 いっぱいに 出す
  if (panel.id === "minutes") return <MinutesPanel meetingId={panel.mode ?? ""} onDone={close} />;
  // テスター業務（ステージ2）は 3D オフィスと 行き来する ので 画面を 暗くしない
  if (panel.id === "tester") return <TesterController onDone={close} />;
  // 本番の エラー（障害）の 画面も、パソコンを 画面 いっぱいに 出す（docs/design/09 §8）
  if (panel.id === "incident")
    return <IncidentPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />;
  // 再配達の スマホは 右に 出し、左の 3D の 不在票（番号）を 見ながら 打てる ように する（画面を 暗くしない）
  if (panel.id === "redeliver") return <RedeliverPanel onDone={close} />;
  // スキルシートを 書く・見本を 読む（作業の 画面なので 画面 いっぱい。docs/design/12 §7）
  if (panel.id === "skillsheet")
    return <SkillSheetPanel key={panel.mode} mode={panel.mode} onDone={close} />;
  // 資料の 画面（共有フォルダの 仕様書。作業の 画面なので 画面 いっぱい。docs/design/13_はじめての日.md §7）
  if (panel.id === "shiryo")
    return <ShiryoPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />;
  // 組み立ての 画面（ブロックを 並べて ポイントの 計算を 作る。作業の 画面なので 画面 いっぱい。docs/design/19_案件の構成.md §9-3）
  if (panel.id === "kumitate")
    return <KumitatePanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />;
  // 企画シート（作業の 画面なので 画面 いっぱい。docs/design/19_案件の構成.md §25）
  if (panel.id === "ido-plan")
    return <IdoPlanPanel key={panel.mode} mode={panel.mode} onDone={close} />;
  // 社内コンペの 発表の 紙・発表・社長の 質問（docs/design/19_案件の構成.md §26）
  if (panel.id === "ido-happyo")
    return <IdoHappyoPanel key={panel.mode} mode={panel.mode} onDone={close} />;
  // リリースの あとの 数・直す 所（作業の 画面なので 画面 いっぱい。docs/design/19_案件の構成.md §27）
  if (panel.id === "ido-release")
    return <IdoReleasePanel key={panel.mode} mode={panel.mode} onDone={close} />;
  // 自己紹介タイムを 聞く（先生の「次へ 進む」まで 待つ。docs/design/17_自己紹介.md）
  if (panel.id === "jiko-listen") return <JikoListenPanel onDone={close} />;
  // 先輩に 伝える（声・型・書く）も、3D の 先輩が 見える ように 下に 出す（docs/design/19_案件の構成.md §3）
  if (panel.id === "tsutaeru")
    return <TsutaeruPanel key={panel.mode} id={panel.mode ?? ""} onDone={close} />;
  // 整理と 見積もり（ホワイトボード・かべの 画面を 見ながら 使う ので 下に 出す。docs/design/19_案件の構成.md §15）
  if (panel.id === "seiri")
    return <SeiriPanel key={panel.mode} mode={panel.mode ?? "board"} onDone={close} />;
  // ページを 見せる（3D の スクリーンと 山本社長の 顔を 見ながら 使う。docs/design/26_ページを見せる.md）
  if (panel.id === "miseru")
    return <MiseruPanel key={panel.mode} mode={panel.mode ?? "miseru"} onDone={close} />;
  // 自分の ことばで 答える（3D の 相手を 見ながら、下で 書くか 話す。docs/design/29_ネオンモールの仕事.md §2）
  if (panel.id === "hanasu")
    return <Hanasu key={panel.mode} onDone={(answer) => playActions.closePanel(answer)} />;
  // ネオンモールの 仕事の 画面（幕を 出すか どうかは mode で 決まる）
  if (panel.id === "neon")
    return <NeonPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />;
  // 予約の ページの 打ち合わせ（3D の スクリーンの Zoomの 画面を 見ながら 話す。docs/design/28_予約のページ.md）
  if (panel.id === "uchiawase")
    return <UchiawasePanel key={panel.mode} mode={panel.mode ?? "kiku"} onDone={close} />;
  // ページを 公開する（docs/design/28_予約のページ.md §8）
  if (panel.id === "kokai")
    return <KokaiPanel key={panel.mode} mode={panel.mode ?? "saiyo:miru"} onDone={close} />;
  // お店からの ビデオ
  if (panel.id === "video")
    return <VideoPanel key={panel.mode} mode={panel.mode ?? "aoba-mise"} onDone={close} />;
  // 設計書を 書く・見積もり・AIに わたす（作業の 画面。docs/design/28_予約のページ.md §5）
  if (panel.id === "sekkeisho")
    return <SekkeishoPanel key={panel.mode} mode={panel.mode ?? "hyo"} onDone={close} />;
  // ふりかえり（カードを 2つの 箱に 分ける）も、3D の ホワイトボードが 見える ように 下に 出す（docs/design/19_案件の構成.md §14）
  if (panel.id === "furikaeri")
    return <FurikaeriPanel key={panel.mode} id={panel.mode ?? ""} onDone={close} />;
  // 先輩が 貸して くれる まんが（画面 いっぱい。docs/design/24_レクチャーの時間.md §10）
  if (panel.id === "manga")
    return (
      <div className="bg-pastel-page pointer-events-auto absolute inset-0 z-20 pt-[var(--hud-bar)]">
        <Suspense
          fallback={
            <div className="grid h-full place-items-center">
              <LoadingMeter />
            </div>
          }
        >
          <MangaKashi key={panel.mode} id={panel.mode ?? ""} onDone={close} />
        </Suspense>
      </div>
    );
  // パソコンの 準備（日本語の 入力・ローマ字・シューティング。docs/design/36_パソコンの準備.md）
  if (panel.id === "junbi")
    return (
      <Suspense
        fallback={
          <div className="veil pointer-events-auto absolute inset-0 z-20 grid place-items-center">
            <LoadingMeter />
          </div>
        }
      >
        <JunbiPanel key={panel.mode} mode={panel.mode ?? "kibodo"} onDone={close} />
      </Suspense>
    );
  // ウォーターフォールの 時間（ゲームの 世界・滝の 地図。画面 いっぱい。docs/design/24_レクチャーの時間.md）
  if (panel.id === "taki")
    return (
      <Suspense
        fallback={
          <div className="veil pointer-events-auto absolute inset-0 z-20 grid place-items-center">
            <LoadingMeter />
          </div>
        }
      >
        <TakiPanel key={panel.mode} mode={panel.mode ?? "play"} onDone={close} />
      </Suspense>
    );
  return (
    <div
      // 上は 右上の ボタン（読み上げ・日報・メニュー）の 1段ぶん あける。パネルの 中身に ボタンが 重ならない
      className="veil pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto px-3 pt-[var(--hud-bar)] pb-3 [&>[data-testid=avatar-editor]]:max-h-[var(--panel-h)]"
      data-route-quiz-overlay={isNavigation ? "" : undefined}
    >
      {panel.id === "nmchat" && (
        <div className="w-full max-w-4xl">
          {/* mode「post:<id>」は、みんなに 知らせる 文を 書いて 送る（content/renraku.json） */}
          {postIdOf(panel.mode) ? (
            <NMChat
              key={panel.mode}
              mode="onboarding"
              post={postIdOf(panel.mode)!}
              onDone={close}
            />
          ) : (
            <NMChat key={panel.mode} mode="onboarding" channel={panel.mode} onDone={close} />
          )}
        </div>
      )}
      {panel.id === "avatar" && (
        <AvatarEditor
          underToolbar
          mode={panel.mode === "today" || panel.mode === "suit" ? "today" : "free"}
          onDone={() => {
            questEvents.emit("avatar:done");
            close();
          }}
        />
      )}
      {isNavigation && (
        <CommuteGuide key={panel.id} onDone={close} evening={panel.id === "route-search"} />
      )}
      {panel.id === "dress-code" && <DressCodePanel onDone={close} />}
      {panel.id === "jiko-prep" && <JikoPrepPanel onDone={close} />}
      {panel.id === "food-menu" && (
        <FoodMenuPanel
          level={
            panel.mode === "shokudo"
              ? "shokudo"
              : panel.mode?.startsWith("advanced")
                ? "advanced"
                : "basic"
          }
          again={panel.mode === "advanced-again"}
          onDone={close}
        />
      )}
      {panel.id === "food-serve" && <FoodServePanel onDone={close} />}
      {panel.id === "research" && <ResearchPanel siteId={panel.mode ?? ""} onDone={close} />}
      {panel.id === "tickets" && <TicketsPanel boardId={panel.mode ?? ""} onDone={close} />}
      {panel.id === "fix-check" && <FixCheckPanel onDone={close} />}
      {panel.id === "pullreq" && <PullRequestPanel pullId={panel.mode ?? ""} onDone={close} />}
      {panel.id === "mypull" && (
        <MyPullPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "mail" && <MailPanel mailId={panel.mode ?? ""} onDone={close} />}
      {panel.id === "form" && <PaperFormPanel key={panel.mode} mode={panel.mode} onDone={close} />}
      {panel.id === "pin" && <PinPanel onDone={close} />}
      {panel.id === "anpi" && <AnpiPanel onDone={close} />}
      {panel.id === "sign" && <SignPanel onDone={close} />}
      {panel.id === "inkan" && <InkanPanel key={panel.mode} mode={panel.mode} onDone={close} />}
      {panel.id === "meisai" && (
        <KyuryoPanel key={panel.mode} mode={panel.mode ?? "read"} onDone={close} />
      )}
      {/* 生活の ステージ2の 紙（部屋・経費・健康診断。docs/design/25_生活のステージ2.md） */}
      {panel.id === "seikatsu" && (
        <SeikatsuPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "security" && (
        <SecurityPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "irai" && <IraiPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />}
      {panel.id === "ai" && (
        <AiShigotoPanel key={panel.mode} id={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "code" && <CodePanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />}
      {panel.id === "junban" && (
        <JunbanPanel key={panel.mode} id={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "ticket" && (
        <TicketPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {/* 有給（ステージ yukyu）は 同じ 勤怠の 画面の 別の 中身 */}
      {panel.id === "kintai" && isYukyuMode(panel.mode ?? "") && (
        <YukyuPanel key={panel.mode} mode={panel.mode!} onDone={close} />
      )}
      {panel.id === "kintai" && !isYukyuMode(panel.mode ?? "") && (
        <KintaiPanel key={panel.mode} mode={panel.mode ?? "yomu"} onDone={close} />
      )}
      {panel.id === "ido" && (
        <IdoPanel key={panel.mode} mode={panel.mode ?? "start"} onDone={close} />
      )}
      {panel.id === "ido-chosa" && <IdoChosaPanel onDone={close} />}
      {panel.id === "horenso" && (
        <HorensoPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "dengon" && <DengonPanel memoId={panel.mode ?? ""} onDone={close} />}
      {panel.id === "shitsumon" && (
        <ShitsumonPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {/* 設計書を 読む（表を 読む・合わない 所・質問・直す。docs/design/19_案件の構成.md §16） */}
      {panel.id === "sekkei" && (
        <SekkeiPanel key={panel.mode} mode={panel.mode ?? "yomu"} onDone={close} />
      )}
      {/* 受託：要件定義の 前半（メール・ルール・計算・メモ。docs/design/19_案件の構成.md §18） */}
      {panel.id === "youken" && (
        <YoukenPanel key={panel.mode} mode={panel.mode ?? "mail"} onDone={close} />
      )}
      {/* 受託：要件定義の 後半と 見積もり（docs/design/19_案件の構成.md §19・§20） */}
      {panel.id === "kurashi" && (
        <KurashiPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "marine" && (
        <MarinePanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "nittei" && (
        <NitteiPanel key={panel.mode} mode={panel.mode ?? ""} onDone={close} />
      )}
      {panel.id === "food-book" && (
        <div
          className="glass-rainbow pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-[var(--r-card)] p-4 sm:p-5"
          data-testid="food-book-panel"
        >
          <h3 className="text-center text-2xl font-extrabold">
            <RubyText text={t("food.bookTitle")} />
          </h3>
          <FoodBook />
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={() => {
              close();
              navigate("/stages");
            }}
            data-testid="food-book-done"
          >
            <RubyText text={t("food.bookDone")} />
          </button>
        </div>
      )}
      {panel.id === "memo" && (
        <div className="glass-rainbow pop flex w-full max-w-xl flex-col gap-3 rounded-[var(--r-card)] p-5">
          <MemoList />
          <button type="button" className="btn btn-primary self-end" onClick={close}>
            <RubyText text={t("hud.close")} />
          </button>
        </div>
      )}
      {panel.id === "report" && <ReportPanel mode={panel.mode} onDone={close} />}
      {panel.id === "wrap-report" && <WrapReportPanel reportId={panel.mode ?? ""} onDone={close} />}
      {panel.id === "team" && <TeamPanel onDone={close} />}
      {panel.id === "certificate" && <StageCertificate stageId={stageId} onClosePanel={close} />}
    </div>
  );
}

/** 台本で出す修了証だけ、同じ仕事の道の次へ進める。修了証の棚とは分ける。 */
function StageCertificate({
  stageId,
  onClosePanel,
}: {
  stageId: string;
  onClosePanel: () => void;
}) {
  const [, navigate] = useLocation();
  const saved = useGame((s) => s.stages);
  const openUntil = useAppSettings((s) => s.openUntil);
  const admin = useAuth((s) => s.isAdmin);
  const [checking, setChecking] = useState(false);
  const closing = useRef(false);
  const special = NEXT_STAGE[stageId];
  const link = nextRequiredStage(saved, openUntil, {
    afterStageId: stageId,
    unlockAll: admin,
    sectionExempt: lockExempt(),
  });
  const leave = (href: string) => {
    closing.current = true;
    onClosePanel();
    navigate(href);
  };
  const goNext = async () => {
    if (checking || closing.current) return;
    if (special) {
      leave("/stage/" + special.stage);
      return;
    }
    if (!link) return;
    setChecking(true);
    const fresh = await fetchOpenUntil();
    if (closing.current) return;
    const current = nextRequiredStage(useGame.getState().stages, fresh, {
      afterStageId: stageId,
      unlockAll: useAuth.getState().isAdmin,
      sectionExempt: lockExempt(),
    });
    // 設定が変わった場合は、ボタンに表示していない別の場面へ進めない。
    leave(current?.href === link.href ? current.href : "/stages");
  };

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {checking && <LoadingStrip />}
      <DayClockAfter stageId={stageId} />
      <Certificate
        stageId={stageId}
        onClose={() => leave("/stages")}
        next={
          special
            ? { label: t(special.key), go: goNext }
            : link
              ? {
                  label: t(link.actionKey, { stage: t(link.titleKey) }),
                  go: goNext,
                  disabled: checking,
                }
              : undefined
        }
      />
    </div>
  );
}

/** 電車の中で電話がふるえる（台本の fx: phone-ring / phone-stop）。 */
function PhoneOverlay() {
  const [ringing, setRinging] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "phone-ring") setRinging(true);
        if (id === "phone-stop" || id === "stare-end") setRinging(false);
      }),
    [],
  );
  if (!ringing) return null;
  return (
    <div className="absolute right-6 bottom-40 sm:right-12">
      <div className="shake phone-body grid h-40 w-24 place-items-center rounded-[1.6rem] border-[0.4rem]">
        <span className="text-5xl">
          <EmojiPic ch="📞" />
        </span>
      </div>
    </div>
  );
}
