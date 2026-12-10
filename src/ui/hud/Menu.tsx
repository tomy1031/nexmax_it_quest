import { useState } from "react";
import { useLocation } from "wouter";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import {
  IconBag,
  IconBook,
  IconBulb,
  IconChat,
  IconClose,
  IconExit,
  IconGear,
  IconMap,
  IconMemo,
  IconShirt,
} from "@/ui/icons";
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
      className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-[#3b2c23]/45 p-3"
      data-testid="menu"
    >
      {/* 設定は、ページを移らず上に重ねて開く（閉じたら同じ場面にもどる） */}
      {settings && (
        <div className="absolute inset-0 z-40" data-testid="menu-settings">
          <SettingsScreen onClose={() => setSettings(false)} />
        </div>
      )}
      <div
        className={`glass-rainbow pop text-ink flex max-h-full w-full flex-col gap-4 overflow-hidden rounded-[32px] p-5 ${view === "avatar" ? "max-w-6xl" : "max-w-4xl"}`}
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-2xl font-extrabold">
            <span className="inline-block h-3.5 w-3.5 rounded-full bg-[linear-gradient(135deg,#30c286,#39a8f0)]" />
            <RubyText text={t("menu.title")} />
          </h2>
          <button
            type="button"
            className="btn btn-ghost px-3"
            onClick={back}
            data-testid="menu-close"
          >
            <IconClose className="h-5 w-5" />
            <RubyText text={t("hud.close")} />
          </button>
        </div>

        <div className="pretty-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
          {view === "list" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Tile
                icon={<IconChat className="h-8 w-8" />}
                label={t("menu.nmchat")}
                tone="bg-[linear-gradient(180deg,#2fa0b8,#1f6f84)] border-[#195a6b] shadow-[inset_0_2px_0_rgba(255,255,255,0.34),0_4px_0_#144654]"
                onClick={() => setView("nmchat")}
              />
              <Tile
                icon={<IconMap className="h-8 w-8" />}
                label={t("menu.routemap")}
                tone="bg-[linear-gradient(180deg,#3da4f0,#1f74b8)] border-[#185d94] shadow-[inset_0_2px_0_rgba(255,255,255,0.34),0_4px_0_#124a76]"
                onClick={() => setView("routemap")}
              />
              <Tile
                icon={<IconMemo className="h-8 w-8" />}
                label={t("menu.memo")}
                tone="bg-[linear-gradient(180deg,#e09830,#b8721b)] border-[#915a16] shadow-[inset_0_2px_0_rgba(255,255,255,0.32),0_4px_0_#744710]"
                onClick={() => setView("memo")}
              />
              <Tile
                icon={<IconBag className="h-8 w-8" />}
                label={t("menu.items")}
                tone="bg-[linear-gradient(180deg,#35c288,#1d9262)] border-[#17724c] shadow-[inset_0_2px_0_rgba(255,255,255,0.34),0_4px_0_#11583a]"
                onClick={() => setView("items")}
              />
              <Tile
                icon={<IconBulb className="h-8 w-8" />}
                label={t("menu.tips")}
                tone="bg-[linear-gradient(180deg,#ee6f82,#cf4b60)] border-[#a83b4c] shadow-[inset_0_2px_0_rgba(255,255,255,0.34),0_4px_0_#852e3c]"
                onClick={() => setView("tips")}
                testid="menu-tips"
              />
              <Tile
                icon={<IconBook className="h-8 w-8" />}
                label={t("menu.words")}
                tone="bg-[linear-gradient(180deg,#b8872c,#845e1a)] border-[#634714] shadow-[inset_0_2px_0_rgba(255,255,255,0.3),0_4px_0_#4c360f]"
                onClick={() => setView("words")}
                testid="menu-words"
              />
              <Tile
                icon={
                  <span className="text-3xl leading-none" aria-hidden>
                    🍱
                  </span>
                }
                label={t("menu.foods")}
                tone="bg-[linear-gradient(180deg,#e57b45,#bf5626)] border-[#974520] shadow-[inset_0_2px_0_rgba(255,255,255,0.32),0_4px_0_#773518]"
                onClick={() => setView("foods")}
                testid="menu-foods"
              />
              <Tile
                icon={
                  <span className="text-3xl leading-none" aria-hidden>
                    📜
                  </span>
                }
                label={t("certShelf.title")}
                tone="bg-[linear-gradient(180deg,#c99622,#8e670f)] border-[#6e500b] shadow-[inset_0_2px_0_rgba(255,255,255,0.3),0_4px_0_#543d09]"
                onClick={() => setView("certs")}
                testid="menu-certs"
              />
              <Tile
                icon={<IconShirt className="h-8 w-8" />}
                label={t("menu.avatar")}
                tone="bg-[linear-gradient(180deg,#cf6fa3,#a8487b)] border-[#873862] shadow-[inset_0_2px_0_rgba(255,255,255,0.32),0_4px_0_#6b2b4d]"
                onClick={() => setView("avatar")}
              />
              <Tile
                icon={<IconGear className="h-8 w-8" />}
                label={t("menu.settings")}
                tone="bg-[linear-gradient(180deg,#7c6354,#5e483c)] border-[#4a382e] shadow-[inset_0_2px_0_rgba(255,255,255,0.24),0_4px_0_#392b23]"
                onClick={() => setSettings(true)}
              />
              <Tile
                icon={<IconExit className="h-8 w-8" />}
                label={t("menu.quit")}
                tone="bg-[#4e5d6c] border-[#3b4754] shadow-[0_4px_0_#2d3640]"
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
      className={`btn flex-col gap-2 rounded-[22px] border-2 py-5 text-lg text-white hover:brightness-105 ${tone}`}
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
