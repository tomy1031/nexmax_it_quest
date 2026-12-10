import { useState } from "react";
import { useLocation } from "wouter";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { IconBulb, IconClose, IconExit, IconGear, IconShirt } from "@/ui/icons";
import { NMChat } from "@/ui/hud/NMChat";
import { RouteMap } from "@/ui/hud/RouteMap";
import { MemoList } from "@/ui/hud/MemoPanel";
import { AvatarEditor } from "@/ui/hud/AvatarPanel";
import { TIPS, TipView } from "@/ui/hud/TipCard";
import { WHYS, whyById } from "@/lib/whys";
import { WordBook } from "@/ui/hud/WordBook";
import { FoodBook } from "@/ui/hud/FoodMenu";
import { SettingsScreen } from "@/app/SettingsScreen";
import { IcocaPassImage } from "@/ui/IcocaPassImage";
import { Certificate } from "@/ui/Certificate";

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
  | "certs";

/** いつでも開けるメニュー（企画メモ「メニューから NMChat・路線図をいつでも確認可能に」）。 */
export function Menu({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<View>("list");
  const [, navigate] = useLocation();
  const inventory = useGame((s) => s.inventory);
  const balance = useGame((s) => s.icocaBalance);
  const tipsSeen = useGame((s) => s.tipsSeen);
  const [openTip, setOpenTip] = useState<string | null>(null);
  const [openWhy, setOpenWhy] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);

  const back = () => (view === "list" ? onClose() : setView("list"));

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-30 grid place-items-center p-3"
      style={{
        backgroundColor: "rgba(234, 246, 255, 0.82)",
        backgroundImage:
          "linear-gradient(rgba(255,255,255,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.55) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
      data-testid="menu"
    >
      {/* 設定は、ページを移らず上に重ねて開く（閉じたら同じ場面にもどる） */}
      {settings && (
        <div className="absolute inset-0 z-40" data-testid="menu-settings">
          <SettingsScreen onClose={() => setSettings(false)} />
        </div>
      )}
      <div
        className={`glass-rainbow pop text-ink relative mt-8 flex max-h-[86vh] w-full flex-col gap-4 overflow-visible rounded-[34px] px-6 pt-12 pb-6 ${view === "avatar" ? "max-w-6xl" : "max-w-4xl"}`}
      >
        {/* 上部中央：nanobanana 3 の 虹＋ふわふわ雲の かざり */}
        <div className="pointer-events-none absolute -top-15 left-1/2 flex -translate-x-1/2 flex-col items-center">
          <img
            src={`${import.meta.env.BASE_URL}img/ui/menu-rainbow-arch.webp`}
            alt=""
            className="h-24 w-auto drop-shadow-[0_4px_10px_rgba(74,52,38,0.16)]"
          />
          <h2 className="text-ink relative z-10 -mt-9 rounded-full bg-[#fffdf8]/95 px-6 py-0.5 text-2xl font-extrabold shadow-xs">
            <RubyText text={t("menu.title")} />
          </h2>
        </div>

        {/* 右上：コーラルピンクの ぷっくりとじるボタン */}
        <button
          type="button"
          className="btn btn-coral absolute -top-4 -right-3 z-10 rounded-full px-4 py-1.5 text-sm"
          onClick={back}
          data-testid="menu-close"
        >
          <IconClose className="h-4 w-4" />
          <RubyText text={t("hud.close")} />
        </button>

        <div className="pretty-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
          {view === "list" && (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-chat.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(22,126,136,0.28)]"
                  />
                }
                label={t("menu.nmchat")}
                tone="bg-[linear-gradient(180deg,#82eae6_0%,#53cfd4_55%,#39b9c4_100%)] border-[#2fa3b0] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(24,120,132,0.18),0_5px_0_#278e9a,0_10px_18px_rgba(57,185,196,0.26)]"
                onClick={() => setView("nmchat")}
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-map.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(32,110,192,0.28)]"
                  />
                }
                label={t("menu.routemap")}
                tone="bg-[linear-gradient(180deg,#84d6ff_0%,#54b3fa_55%,#3c99ed_100%)] border-[#3184d4] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(24,96,174,0.18),0_5px_0_#2972b8,0_10px_18px_rgba(60,153,237,0.26)]"
                onClick={() => setView("routemap")}
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-memo.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(168,108,16,0.26)]"
                  />
                }
                label={t("menu.memo")}
                tone="bg-[linear-gradient(180deg,#ffe87c_0%,#f9c94e_55%,#ebb132_100%)] border-[#d19621] shadow-[inset_0_3px_0_rgba(255,255,255,0.72),inset_0_-3px_0_rgba(168,108,14,0.18),0_5px_0_#b88116,0_10px_18px_rgba(235,177,50,0.28)]"
                onClick={() => setView("memo")}
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-bag.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(24,132,78,0.26)]"
                  />
                }
                label={t("menu.items")}
                tone="bg-[linear-gradient(180deg,#86eeb5_0%,#52d48f_55%,#38be7c_100%)] border-[#2ca368] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(20,122,70,0.18),0_5px_0_#238a56,0_10px_18px_rgba(56,190,124,0.26)]"
                onClick={() => setView("items")}
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-tip.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(176,54,70,0.26)]"
                  />
                }
                label={t("menu.tips")}
                tone="bg-[linear-gradient(180deg,#ffb0ba_0%,#f78191_55%,#eb6c80_100%)] border-[#d4576b] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(164,46,66,0.18),0_5px_0_#ba475a,0_10px_18px_rgba(235,108,128,0.26)]"
                onClick={() => setView("tips")}
                testid="menu-tips"
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-words.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(166,104,14,0.26)]"
                  />
                }
                label={t("menu.words")}
                tone="bg-[linear-gradient(180deg,#ffe178_0%,#f6bf49_55%,#e8a730_100%)] border-[#cf8e1d] shadow-[inset_0_3px_0_rgba(255,255,255,0.72),inset_0_-3px_0_rgba(164,102,12,0.18),0_5px_0_#b57a14,0_10px_18px_rgba(232,167,48,0.28)]"
                onClick={() => setView("words")}
                testid="menu-words"
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-food.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(168,72,22,0.26)]"
                  />
                }
                label={t("menu.foods")}
                tone="bg-[linear-gradient(180deg,#ffc082_0%,#f89756_55%,#eb803f_100%)] border-[#d16a2c] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(164,74,20,0.18),0_5px_0_#b55921,0_10px_18px_rgba(235,128,63,0.26)]"
                onClick={() => setView("foods")}
                testid="menu-foods"
              />
              <Tile
                icon={
                  <img
                    src={`${import.meta.env.BASE_URL}img/ui/menu-cert.webp`}
                    alt=""
                    className="h-13 w-13 object-contain drop-shadow-[0_3px_5px_rgba(164,104,20,0.26)]"
                  />
                }
                label={t("certShelf.title")}
                tone="bg-[linear-gradient(180deg,#ffe485_0%,#f5c052_55%,#e6a637_100%)] border-[#cc8d22] shadow-[inset_0_3px_0_rgba(255,255,255,0.72),inset_0_-3px_0_rgba(160,102,16,0.18),0_5px_0_#b07818,0_10px_18px_rgba(230,166,55,0.26)]"
                onClick={() => setView("certs")}
                testid="menu-certs"
              />
              <Tile
                icon={
                  <IconShirt className="h-10 w-10 drop-shadow-[0_2px_4px_rgba(98,58,176,0.28)]" />
                }
                label={t("menu.avatar")}
                tone="bg-[linear-gradient(180deg,#d6b6ff_0%,#b48bf5_55%,#9d71e8_100%)] border-[#8458cf] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(104,64,180,0.18),0_5px_0_#7146b8,0_10px_18px_rgba(157,113,232,0.26)]"
                onClick={() => setView("avatar")}
              />
              <Tile
                icon={
                  <IconGear className="h-10 w-10 drop-shadow-[0_2px_4px_rgba(40,104,186,0.28)]" />
                }
                label={t("menu.settings")}
                tone="bg-[linear-gradient(180deg,#9bd4ff_0%,#6cb2f5_55%,#539be8_100%)] border-[#3f84cf] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(38,98,172,0.18),0_5px_0_#3471b5,0_10px_18px_rgba(83,155,232,0.26)]"
                onClick={() => setSettings(true)}
              />
              <Tile
                icon={
                  <IconExit className="h-10 w-10 drop-shadow-[0_2px_4px_rgba(170,60,82,0.28)]" />
                }
                label={t("menu.quit")}
                tone="bg-[linear-gradient(180deg,#ffb2c4_0%,#f5829b_55%,#e86c87_100%)] border-[#cf5570] shadow-[inset_0_3px_0_rgba(255,255,255,0.68),inset_0_-3px_0_rgba(164,48,74,0.18),0_5px_0_#b5455e,0_10px_18px_rgba(232,108,135,0.26)]"
                onClick={() => navigate("/stages")}
                note={t("menu.quitNote")}
              />
            </div>
          )}
          {view === "nmchat" && <NMChat mode="view" onDone={() => setView("list")} />}
          {view === "routemap" && (
            <div className="rounded-2xl border-2 border-[#e6d4b3] bg-white p-2">
              <RouteMap />
            </div>
          )}
          {view === "memo" && <MemoList />}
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
                  label={t("why.label")}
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
                <WhyShelf onOpen={setOpenWhy} />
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
          {view === "avatar" && <AvatarEditor mode="free" onDone={() => setView("list")} />}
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
  testid,
}: {
  icon: React.ReactNode;
  label: string;
  tone: string;
  onClick: () => void;
  note?: string;
  testid?: string;
}) {
  return (
    <button
      type="button"
      className={`btn flex-col gap-2 rounded-[22px] border-2 py-5 text-lg text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.22)] hover:brightness-105 ${tone}`}
      onClick={onClick}
      data-testid={testid}
    >
      {icon}
      <RubyText text={label} />
      {note && (
        <span className="text-xs font-bold text-white/95">
          <RubyText text={note} />
        </span>
      )}
    </button>
  );
}

/** 豆知識ずかんの 上に 出す「日本の なぜ？」の たな。見つけた ものは 開ける。まだの ものは「？？？」。 */
function WhyShelf({ onOpen }: { onOpen: (id: string) => void }) {
  const found = useGame((s) => s.whys);
  return (
    <div
      className="col-span-full flex flex-col gap-2 rounded-2xl border-2 border-[#d9c3f0] bg-[#f6eeff] p-3"
      data-testid="why-shelf"
      data-found={found.length}
    >
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-lg font-extrabold">
          <RubyText text={t("why.label")} />
        </span>
        <span className="text-cocoa font-extrabold">
          <RubyText text={t("why.found", { n: found.length, all: WHYS.length })} />
        </span>
      </div>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("why.hint")} />
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {WHYS.map((w) =>
          found.includes(w.id) ? (
            <button
              key={w.id}
              type="button"
              className="btn btn-ghost justify-start text-left"
              onClick={() => onOpen(w.id)}
              data-testid={`why-open-${w.id}`}
            >
              <RubyText text={w.title} />
            </button>
          ) : (
            <span
              key={w.id}
              className="text-cocoa/60 grid min-h-11 place-items-center rounded-xl border-2 border-dashed border-[#d9c3f0] font-extrabold"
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
const CERT_SHELF: readonly { id: string; label: UiKey }[] = [
  { id: "stage1", label: "cert.stage" },
  { id: "stage2", label: "s2t.certStage" },
  { id: "stage3", label: "s2.certStage" },
  { id: "nippo", label: "nippo.certStage" },
  { id: "review", label: "review.certStage" },
  { id: "denwa", label: "denwa.certStage" },
  { id: "shitsumon", label: "shitsumon.certStage" },
  { id: "shogai", label: "shogai.certStage" },
  { id: "nomikai", label: "nomikai.certStage" },
  { id: "nomikai-adv", label: "nomikaiAdv.certStage" },
  { id: "kaerimichi", label: "kaerimichi.certStage" },
  { id: "ame", label: "ame.certStage" },
  { id: "konbini", label: "konbini.certStage" },
  { id: "supermarket", label: "supermarket.certStage" },
  { id: "kusuri", label: "kusuri.certStage" },
  { id: "yakusho", label: "yakusho.certStage" },
  { id: "ginko", label: "ginko.certStage" },
];

/**
 * 修了証の たな（07 の E3）。クリアした ステージの 修了証を あとで 開ける。まだの ステージは「？」。
 * メニューと ステージ選択の 両方から 開く。修了証は Certificate を そのまま 使う。
 */
export function CertShelf() {
  const stages = useGame((s) => s.stages);
  const [open, setOpen] = useState<string | null>(null);
  if (open)
    return (
      <div className="grid place-items-center">
        <Certificate stageId={open} onClose={() => setOpen(null)} backKey="certShelf.back" />
      </div>
    );
  const got = CERT_SHELF.filter((c) => stages[c.id]?.cleared).length;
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
          {got} / {CERT_SHELF.length}
        </span>
      </div>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("certShelf.lead")} />
      </p>
      {/* たなの 板（3つずつ）。クリアした ものは 金の わくの 修了証、まだの ものは「？」 */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 border-b-8 border-[#c89a5a] pb-2 sm:grid-cols-3">
        {CERT_SHELF.map((c) => {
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
