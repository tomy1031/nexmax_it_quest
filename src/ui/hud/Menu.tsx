import { BtnIcon } from "@/ui/BtnIcon";
import { LoadingStrip } from "@/ui/LoadingMeter";
import { useState } from "react";
import { useLocation } from "wouter";
import { outfitEvent } from "@/lib/outfit";
import { isStageHidden } from "@/app/stage-order";
import { useWhyList } from "@/app/use-whys";
import { useAppSettings } from "@/lib/app-settings";
import { useGame } from "@/lib/store";
import { experienceSkip, AME_DELAY_SECTION } from "@/lib/stage-experiences";
import { mustStopAt } from "@/stages/lock-gate";
import ame from "@content/stages/ame.json";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";
import { IconClose } from "@/ui/icons";
import { APPS, MenuBook, type App, type AppId } from "@/ui/hud/MenuBook";
import { NMChat } from "@/ui/hud/NMChat";
import { useIssueNotices } from "@/lib/issue-notices";
import { CommuteGuide } from "@/ui/hud/CommuteGuide";
import { MarineShelf } from "@/ui/hud/MarineViews";
import { MemoList } from "@/ui/hud/MemoPanel";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { wornNow } from "@/stages/wear";
import { TIPS, TipView } from "@/ui/hud/TipCard";
import { TipShelf } from "@/ui/hud/TipShelf";
import { useMarine } from "@/lib/marine";
import { isBasho, whyById } from "@/lib/whys";
import { WordBook } from "@/ui/hud/WordBook";
import { FoodBook } from "@/ui/hud/FoodMenu";
import { SettingsScreen } from "@/app/SettingsScreen";
import { IcocaPassImage } from "@/ui/IcocaPassImage";
import { Certificate } from "@/ui/Certificate";
import { InkanMark } from "@/ui/InkanMark";

type View = "list" | Exclude<AppId, "settings" | "quit">;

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
    useGame
      .getState()
      .setSkippedExperiences("ame", [...new Set([...(saved?.skippedExperiences ?? []), start])]);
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
        className="veil pointer-events-auto absolute inset-0 z-30 grid place-items-center p-2"
        data-testid="menu"
      >
        <CommuteGuide onDone={initialMap ? onClose : back} />
      </div>
    );
  }

  const open = (app: AppId) => {
    if (app === "settings") setSettings(true);
    else if (app === "quit") navigate("/stages");
    else setView(app);
  };
  const closeButton = (
    <button
      type="button"
      className={
        view === "list"
          ? "close-round mbook-close"
          : "close-round absolute -top-4 -right-3 z-10 max-sm:right-0"
      }
      onClick={back}
      aria-label={t("hud.close")}
      title={t("hud.close")}
      data-testid="menu-close"
    >
      <IconClose className="h-5 w-5" />
    </button>
  );

  return (
    <div
      className={`veil pointer-events-auto absolute inset-0 z-30 grid place-items-center overflow-hidden ${view === "list" ? "mbook-veil" : "p-3"}`}
      data-testid="menu"
    >
      {skipPending && <LoadingStrip />}
      {/* 設定は、ページを移らず上に重ねて開く（閉じたら同じ場面にもどる） */}
      {settings && (
        <div className="absolute inset-0 z-40" data-testid="menu-settings">
          <SettingsScreen onClose={() => setSettings(false)} />
        </div>
      )}
      {view === "list" ? (
        <div className="mbook slide-up">
          <MenuBook
            marine={marineGot.length > 0}
            unread={issueNoticeCount}
            onOpen={open}
            skip={
              skip && (
                <div className="mbook-skip">
                  <button
                    type="button"
                    className="btn btn-sub shrink-0"
                    data-testid="skip-stage-experience"
                    disabled={skipPending}
                    onClick={() => void skipExperience()}
                  >
                    <BtnIcon name={skip === "later" ? "clock" : "next"} />
                    <RubyText
                      text={t(skip === "later" ? "experience.later" : "experience.rainSkip")}
                    />
                  </button>
                  <span role="status">
                    <RubyText text={t(skipBlocked ? "experience.locked" : "experience.note")} />
                  </span>
                </div>
              )
            }
          />
          {closeButton}
        </div>
      ) : (
        <div
          className={`pop glass-rainbow phone:mt-3 phone:max-h-[calc(var(--app-h)-3rem)] low:max-h-[calc(var(--app-h)-1.25rem)] low:pt-5 low:pb-1 low:mt-2 relative flex max-h-[88vh] w-full flex-col rounded-[var(--r-card)] pt-6 pb-4 ${view === "avatar" ? "max-w-6xl" : "max-w-4xl"}`}
        >
          <MenuTitle app={APPS.find((a) => a.id === view)!} />
          {closeButton}
          <div className="pretty-scroll phone:px-3 min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4 sm:px-7">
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
                      {balance > 0 && (
                        <span className="font-extrabold">
                          <RubyText text={t("item.balance")} />: {balance.toLocaleString()}
                          <RubyText text={t("tm.yen")} />
                        </span>
                      )}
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
                  <TipShelf onOpen={setOpenTip} />
                  {tipsSeen.length === 0 && (
                    <p className="text-cocoa font-bold">
                      <RubyText text={t("menu.empty")} />
                    </p>
                  )}
                  {tipsSeen.map((id) =>
                    TIPS[id] && !TIPS[id].shelf ? (
                      <button
                        key={id}
                        type="button"
                        className="pick-card items-center text-left"
                        onClick={() => setOpenTip(id)}
                      >
                        <EmojiPic ch="💡" className="text-xl" />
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
      )}
    </div>
  );
}

/** 開いた アプリの 名札（カードの 左上）。 */
function MenuTitle({ app }: { app: App }) {
  return (
    <h2 className="absolute -top-5 left-5 z-10">
      <span className="name-tag bg-[#1f7a86]">
        <RubyText text={t(app.label)} />
      </span>
    </h2>
  );
}

/**
 * 豆知識ずかんの 上に 出す たな。kind = why は「日本の なぜ？」（むらさき）、basho は「町の 場所」（桃色。スタンプ帳のように、
 * 見つけた 場所に 色が つく。docs/design/12_日本の3D素材.md §8）。見つけた ものは 開ける。まだの ものは「？？？」。
 */
function WhyShelf({ onOpen, kind }: { onOpen: (id: string) => void; kind: "why" | "basho" }) {
  const basho = kind === "basho";
  const { list, found } = useWhyList(kind);
  const all = useGame((s) => s.whys);
  return (
    <div
      className="cream-box col-span-full flex flex-col gap-2 rounded-[var(--r-box)] p-4"
      data-testid={basho ? "basho-shelf" : "why-shelf"}
      data-found={found}
    >
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-lg font-extrabold">
          <EmojiPic ch={basho ? "📍" : "❓"} />{" "}
          <RubyText text={t(basho ? "basho.label" : "why.label")} />
        </span>
        <span className="text-cocoa font-extrabold">
          <RubyText text={t(basho ? "basho.found" : "why.found", { n: found, all: list.length })} />
        </span>
      </div>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t(basho ? "basho.hint" : "why.hint")} />
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map((w) =>
          all.includes(w.id) ? (
            <button
              key={w.id}
              type="button"
              className="pick-card items-center text-left"
              onClick={() => onOpen(w.id)}
              data-testid={`why-open-${w.id}`}
            >
              <RubyText text={w.title} />
            </button>
          ) : (
            <span key={w.id} className="slot-empty min-h-12">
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
  { id: "kintai", label: "kintai.certStage", retired: true },
  { id: "horenso", label: "horenso.certStage" },
  { id: "yukyu", label: "yukyu.certStage" },
  { id: "toritsugi", label: "toritsugi.certStage", retired: true },
  { id: "stage3", label: "s2.certStage" },
  { id: "stage3-adv", label: "meetAdv.certStage", retired: true },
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
  { id: "ticket2", label: "tkt2.certStage" },
  { id: "shitsumon", label: "shitsumon.certStage" },
  { id: "denwa-adv", label: "denwaAdv.certStage" },
  { id: "shitsumon-adv", label: "shitsumonAdv.certStage" },
  { id: "shogai", label: "shogai.certStage" },
  { id: "mittsu", label: "mittsu.certStage" },
  { id: "nomikai", label: "nomikai.certStage" },
  { id: "nomikai-adv", label: "nomikaiAdv.certStage" },
  { id: "kaerimichi", label: "kaerimichi.certStage" },
  { id: "ame", label: "ame.certStage" },
  { id: "konbini", label: "konbini.certStage" },
  { id: "supermarket", label: "supermarket.certStage" },
  { id: "kusuri", label: "kusuri.certStage" },
  { id: "byoin", label: "byoin.certStage" },
  { id: "yakusho", label: "yakusho.certStage", retired: true },
  { id: "ginko", label: "ginko.certStage", retired: true },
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
  { id: "nenmatsu", label: "nenmatsu.certStage", retired: true },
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
  const openUntil = useAppSettings((s) => s.openUntil);
  const [open, setOpen] = useState<string | null>(null);
  if (open)
    return (
      <div className="grid place-items-center">
        <Certificate stageId={open} onClose={() => setOpen(null)} backKey="certShelf.back" />
      </div>
    );
  // コースから 外した ステージ（retired）は、前に クリアした 人の たなに だけ 出す
  // 先生が 隠した ステージも 同じ（まだの 人の たなに 空きを 出さない）
  const shelf = CERT_SHELF.filter(
    (c) => (!c.retired && !isStageHidden(openUntil, c.id)) || stages[c.id]?.cleared,
  );
  const got = shelf.filter((c) => stages[c.id]?.cleared).length;
  return (
    <div className="flex flex-col gap-3" data-testid="cert-shelf" data-got={got}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-lg font-extrabold">
          <RubyText text={t("certShelf.title")} />
        </span>
        <span className="tag tag-green tabular-nums">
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
      {/* クリアした ものは 白い 札、まだの ものは「？」の 空き */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {shelf.map((c) => {
          const p = stages[c.id];
          return p?.cleared ? (
            <button
              key={c.id}
              type="button"
              className="pick-card min-h-28 flex-col items-center justify-center gap-1 text-center"
              onClick={() => setOpen(c.id)}
              data-testid={`cert-shelf-${c.id}`}
              data-got="true"
            >
              <span aria-hidden className="text-3xl leading-none">
                <EmojiPic ch="📜" />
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
              className="slot-empty min-h-28 text-3xl font-black"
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
