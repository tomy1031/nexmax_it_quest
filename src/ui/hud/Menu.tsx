import { LoadingStrip } from "@/ui/LoadingMeter";
import { useState } from "react";
import { useLocation } from "wouter";
import { outfitEvent } from "@/lib/outfit";
import { useGame } from "@/lib/store";
import { experienceSkip, AME_DELAY_SECTION } from "@/lib/stage-experiences";
import { mustStopAt } from "@/stages/lock-gate";
import ame from "@content/stages/ame.json";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import {
  IconBulb,
  IconClose,
  MenuIconAvatar,
  MenuIconBag,
  MenuIconCerts,
  MenuIconChat,
  MenuIconExit,
  MenuIconFoods,
  MenuIconMap,
  MenuIconMemo,
  MenuIconSettings,
  MenuIconTips,
  MenuIconWords,
} from "@/ui/icons";
import { NMChat } from "@/ui/hud/NMChat";
import { useIssueNotices } from "@/lib/issue-notices";
import { CommuteGuide } from "@/ui/hud/CommuteGuide";
import { MarineShelf } from "@/ui/hud/MarineViews";
import { MemoList } from "@/ui/hud/MemoPanel";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { wornNow } from "@/stages/wear";
import { TIPS, TipView } from "@/ui/hud/TipCard";
import { useMarine } from "@/lib/marine";
import { BASHO, isBasho, NAZE, whyById } from "@/lib/whys";
import { WordBook } from "@/ui/hud/WordBook";
import { FoodBook } from "@/ui/hud/FoodMenu";
import { SettingsScreen } from "@/app/SettingsScreen";
import { IcocaPassImage } from "@/ui/IcocaPassImage";
import { Certificate } from "@/ui/Certificate";
import { InkanMark } from "@/ui/InkanMark";

type View =
  | "list"
  | "nmchat"
  | "routemap"
  | "memo"
  | "items"
  | "tips"
  | "words"
  | "foods"
  | "avatar"
  | "certs"
  | "marine";

/** いつでも開けるメニュー（企画メモ「メニューから NMChat・路線図をいつでも確認可能に」）。 */
export function Menu({
  onClose,
  initialMap = false,
}: {
  onClose: () => void;
  initialMap?: boolean;
}) {
  const [view, setView] = useState<View>(initialMap ? "routemap" : "list");
  const [, navigate] = useLocation();
  const inventory = useGame((s) => s.inventory);
  const balance = useGame((s) => s.icocaBalance);
  const tipsSeen = useGame((s) => s.tipsSeen);
  const issueNoticeCount = useIssueNotices((s) => s.items.length);
  const marineGot = useMarine((s) => s.got);
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [openWhy, setOpenWhy] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [skipPending, setSkipPending] = useState(false);
  const [skipBlocked, setSkipBlocked] = useState(false);
  const skip = usePlay((s) => (s.lock || s.ended ? null : experienceSkip(s.stageId, s.sectionId)));

  const skipExperience = async () => {
    if (!skip || skipPending) return;
    if (skip === "later") return navigate("/stages");
    const start = usePlay.getState().sectionId;
    setSkipPending(true);
    const blocked = await mustStopAt(
      "ame",
      ame.sections.map((s) => s.id),
      AME_DELAY_SECTION,
    );
    setSkipPending(false);
    const current = usePlay.getState();
    if (current.stageId !== "ame" || start !== current.sectionId || current.lock) return;
    if (blocked) return setSkipBlocked(true);
    const saved = useGame.getState().stages.ame;
    const omitted = start === "a01-kasa" ? ["a01-kasa", "a02-street"] : ["a02-street"];
    useGame
      .getState()
      .setSkippedExperiences("ame", [
        ...new Set([...(saved?.skippedExperiences ?? []), ...omitted]),
      ]);
    const query = new URLSearchParams(window.location.search);
    query.set("from", AME_DELAY_SECTION);
    onClose();
    navigate(`/stage/ame?${query}`);
  };

  // 台本が「スーツに 着がえる」を 待って いる（入社式の 会場。docs/design/12_1日目の流れ.md §1-1-2）
  const waitingOutfit = usePlay((s) => s.waitingFor?.startsWith("outfit:") ?? false);

  const back = () => {
    if (view === "list") return onClose();
    // 「決定」を 押さずに 閉じても、着がえた 服を 台本に 知らせる
    if (view === "avatar") questEvents.emit(outfitEvent(wornNow().outfit));
    setView("list");
  };

  if (view === "routemap") {
    return (
      <div
        className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-[#23434a]/45 p-2"
        data-testid="menu"
      >
        <CommuteGuide referenceOnly onDone={initialMap ? onClose : back} />
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-30 grid place-items-center p-3"
      style={{
        backgroundColor: "rgba(236, 247, 255, 0.85)",
        backgroundImage:
          "linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)",
        backgroundSize: "22px 22px",
      }}
      data-testid="menu"
    >
      {skipPending && <LoadingStrip />}
      {/* 設定は、ページを移らず上に重ねて開く（閉じたら同じ場面にもどる） */}
      {settings && (
        <div className="absolute inset-0 z-40" data-testid="menu-settings">
          <SettingsScreen onClose={() => setSettings(false)} />
        </div>
      )}
      {/* 見本準拠：やわらかな二重パステル虹の縁＋コンパクトなクリームカード */}
      <div
        className={`pop text-ink relative mt-10 flex max-h-[85vh] w-full flex-col gap-3 overflow-visible rounded-[34px] border-[5px] border-transparent px-5 pt-11 pb-6 shadow-[inset_0_0_0_2px_rgba(230,212,179,0.55),0_18px_42px_rgba(92,118,148,0.18)] ${view === "avatar" ? "max-w-6xl" : view === "list" ? "max-w-[700px]" : "max-w-4xl"}`}
        style={{
          background:
            "linear-gradient(180deg,#fffef9 0%,#fff9ee 100%) padding-box, linear-gradient(135deg,#ffc4de 0%,#ffe5a8 28%,#b2f0d4 58%,#a9dbff 80%,#d9bfff 100%) border-box",
        }}
      >
        {/* 上部中央：ゆったり幅広の虹と左右の雲。雲のあいだのクリーム余白に「メニュー」を落ち着かせて配置 */}
        <div className="pointer-events-none absolute -top-[62px] left-1/2 flex w-[310px] -translate-x-1/2 flex-col items-center sm:w-[350px]">
          <img
            src={`${import.meta.env.BASE_URL}img/ui/menu-rainbow-arch.webp`}
            alt=""
            className="h-auto w-full drop-shadow-[0_4px_8px_rgba(74,52,38,0.1)]"
          />
          <h2 className="text-ink relative z-10 -mt-[34px] text-[22px] font-black tracking-[0.14em] sm:-mt-[38px] sm:text-2xl">
            <RubyText text={t("menu.title")} />
          </h2>
        </div>

        {/* 右上：見本準拠の まるいコーラルピンク×ボタン */}
        <button
          type="button"
          className="btn absolute -top-4 -right-4 z-10 grid h-11 w-11 place-items-center rounded-full border-[3px] border-[#ffd8de] bg-[linear-gradient(180deg,#ff9ca8,#ef6c7e)] p-0 text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.6),0_5px_12px_rgba(232,102,122,0.34)] hover:brightness-105"
          onClick={back}
          aria-label={t("hud.close")}
          title={t("hud.close")}
          data-testid="menu-close"
        >
          <IconClose className="h-5 w-5" />
        </button>

        <div className="pretty-scroll min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4">
          {view === "list" && skip && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-white/80 p-2.5">
              <button
                type="button"
                className="btn btn-sub"
                data-testid="skip-stage-experience"
                disabled={skipPending}
                onClick={() => void skipExperience()}
              >
                <RubyText text={t(skip === "later" ? "experience.later" : "experience.rainSkip")} />
              </button>
              <span className="text-sm font-bold" role="status">
                <RubyText text={t(skipBlocked ? "experience.locked" : "experience.note")} />
              </span>
            </div>
          )}
          {view === "list" && (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              <Tile
                icon={<MenuIconChat className="h-12 w-12" />}
                label={t("menu.nmchat")}
                badge={issueNoticeCount > 0 ? t("chat.unread") : undefined}
                testid="menu-nmchat"
                tone="bg-[linear-gradient(180deg,#86e5e0_0%,#59ccd0_62%,#46bcc4_100%)] border-[#a8f2ee] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(32,134,142,0.22),0_6px_14px_rgba(70,188,196,0.28)]"
                onClick={() => setView("nmchat")}
              />
              <Tile
                icon={<MenuIconMap className="h-12 w-12" />}
                label={t("nav.menu")}
                tone="bg-[linear-gradient(180deg,#88d4ff_0%,#5eb6fa_62%,#4da0ef_100%)] border-[#b3e4ff] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(36,112,188,0.22),0_6px_14px_rgba(77,160,239,0.28)]"
                testid="menu-navigation"
                onClick={() => setView("routemap")}
              />
              <Tile
                icon={<MenuIconMemo className="h-12 w-12" />}
                label={t("menu.memo")}
                tone="bg-[linear-gradient(180deg,#ffe684_0%,#f8cc58_62%,#f0ba41_100%)] border-[#fff1b5] shadow-[inset_0_3px_6px_rgba(255,255,255,0.72),inset_0_-3px_0_rgba(176,120,22,0.22),0_6px_14px_rgba(240,186,65,0.28)]"
                onClick={() => setView("memo")}
              />
              <Tile
                icon={<MenuIconBag className="h-12 w-12" />}
                label={t("menu.items")}
                tone="bg-[linear-gradient(180deg,#88eab5_0%,#5cd494_62%,#48c484_100%)] border-[#b3f5d0] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(32,136,80,0.22),0_6px_14px_rgba(72,196,132,0.28)]"
                onClick={() => setView("items")}
              />
              <Tile
                icon={<MenuIconTips className="h-12 w-12" />}
                label={t("menu.tips")}
                tone="bg-[linear-gradient(180deg,#ffafb6_0%,#f78893_62%,#ed7583_100%)] border-[#ffd1d6] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(176,58,74,0.22),0_6px_14px_rgba(237,117,131,0.28)]"
                onClick={() => setView("tips")}
                testid="menu-tips"
              />
              <Tile
                icon={<MenuIconWords className="h-12 w-12" />}
                label={t("menu.words")}
                tone="bg-[linear-gradient(180deg,#ffe07d_0%,#f6c352_62%,#ebb03c_100%)] border-[#ffedb0] shadow-[inset_0_3px_6px_rgba(255,255,255,0.72),inset_0_-3px_0_rgba(172,114,20,0.22),0_6px_14px_rgba(235,176,60,0.28)]"
                onClick={() => setView("words")}
                testid="menu-words"
              />
              <Tile
                icon={<MenuIconFoods className="h-12 w-12" />}
                label={t("menu.foods")}
                tone="bg-[linear-gradient(180deg,#ffbe84_0%,#f89c5d_62%,#ed8749_100%)] border-[#ffd8b5] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(174,84,28,0.22),0_6px_14px_rgba(237,135,73,0.28)]"
                onClick={() => setView("foods")}
                testid="menu-foods"
              />
              <Tile
                icon={<MenuIconCerts className="h-12 w-12" />}
                label={t("certShelf.title")}
                tone="bg-[linear-gradient(180deg,#ffe38a_0%,#f6c258_62%,#e8aa3a_100%)] border-[#fff0b8] shadow-[inset_0_3px_6px_rgba(255,255,255,0.72),inset_0_-3px_0_rgba(166,108,20,0.22),0_6px_14px_rgba(232,170,58,0.28)]"
                onClick={() => setView("certs")}
                testid="menu-certs"
              />
              {/* 受託の 案件の 資料（要求カード・要件定義書 など。作った あとで 出る） */}
              {marineGot.length > 0 && (
                <Tile
                  icon={
                    <span aria-hidden className="text-4xl">
                      📋
                    </span>
                  }
                  label={t("menu.marine")}
                  tone="bg-[linear-gradient(180deg,#a9c4e6_0%,#7fa3d2_62%,#6a90c4_100%)] border-[#cfe0f5] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(36,72,120,0.22),0_6px_14px_rgba(106,144,196,0.28)]"
                  onClick={() => setView("marine")}
                  testid="menu-marine"
                />
              )}
              <Tile
                icon={<MenuIconAvatar className="h-12 w-12" />}
                label={t("menu.avatar")}
                tone="bg-[linear-gradient(180deg,#d6b6ff_0%,#b78ef7_62%,#a276ec_100%)] border-[#e8d6ff] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(104,66,178,0.22),0_6px_14px_rgba(162,118,236,0.28)]"
                onClick={() => setView("avatar")}
                testid="menu-avatar"
              />
              <Tile
                icon={<MenuIconSettings className="h-12 w-12" />}
                label={t("menu.settings")}
                tone="bg-[linear-gradient(180deg,#9dd4ff_0%,#72b8f7_62%,#5ca3ec_100%)] border-[#c4e6ff] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(44,108,180,0.22),0_6px_14px_rgba(92,163,236,0.28)]"
                onClick={() => setSettings(true)}
              />
              <Tile
                icon={<MenuIconExit className="h-11 w-11" />}
                label={t("menu.quit")}
                tone="bg-[linear-gradient(180deg,#ffb4c4_0%,#f58ba3_62%,#e8748f_100%)] border-[#ffd4de] shadow-[inset_0_3px_6px_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(168,56,82,0.22),0_6px_14px_rgba(232,116,143,0.28)]"
                onClick={() => navigate("/stages")}
                note={t("menu.quitNote")}
              />
            </div>
          )}
          {view === "nmchat" && <NMChat mode="view" onDone={() => setView("list")} />}
          {view === "memo" && <MemoList />}
          {view === "marine" && <MarineShelf />}
          {view === "items" && (
            <div className="flex flex-col gap-3">
              {inventory.length === 0 && (
                <p className="text-cocoa font-bold">
                  <RubyText text={t("menu.empty")} />
                </p>
              )}
              {inventory.includes("icoca-pass") && (
                <div className="cream-box flex items-center gap-4 rounded-2xl p-4">
                  <IcocaPassImage className="w-56 shrink-0 rounded-xl shadow-lg sm:w-72" />
                  <div className="flex flex-col">
                    <span className="text-lg font-extrabold">
                      <RubyText text={t("item.icoca-pass")} />
                    </span>
                    <span className="text-cocoa font-bold">
                      <RubyText text={t("item.icoca-pass.detail")} />
                    </span>
                    <span className="font-extrabold">
                      <RubyText text={t("item.balance")} />: {balance.toLocaleString()}
                      <RubyText text={t("tm.yen")} />
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
          {view === "tips" &&
            (openWhy && whyById(openWhy) ? (
              <div className="grid place-items-center">
                <TipView
                  tip={whyById(openWhy)!}
                  label={t(isBasho(openWhy) ? "basho.label" : "why.label")}
                  testid="why"
                  onClose={() => setOpenWhy(null)}
                />
              </div>
            ) : openTip && TIPS[openTip] ? (
              <div className="grid place-items-center">
                <TipView tip={TIPS[openTip]} onClose={() => setOpenTip(null)} />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <WhyShelf onOpen={setOpenWhy} kind="basho" />
                <WhyShelf onOpen={setOpenWhy} kind="why" />
                {tipsSeen.length === 0 && (
                  <p className="text-cocoa font-bold">
                    <RubyText text={t("menu.empty")} />
                  </p>
                )}
                {tipsSeen.map((id) =>
                  TIPS[id] ? (
                    <button
                      key={id}
                      type="button"
                      className="btn btn-ghost justify-start text-left"
                      onClick={() => setOpenTip(id)}
                    >
                      <IconBulb className="text-sun h-5 w-5 shrink-0" />
                      <RubyText text={TIPS[id].title} />
                    </button>
                  ) : null,
                )}
              </div>
            ))}
          {view === "words" && <WordBook />}
          {view === "foods" && <FoodBook />}
          {view === "certs" && <CertShelf />}
          {view === "avatar" && (
            <AvatarEditor
              mode="free"
              // 会場で 着がえを 待って いる ときは、決定で メニューごと 閉じて ヘンディさんの 話に もどる
              onDone={() => (waitingOutfit ? onClose() : setView("list"))}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Tile({
  icon,
  label,
  tone,
  onClick,
  note,
  badge,
  testid,
}: {
  icon: React.ReactNode;
  label: string;
  tone: string;
  onClick: () => void;
  note?: string;
  /** 角の 赤い 札（未読の 知らせ）。 */
  badge?: string;
  testid?: string;
}) {
  return (
    <button
      type="button"
      className={`btn relative min-h-[112px] flex-col justify-center gap-1 rounded-[22px] border-[1.5px] px-2 py-2.5 text-center text-[15px] leading-snug text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.2)] hover:-translate-y-0.5 hover:brightness-105 sm:h-[118px] ${tone}`}
      onClick={onClick}
      data-testid={testid}
    >
      {badge && (
        <span
          className="absolute top-2 right-2 rounded-full bg-[#a63249] px-2.5 py-0.5 text-xs font-extrabold text-white shadow-xs"
          data-testid="menu-nmchat-badge"
        >
          <RubyText text={badge} />
        </span>
      )}
      <span className="drop-shadow-[0_2px_4px_rgba(0,0,0,0.16)]">{icon}</span>
      <span className="font-extrabold">
        <RubyText text={label} />
      </span>
      {note && (
        <span className="text-[9.5px] leading-[1.2] font-bold text-white/95">
          <RubyText text={note} />
        </span>
      )}
    </button>
  );
}

/**
 * 豆知識ずかんの 上に 出す たな。kind = why は「日本の なぜ？」（むらさき）、basho は「町の 場所」（桃色。スタンプ帳のように、
 * 見つけた 場所に 色が つく。docs/design/12_日本の3D素材.md §8）。見つけた ものは 開ける。まだの ものは「？？？」。
 */
function WhyShelf({ onOpen, kind }: { onOpen: (id: string) => void; kind: "why" | "basho" }) {
  const basho = kind === "basho";
  const list = basho ? BASHO : NAZE;
  const all = useGame((s) => s.whys);
  const found = all.filter((w) => isBasho(w) === basho);
  return (
    <div
      className={`col-span-full flex flex-col gap-2 rounded-2xl border-2 p-3 ${
        basho ? "border-[#f5bcd8] bg-[#fff0f7]" : "border-[#d9c3f0] bg-[#f6eeff]"
      }`}
      data-testid={basho ? "basho-shelf" : "why-shelf"}
      data-found={found.length}
    >
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-lg font-extrabold">
          {basho && <span aria-hidden="true">📍 </span>}
          <RubyText text={t(basho ? "basho.label" : "why.label")} />
        </span>
        <span className="text-cocoa font-extrabold">
          <RubyText
            text={t(basho ? "basho.found" : "why.found", { n: found.length, all: list.length })}
          />
        </span>
      </div>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t(basho ? "basho.hint" : "why.hint")} />
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map((w) =>
          found.includes(w.id) ? (
            <button
              key={w.id}
              type="button"
              className={`btn justify-start text-left ${basho ? "bg-[#ffd3e8] text-[#5a2340]" : "btn-ghost"}`}
              onClick={() => onOpen(w.id)}
              data-testid={`why-open-${w.id}`}
            >
              <RubyText text={w.title} />
            </button>
          ) : (
            <span
              key={w.id}
              className={`text-cocoa/60 grid min-h-11 place-items-center rounded-xl border-2 border-dashed font-extrabold ${
                basho ? "border-[#f5bcd8]" : "border-[#d9c3f0]"
              }`}
            >
              {t("why.unknown")}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** 修了証の ある ステージ（src/ui/Certificate.tsx の CERT と 同じ 並び。生活の ランチは 食べ物ずかんが 代わり）。 */
const CERT_SHELF: readonly { id: string; label: UiKey; retired?: boolean }[] = [
  { id: "stage1", label: "cert.stage" },
  { id: "stage2", label: "s2t.certStage" },
  { id: "kintai", label: "kintai.certStage" },
  { id: "horenso", label: "horenso.certStage" },
  { id: "yukyu", label: "yukyu.certStage" },
  { id: "toritsugi", label: "toritsugi.certStage", retired: true },
  { id: "stage3", label: "s2.certStage" },
  { id: "stage3-adv", label: "meetAdv.certStage" },
  { id: "aoba-seiri", label: "seiri.certStage" },
  { id: "aoba-miseru", label: "miseru.certStage" },
  { id: "aoba-uchiawase", label: "uchiawase.certStage" },
  { id: "aoba-kokai", label: "kokai.certStage" },
  { id: "sekkei", label: "sekkei.certStage" },
  { id: "nippo", label: "nippo.certStage" },
  { id: "review", label: "review.certStage" },
  { id: "test", label: "test.certStage" },
  { id: "youken", label: "youken.certStage" },
  { id: "mitsumori", label: "mitsumori.certStage" },
  { id: "denwa", label: "denwa.certStage" },
  { id: "mail", label: "nittei.certStage" },
  { id: "security", label: "security.certStage" },
  { id: "security2", label: "security2.certStage" },
  { id: "irai", label: "irai.certStage" },
  { id: "ticket", label: "tkt.certStage" },
  { id: "shitsumon", label: "shitsumon.certStage" },
  { id: "denwa-adv", label: "denwaAdv.certStage" },
  { id: "shitsumon-adv", label: "shitsumonAdv.certStage" },
  { id: "shogai", label: "shogai.certStage" },
  { id: "nomikai", label: "nomikai.certStage" },
  { id: "nomikai-adv", label: "nomikaiAdv.certStage" },
  { id: "kaerimichi", label: "kaerimichi.certStage" },
  { id: "ame", label: "ame.certStage" },
  { id: "konbini", label: "konbini.certStage" },
  { id: "supermarket", label: "supermarket.certStage" },
  { id: "kusuri", label: "kusuri.certStage" },
  { id: "byoin", label: "byoin.certStage" },
  { id: "yakusho", label: "yakusho.certStage" },
  { id: "ginko", label: "ginko.certStage" },
  { id: "hyakkin", label: "hyakkin.certStage" },
  { id: "hanko", label: "hanko.certStage" },
  { id: "gomi", label: "gomi.certStage" },
  { id: "kyoto", label: "kyoto.certStage" },
  { id: "hanami", label: "hanami.certStage" },
  { id: "matsuri", label: "matsuri.certStage" },
  { id: "bonenkai", label: "bonenkai.certStage" },
  { id: "hatsumode", label: "hatsumode.certStage" },
  { id: "nara", label: "nara.certStage" },
  { id: "kobe", label: "kobe.certStage" },
  { id: "bosai", label: "bosai.certStage" },
  { id: "taifu", label: "taifu.certStage" },
  { id: "shucho", label: "shucho.certStage" },
  { id: "nenmatsu", label: "nenmatsu.certStage" },
  { id: "yubin", label: "yubin.certStage" },
  { id: "ems", label: "ems.certStage" },
  { id: "skillsheet", label: "skillsheet.certStage" },
  { id: "hajimete", label: "hajimete.certStage" },
  { id: "shiyosho", label: "shiyosho.certStage" },
  { id: "shokudo", label: "shokudo.certStage" },
  { id: "card", label: "card.certStage" },
  { id: "kisha", label: "kisha.certStage" },
  { id: "kyuryo", label: "kyuryo.certStage" },
  { id: "keihi", label: "keihi.certStage" },
  { id: "kenshin", label: "kenshin.certStage" },
  { id: "heya", label: "heya.certStage" },
  { id: "ido-shiru", label: "idoShiru.certStage" },
  { id: "ido-chosa", label: "idoChosa.certStage" },
  { id: "ido-kikaku", label: "idoKikaku.certStage" },
  { id: "ido-compe", label: "idoCompe.certStage" },
  { id: "ido-release", label: "idoRelease.certStage" },
];

/**
 * 修了証の たな（07 の E3）。クリアした ステージの 修了証を あとで 開ける。まだの ステージは「？」。
 * メニューと ステージ選択の 両方から 開く。修了証は Certificate を そのまま 使う。
 */
export function CertShelf() {
  const stages = useGame((s) => s.stages);
  const inkan = useGame((s) => s.inkan);
  const [open, setOpen] = useState<string | null>(null);
  if (open)
    return (
      <div className="grid place-items-center">
        <Certificate stageId={open} onClose={() => setOpen(null)} backKey="certShelf.back" />
      </div>
    );
  // コースから 外した ステージ（retired）は、前に クリアした 人の たなに だけ 出す
  const shelf = CERT_SHELF.filter((c) => !c.retired || stages[c.id]?.cleared);
  const got = shelf.filter((c) => stages[c.id]?.cleared).length;
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border-2 border-[#e0c47a] bg-[#fff8e2] p-3"
      data-testid="cert-shelf"
      data-got={got}
    >
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-lg font-extrabold">
          <RubyText text={t("certShelf.title")} />
        </span>
        <span className="text-cocoa font-extrabold">
          {got} / {shelf.length}
        </span>
      </div>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("certShelf.lead")} />
      </p>
      {/* 自分の 印鑑（はんこの 店で 作った 人だけ。docs/design/27_買い物と印鑑.md §5） */}
      {inkan && (
        <div
          className="flex items-center gap-3 rounded-xl bg-white px-3 py-2"
          data-testid="my-inkan"
        >
          <InkanMark spec={inkan} size={64} />
          <p className="text-sm font-extrabold">
            <RubyText text={t("inkan.shelf")} />
          </p>
        </div>
      )}
      {/* たなの 板（3つずつ）。クリアした ものは 金の わくの 修了証、まだの ものは「？」 */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 border-b-8 border-[#c89a5a] pb-2 sm:grid-cols-3">
        {shelf.map((c) => {
          const p = stages[c.id];
          return p?.cleared ? (
            <button
              key={c.id}
              type="button"
              className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border-4 border-[#e0b84c] bg-[linear-gradient(135deg,#fffdf6,#eefaf2)] px-2 py-2 text-center shadow transition hover:-translate-y-0.5"
              onClick={() => setOpen(c.id)}
              data-testid={`cert-shelf-${c.id}`}
              data-got="true"
            >
              <span aria-hidden className="text-2xl leading-none">
                📜
              </span>
              <span className="text-ink text-sm leading-snug font-extrabold">
                <RubyText text={t(c.label)} />
              </span>
              {p.clearedAt && (
                <span className="text-cocoa text-xs font-bold">{p.clearedAt.slice(0, 10)}</span>
              )}
            </button>
          ) : (
            <span
              key={c.id}
              className="text-cocoa/60 grid min-h-24 place-items-center rounded-xl border-2 border-dashed border-[#d9bf86] text-3xl font-black"
              data-testid={`cert-shelf-${c.id}`}
              data-got="false"
            >
              {t("certShelf.unknown")}
            </span>
          );
        })}
      </div>
    </div>
  );
}
