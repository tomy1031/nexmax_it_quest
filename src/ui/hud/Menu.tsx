import { useState } from "react";
import { useLocation } from "wouter";
import { BASE_URL } from "@/lib/env";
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

/** 左の 列の 項目（アイコンの 丸の 色は、項目ごとの さし色）。 */
const ITEMS: readonly {
  view: Exclude<View, "list">;
  label: UiKey;
  tone: string;
  icon: React.ReactNode;
  testid?: string;
}[] = [
  {
    view: "nmchat",
    label: "menu.nmchat",
    tone: "bg-teal-btn",
    icon: <IconChat className="h-5 w-5" />,
  },
  {
    view: "routemap",
    label: "menu.routemap",
    tone: "bg-sky-btn",
    icon: <IconMap className="h-5 w-5" />,
  },
  {
    view: "memo",
    label: "menu.memo",
    tone: "bg-amber-btn",
    icon: <IconMemo className="h-5 w-5" />,
  },
  {
    view: "items",
    label: "menu.items",
    tone: "bg-leaf-btn",
    icon: <IconBag className="h-5 w-5" />,
  },
  {
    view: "tips",
    label: "menu.tips",
    tone: "bg-coral-btn",
    icon: <IconBulb className="h-5 w-5" />,
    testid: "menu-tips",
  },
  {
    view: "words",
    label: "menu.words",
    tone: "bg-grape-btn",
    icon: <IconBook className="h-5 w-5" />,
    testid: "menu-words",
  },
  { view: "foods", label: "menu.foods", tone: "bg-paper-3", icon: "🍱", testid: "menu-foods" },
  { view: "certs", label: "certShelf.title", tone: "bg-paper-3", icon: "📜", testid: "menu-certs" },
  {
    view: "avatar",
    label: "menu.avatar",
    tone: "bg-cocoa-btn",
    icon: <IconShirt className="h-5 w-5" />,
  },
];

/**
 * 中に 入れる 部品（NMChat・豆知識の カード・着がえ）は、それぞれ 自分の カードの わくを 持って いる。
 * メニューの カードの 中で 二重の わくに 見えない ように、ここで かげを 消し、高さを メニューの 中身に 合わせる。
 */
const FLAT_CHILD = "[&>*]:max-h-full [&>*]:shadow-none [&>*]:[animation:none]";
const BARE_CHILD =
  "[&>*]:h-full [&>*]:max-h-full [&>*]:max-w-none [&>*]:rounded-none [&>*]:border-0 [&>*]:bg-transparent [&>*]:bg-none [&>*]:p-0 [&>*]:shadow-none [&>*]:[animation:none]";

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
  // 着がえは 広い 場所が 要る ので、左の 列と 下の 帯を しまう
  const wide = view === "avatar";
  const now = ITEMS.find((i) => i.view === view);

  return (
    <div
      className="scrim fade-in pointer-events-auto absolute inset-0 z-30 grid place-items-center p-3"
      data-testid="menu"
    >
      {/* 設定は、ページを移らず上に重ねて開く（閉じたら同じ場面にもどる） */}
      {settings && (
        <div className="absolute inset-0 z-40" data-testid="menu-settings">
          <SettingsScreen onClose={() => setSettings(false)} />
        </div>
      )}
      <div className="glass-light pop text-ink flex h-[min(100%,700px)] w-full max-w-6xl flex-col overflow-hidden rounded-[28px]">
        <div className="panel-header justify-between py-2">
          <h2 className="flex min-w-0 items-center gap-2.5 text-2xl leading-[1.9] font-extrabold">
            <RubyText text={t("menu.title")} />
            {now && (
              <>
                <span aria-hidden className="text-white/70">
                  ›
                </span>
                <span className="truncate text-xl">
                  <RubyText text={t(now.label)} />
                </span>
              </>
            )}
          </h2>
          <button
            type="button"
            className="btn btn-sub min-h-11 px-4"
            onClick={back}
            data-testid="menu-close"
          >
            <IconClose className="h-5 w-5" />
            <RubyText text={t("hud.close")} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* 左: 項目の ボタン（選んだ 物は teal） */}
          {!wide && (
            <nav className="soft-scroll border-line bg-paper-2 flex w-60 shrink-0 flex-col gap-1.5 overflow-y-auto border-r-2 p-2.5">
              {ITEMS.map((it) => {
                const on = view === it.view;
                return (
                  <button
                    key={it.view}
                    type="button"
                    aria-current={on ? "page" : undefined}
                    className={`flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-2xl border-2 px-2.5 text-left text-lg leading-[1.7] font-extrabold transition ${
                      on
                        ? "border-teal-deep bg-teal-btn text-white shadow-[0_3px_0_var(--color-teal-deep)]"
                        : "card-btn rounded-2xl"
                    }`}
                    onClick={() => setView(it.view)}
                    data-testid={it.testid}
                  >
                    <span
                      aria-hidden
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl leading-none text-white ${on ? "bg-white/25" : it.tone}`}
                    >
                      {it.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <RubyText text={t(it.label)} />
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* 右: 中身（ここだけが たてに 動く） */}
          <div
            className={`min-h-0 min-w-0 flex-1 ${wide ? `overflow-hidden p-3 ${BARE_CHILD}` : `soft-scroll overflow-y-auto p-4 ${view === "nmchat" ? `${FLAT_CHILD} [&>*]:h-full` : ""}`}`}
          >
            {view === "list" && (
              <div className="grid h-full place-items-center">
                <div className="flex max-w-md flex-col items-center gap-3 text-center">
                  <img
                    src={`${BASE_URL}img/nexmax/guide.webp`}
                    alt=""
                    className="bob h-32 w-32 object-contain"
                  />
                  <p className="text-xl leading-[2.1] font-extrabold">
                    <RubyText text={t("menu.pick")} />
                  </p>
                  <p className="cream-box text-cocoa rounded-2xl px-4 py-1.5 text-base leading-[2] font-bold">
                    <RubyText text={t("menu.quitNote")} />
                  </p>
                </div>
              </div>
            )}
            {view === "nmchat" && <NMChat mode="view" onDone={() => setView("list")} />}
            {view === "routemap" && (
              <div className="border-line bg-paper rounded-2xl border-2 p-2">
                <RouteMap />
              </div>
            )}
            {view === "memo" && <MemoList />}
            {view === "items" && (
              <div className="flex flex-col gap-3">
                {inventory.length === 0 && (
                  <p className="text-cocoa text-lg font-bold">
                    <RubyText text={t("menu.empty")} />
                  </p>
                )}
                {inventory.includes("icoca-pass") && (
                  <div className="cream-box flex items-center gap-4 rounded-2xl p-4">
                    <IcocaPassImage className="w-56 shrink-0 rounded-xl shadow-[0_6px_14px_rgb(var(--shadow-rgb)/0.22)] sm:w-72" />
                    <div className="flex flex-col gap-1">
                      <span className="text-xl leading-[1.9] font-extrabold">
                        <RubyText text={t("item.icoca-pass")} />
                      </span>
                      <span className="text-cocoa text-base leading-[1.9] font-bold">
                        <RubyText text={t("item.icoca-pass.detail")} />
                      </span>
                      <span className="text-lg leading-[1.9] font-extrabold">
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
                <div className={`grid place-items-center ${FLAT_CHILD}`}>
                  <TipView
                    tip={whyById(openWhy)!}
                    label={t("why.label")}
                    testid="why"
                    onClose={() => setOpenWhy(null)}
                  />
                </div>
              ) : openTip && TIPS[openTip] ? (
                <div className={`grid place-items-center ${FLAT_CHILD}`}>
                  <TipView tip={TIPS[openTip]} onClose={() => setOpenTip(null)} />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <WhyShelf onOpen={setOpenWhy} />
                  {tipsSeen.length === 0 && (
                    <p className="text-cocoa text-lg font-bold">
                      <RubyText text={t("menu.empty")} />
                    </p>
                  )}
                  {tipsSeen.map((id) =>
                    TIPS[id] ? (
                      <button
                        key={id}
                        type="button"
                        className="btn btn-amber min-h-[52px] justify-start text-left leading-[1.8]"
                        onClick={() => setOpenTip(id)}
                      >
                        <IconBulb className="h-5 w-5 shrink-0" />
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

        {/* 下: 大事で ない ボタンは ココア。みどりは「つづける」だけ */}
        {!wide && (
          <div className="border-line bg-paper-2 flex flex-wrap items-center gap-2.5 border-t-2 px-3 py-2.5">
            <button
              type="button"
              className="btn btn-sub min-h-[52px] px-4 text-lg"
              onClick={() => setSettings(true)}
            >
              <IconGear className="h-5 w-5" />
              <RubyText text={t("menu.settings")} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-[52px] px-4 text-lg"
              onClick={() => navigate("/stages")}
            >
              <IconExit className="h-5 w-5" />
              <RubyText text={t("menu.quit")} />
            </button>
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-[52px] px-8 text-xl"
              onClick={onClose}
              data-testid="menu-resume"
            >
              <RubyText text={t("menu.resume")} />
              <span aria-hidden className="next-nudge">
                ▶
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** 豆知識ずかんの 上に 出す「日本の なぜ？」の たな。見つけた ものは 開ける。まだの ものは「？？？」。 */
function WhyShelf({ onOpen }: { onOpen: (id: string) => void }) {
  const found = useGame((s) => s.whys);
  return (
    <div
      className="border-grape-btn/35 bg-grape-soft col-span-full flex flex-col gap-2 rounded-2xl border-2 p-3"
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
      <p className="text-cocoa text-base leading-[1.9] font-bold">
        <RubyText text={t("why.hint")} />
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {WHYS.map((w) =>
          found.includes(w.id) ? (
            <button
              key={w.id}
              type="button"
              className="btn min-h-[52px] justify-start text-left leading-[1.8] [--b-bot:var(--color-grape-btn)] [--b-edge:color-mix(in_srgb,var(--color-grape-deep),black_22%)] [--b-glow:90_60_140] [--b-line:var(--color-grape-deep)] [--b-top:color-mix(in_srgb,var(--color-grape-btn),white_16%)]"
              onClick={() => onOpen(w.id)}
              data-testid={`why-open-${w.id}`}
            >
              <RubyText text={w.title} />
            </button>
          ) : (
            <span
              key={w.id}
              className="border-grape-btn/35 text-cocoa grid min-h-[52px] place-items-center rounded-2xl border-2 border-dashed font-extrabold"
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
      className="border-amber-btn/40 bg-amber-soft flex flex-col gap-3 rounded-2xl border-2 p-3"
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
      <p className="text-cocoa text-base leading-[1.9] font-bold">
        <RubyText text={t("certShelf.lead")} />
      </p>
      {/* たなの 板（3つずつ）。クリアした ものは 金の わくの 修了証、まだの ものは「？」 */}
      <div className="border-line-2 grid grid-cols-2 gap-x-3 gap-y-4 border-b-8 pb-2 sm:grid-cols-3">
        {CERT_SHELF.map((c) => {
          const p = stages[c.id];
          return p?.cleared ? (
            <button
              key={c.id}
              type="button"
              className="card-btn border-sun flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-4 px-2 py-2 text-center"
              onClick={() => setOpen(c.id)}
              data-testid={`cert-shelf-${c.id}`}
              data-got="true"
            >
              <span aria-hidden className="text-2xl leading-none">
                📜
              </span>
              <span className="text-ink text-base leading-[1.8] font-extrabold">
                <RubyText text={t(c.label)} />
              </span>
              {p.clearedAt && (
                <span className="text-cocoa text-sm font-bold">{p.clearedAt.slice(0, 10)}</span>
              )}
            </button>
          ) : (
            <span
              key={c.id}
              className="border-line-2 text-cocoa/70 grid min-h-24 place-items-center rounded-2xl border-2 border-dashed text-3xl font-black"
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
