import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { IdoData, IdoPlace, IdoPlan } from "@/content/schema";
import { judgeIdoStory } from "@/lib/ai/decisions";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  IDO_STORY_LINES,
  IDO_STORY_MAX,
  idoLineLength,
  idoSales,
  idoWriteMiss,
  type IdoStoryJudge,
} from "@/lib/ido";
import {
  IDO_SPOT_MAX,
  IDO_STORY_NEED,
  IDO_TABS,
  parsePlanMode,
  splitTeamShop,
  storyOk,
  tabDone,
  tabOfMode,
  teamShopKey,
  toggleShop,
  useIdoPlan,
  withDefaultSpots,
  withFactStories,
  withoutSpot,
  withStory,
  withTeamSpot,
  type IdoTab,
} from "@/lib/ido-plan";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import idoJson from "@content/ido.json";

const IDO = idoJson as IdoData;
/** ゲームの 中の 大阪城（スポットの 候補・事実の カード・見本・値段は ここから）。 */
const CASTLE: IdoPlace = IDO.places.find((p) => p.id === "osaka-castle") ?? IDO.places[0]!;
const KIKAKU = CASTLE.kikaku!;

const SHOP_KINDS = ["eat", "stay", "buy", "do"] as const;
const KIND_KEY: Record<(typeof SHOP_KINDS)[number], UiKey> = {
  eat: "ido.kind.eat",
  stay: "ido.kind.stay",
  buy: "ido.kind.buy",
  do: "ido.kind.do",
};
const KIND_ICON: Record<(typeof SHOP_KINDS)[number], string> = {
  eat: "🍙",
  stay: "🏨",
  buy: "🎁",
  do: "👘",
};
/** 店の 種類ごとの 地の 色（地図の 色分けと 同じ 並び）。 */
const KIND_BG: Record<(typeof SHOP_KINDS)[number], string> = {
  eat: "#ffe7cf",
  stay: "#dcebf7",
  buy: "#fbe0e4",
  do: "#e0f1df",
};
const TAB_KEY: Record<IdoTab, UiKey> = {
  story: "idoKikaku.tab.story",
  free: "idoKikaku.tab.free",
  price: "idoKikaku.tab.price",
  shop: "idoKikaku.tab.shop",
  reward: "idoKikaku.tab.reward",
};
const TAB_ICON: Record<IdoTab, string> = {
  story: "📖",
  free: "🎁",
  price: "🎟️",
  shop: "🗺️",
  reward: "🏅",
};

/** 答えの 記録の 置き場（ステージの 外の チームの モードは ido-team）。 */
export type LogWhere = { stageId: string; sectionId: string } | undefined;

/**
 * 企画シート（台本の panel "ido-plan"。docs/design/19_案件の構成.md §25）。ステージの 中の 大阪城の 企画。
 * mode ごとに 1つの タブだけ 開く（1つの 画面に 1つの こと）。終わると「次へ」が 押せる。
 * 物語は 2つ 書けば よい。売り方の タブを 開く ときに、残りの スポットへ 事実の カードの 文を 入れる。
 * 書いた 物は、変える たびに 端末の 企画シート（useIdoPlan）に 残る（場面の 途中で 止めても 続きから）。
 */
export function IdoPlanPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  const m = parsePlanMode(mode);
  const tab = tabOfMode(m);
  const save = useIdoPlan((s) => s.save);
  const [plan, setPlan] = useState<IdoPlan>(() => {
    const spots = CASTLE.spots ?? [];
    const now = withDefaultSpots(useIdoPlan.getState().plan, CASTLE.id, spots);
    return tab === "story" ? now : withFactStories(now, spots);
  });
  useEffect(() => save(plan), [plan, save]);
  const [okIds, setOkIds] = useState<Set<string>>(
    () => new Set(plan.spots.filter((s) => storyOk(s.story)).map((s) => s.id)),
  );
  const first = plan.spots[0]?.id ?? "";
  const done = m === "story1" ? okIds.has(first) : tabDone(plan, tab, okIds, IDO_STORY_NEED);
  return (
    <PlanFrame
      title={t("idoKikaku.title")}
      sub={CASTLE.name}
      testid="ido-plan"
      dataMode={m}
      footer={
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
          disabled={!done}
          onClick={() => {
            playSfx("ok");
            onDone();
          }}
          data-testid="plan-done"
        >
          <RubyText text={t("ido.next")} />
          <BtnIcon name="next" end />
        </button>
      }
    >
      <PlanSheet
        plan={plan}
        setPlan={setPlan}
        team={false}
        tab={tab}
        onlyFirst={m === "story1"}
        okIds={okIds}
        setOkIds={setOkIds}
      />
    </PlanFrame>
  );
}

/** 下の 段の 中の、いまの 作業の ボタン（ヒント・確かめる）を 置く 所。すべらせなくても いつも 見える。 */
const PlanFoot = createContext<HTMLElement | null>(null);

/** 画面 いっぱいの わく（作業の 画面。2026-12-08 の 指示）。 */
export function PlanFrame({
  title,
  sub,
  testid,
  dataMode,
  head,
  footer,
  children,
  inline = false,
}: {
  title: string;
  sub: string;
  testid: string;
  dataMode?: string;
  head?: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
  /** ステージの 外の 画面（チームの モード）では 重ねずに 置く。 */
  inline?: boolean;
}) {
  const [foot, setFoot] = useState<HTMLDivElement | null>(null);
  const slot = (
    <div
      ref={setFoot}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 empty:hidden ${inline ? "shrink-0 px-5 pt-1.5" : "min-w-0 grow basis-full sm:basis-0"}`}
    />
  );
  const box = (
    <div
      // せまい 画面の チームの モードは、下の ボタンが 多いので、まるごと 下に 動かせる ように する
      className={`pop text-ink laptop flex max-h-full w-full max-w-6xl flex-col overflow-hidden ${inline ? "max-sm:overflow-y-auto" : ""}`}
      data-testid={testid}
      data-mode={dataMode}
    >
      <header className="work-head flex min-h-14 shrink-0 flex-wrap items-center gap-3 px-5 pt-2 pb-1.5 text-white">
        <span className="rounded-[0.8rem] bg-[#fff7e2] px-2.5 py-0.5 text-xl font-black tracking-widest text-[#1a6b76] shadow-[0_2px_0_rgb(40_30_60/0.16)]">
          IDO
        </span>
        <span className="text-2xl font-black">
          <RubyText text={title} />
        </span>
        <span className="rounded-full bg-white/15 px-3 pt-2.5 pb-0.5 text-base font-bold">
          <RubyText text={sub} />
        </span>
        {head}
      </header>
      <PlanFoot.Provider value={foot}>
        <div className={`flex min-h-0 flex-1 flex-col ${inline ? "max-sm:flex-none" : ""}`}>
          {children}
        </div>
      </PlanFoot.Provider>
      {inline && slot}
      <footer
        className={`flex shrink-0 flex-wrap items-end gap-3 px-5 pt-1.5 pb-3.5 ${inline ? "max-sm:[&>p]:order-first max-sm:[&>p]:basis-full" : ""}`}
      >
        {!inline && slot}
        {footer}
      </footer>
    </div>
  );
  if (inline) return box;
  return (
    <div className="veil pointer-events-auto fixed inset-0 z-20 flex items-center justify-center px-1 pt-[var(--hud-bar,0.75rem)] pb-1 sm:px-3 sm:pb-3">
      {box}
    </div>
  );
}

/**
 * 企画シートの 中身（タブ 5つ）。ステージと チームの モードで 同じ 物を 使う。
 * ステージでは 開いた タブだけ 動かせる（ほかの タブは ✓ だけ 見える）。チームの モードは どの タブにも 行ける。
 */
export function PlanSheet({
  plan,
  setPlan,
  team,
  tab,
  onTab,
  onlyFirst = false,
  okIds,
  setOkIds,
  where,
}: {
  plan: IdoPlan;
  setPlan: (fn: (p: IdoPlan) => IdoPlan) => void;
  team: boolean;
  tab: IdoTab;
  onTab?: (tab: IdoTab) => void;
  onlyFirst?: boolean;
  okIds: Set<string>;
  setOkIds: (fn: (s: Set<string>) => Set<string>) => void;
  where?: LogWhere;
}) {
  return (
    <>
      <nav className="shrink-0 px-5 pt-3 pb-1" aria-label={t("idoKikaku.title")}>
        <div className="seg">
          {IDO_TABS.map((k, i) => {
            const on = k === tab;
            const ok = tabDone(plan, k, okIds, team ? undefined : IDO_STORY_NEED);
            return (
              <button
                key={k}
                type="button"
                className="gap-2! px-4! text-lg!"
                aria-pressed={on}
                disabled={!onTab && !on}
                onClick={() => onTab?.(k)}
                data-testid={`plan-tab-${k}`}
                data-done={ok ? "1" : "0"}
              >
                <span aria-hidden className="text-2xl leading-none">
                  <EmojiText text={ok ? "✅" : TAB_ICON[k]} />
                </span>
                <span className="tabular-nums">{i + 1}.</span>
                <RubyText text={t(TAB_KEY[k])} />
              </button>
            );
          })}
        </div>
      </nav>
      <div className="pretty-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-4 pb-3">
        {tab === "story" && (
          <StoryTab
            plan={plan}
            setPlan={setPlan}
            team={team}
            onlyFirst={onlyFirst}
            okIds={okIds}
            setOkIds={setOkIds}
            where={where}
          />
        )}
        {tab === "free" && <FreeTab plan={plan} setPlan={setPlan} where={where} />}
        {tab === "price" && <PriceTab plan={plan} setPlan={setPlan} where={where} />}
        {tab === "shop" && <ShopTab plan={plan} setPlan={setPlan} team={team} where={where} />}
        {tab === "reward" && <RewardTab plan={plan} setPlan={setPlan} where={where} />}
      </div>
    </>
  );
}

function Help({ k, testid }: { k: UiKey; testid?: string }) {
  return (
    <p className="text-cocoa text-lg font-bold" data-testid={testid}>
      <RubyText text={t(k)} />
    </p>
  );
}

/** 押した 時だけ 1段ずつ 出る ヒント（言葉の 意味 → 見る 所 → 答えに 近い ヒント）。bar = 下の 段（文は ボタンの 上に 出る）。 */
function Hints({
  keys,
  testid,
  bar = false,
  onMore,
}: {
  keys: readonly UiKey[];
  testid: string;
  bar?: boolean;
  onMore?: (n: number) => void;
}) {
  const [n, setN] = useState(0);
  return (
    <div className={bar ? "contents" : "flex flex-col gap-1.5"}>
      <button
        type="button"
        className="btn btn-sub min-h-10 self-start px-4 text-base"
        disabled={n >= keys.length}
        onClick={() => {
          setN(n + 1);
          onMore?.(n + 1);
        }}
        data-testid={`${testid}-hint`}
      >
        <BtnIcon name="hint" />
        <RubyText text={t("ido.hint")} />
      </button>
      {n > 0 && (
        <ol
          className={`flex flex-col gap-1 text-lg font-bold ${bar ? "order-first basis-full" : ""}`}
          data-testid={`${testid}-hints`}
        >
          {keys.slice(0, n).map((k) => (
            <li key={k}>
              <EmojiPic ch="💡" /> <RubyText text={t(k)} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ── 1. 物語 ──

function StoryTab({
  plan,
  setPlan,
  team,
  onlyFirst,
  okIds,
  setOkIds,
  where,
}: {
  plan: IdoPlan;
  setPlan: (fn: (p: IdoPlan) => IdoPlan) => void;
  team: boolean;
  onlyFirst: boolean;
  okIds: Set<string>;
  setOkIds: (fn: (s: Set<string>) => Set<string>) => void;
  where: LogWhere;
}) {
  const spots = onlyFirst ? plan.spots.slice(0, 1) : plan.spots;
  const [pick, setPick] = useState<string>(
    () => spots.find((s) => !okIds.has(s.id))?.id ?? spots[0]?.id ?? "",
  );
  const [newName, setNewName] = useState("");
  const spot = spots.find((s) => s.id === pick) ?? spots[0];
  const add = () => {
    const before = plan.spots.length;
    const next = withTeamSpot(plan, newName);
    if (next.spots.length === before) return;
    setPlan(() => next);
    setPick(next.spots.at(-1)!.id);
    setNewName("");
    logInput({
      kind: "write",
      itemId: `ido:${plan.placeId}:spot`,
      label: t("idoKikaku.addSpot"),
      answer: next.spots.at(-1)!.name,
      where,
    });
  };
  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[200px_minmax(0,1fr)_240px]">
      <aside className="flex flex-col gap-2" data-testid="plan-spots">
        <p className="text-cocoa text-base font-extrabold">
          <RubyText text={t("idoKikaku.spots", { n: plan.spots.length, all: IDO_SPOT_MAX })} />
        </p>
        <ul className="flex flex-row flex-wrap gap-1.5 lg:flex-col">
          {spots.map((s) => {
            const on = s.id === spot?.id;
            const ok = okIds.has(s.id);
            return (
              <li key={s.id} className="flex items-center gap-1">
                <button
                  type="button"
                  className="pick-card flex-1 items-center gap-2 px-3 pt-2 pb-1 text-left text-lg"
                  aria-pressed={on}
                  onClick={() => setPick(s.id)}
                  data-testid={`plan-spot-${s.id}`}
                  data-ok={ok ? "1" : "0"}
                >
                  <EmojiPic ch={ok ? "✅" : "✏️"} className="text-2xl" />
                  <RubyText text={s.name} />
                </button>
                {team && (
                  <button
                    type="button"
                    className="close-round phone:h-11 phone:w-11 h-9 w-9 shrink-0 text-lg font-black"
                    aria-label={t("idoKikaku.removeSpot")}
                    onClick={() => setPlan((p) => withoutSpot(p, s.id))}
                    data-testid={`plan-remove-${s.id}`}
                  >
                    ×
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <GlossChips texts={spots.map((s) => s.name)} />
        {team && plan.spots.length < IDO_SPOT_MAX && (
          <div className="cream-box flex flex-col gap-2 rounded-[var(--r-box)] p-3">
            <label className="text-cocoa text-base font-extrabold" htmlFor="plan-add-input">
              <RubyText text={t("idoKikaku.addSpot")} />
            </label>
            <input
              id="plan-add-input"
              type="text"
              lang="ja"
              value={newName}
              maxLength={20}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
              }}
              className="input min-h-11 text-lg"
              data-testid="plan-add-input"
            />
            <button
              type="button"
              className="btn btn-sub min-h-10 text-base"
              disabled={!newName.trim()}
              onClick={add}
              data-testid="plan-add"
            >
              <BtnIcon name="plus" />
              <RubyText text={t("idoKikaku.addSpotGo")} />
            </button>
          </div>
        )}
      </aside>
      {spot ? (
        <StoryEditor
          key={spot.id}
          placeId={plan.placeId}
          spot={spot}
          ok={okIds.has(spot.id)}
          onLines={(lines) => {
            setPlan((p) => withStory(p, spot.id, lines));
            setOkIds((s) => {
              if (!s.has(spot.id)) return s;
              const n = new Set(s);
              n.delete(spot.id);
              return n;
            });
          }}
          onOk={() => setOkIds((s) => new Set(s).add(spot.id))}
          where={where}
        />
      ) : (
        <p className="text-cocoa self-center text-lg font-bold" data-testid="plan-no-spot">
          <RubyText text={t("idoKikaku.noSpot")} />
        </p>
      )}
      {team ? <TeamNote /> : <FactCard spotId={spot?.id ?? ""} />}
    </div>
  );
}

const MISS_KEY: Record<NonNullable<IdoStoryJudge["miss"]>, UiKey> = {
  empty: "idoKikaku.miss.empty",
  jp: "idoKikaku.miss.jp",
  long: "idoKikaku.miss.long",
  itsu: "idoKikaku.miss.itsu",
  dare: "idoKikaku.miss.dare",
  nani: "idoKikaku.miss.nani",
};

function StoryEditor({
  placeId,
  spot,
  ok,
  onLines,
  onOk,
  where,
}: {
  placeId: string;
  spot: IdoPlan["spots"][number];
  ok: boolean;
  onLines: (lines: string[]) => void;
  onOk: () => void;
  where: LogWhere;
}) {
  const apiKey = useSettings((s) => s.geminiKey);
  const [lines, setLines] = useState<string[]>(() =>
    Array.from({ length: IDO_STORY_LINES }, (_, i) => spot.story[i] ?? ""),
  );
  const [verdict, setVerdict] = useState<IdoStoryJudge | null>(null);
  const [busy, setBusy] = useState(false);
  const foot = useContext(PlanFoot);
  const [hints, setHints] = useState(0);
  // 下の 段に ヒントや 結果が 出て、書く 欄が かくれたら、見える 所まで 動かす
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (hints || verdict) list.current?.scrollIntoView({ block: "nearest" });
  }, [hints, verdict]);
  const write = (i: number, v: string) => {
    const next = lines.map((l, j) => (j === i ? v : l));
    setLines(next);
    setVerdict(null);
    // 空の 行は 後ろだけ 落とす（2文目を 空けて 3文目を 書いても 順は 変えない）
    const trimmed = [...next];
    while (trimmed.length > 0 && !trimmed.at(-1)!.trim()) trimmed.pop();
    onLines(trimmed);
  };
  const check = async () => {
    setBusy(true);
    const r = await judgeIdoStory(apiKey, { spot: spot.name, lines });
    setBusy(false);
    setVerdict(r);
    logAnswer({
      kind: "write",
      itemId: `ido:${placeId}:story:${spot.id}`,
      label: t("idoKikaku.storyLabel", { spot: spot.name }),
      answer: lines
        .map((l) => l.trim())
        .filter(Boolean)
        .join(" / "),
      result: r.miss ? "ng" : "ok",
      judge: r.source,
      where,
    });
    if (r.miss === null) {
      playSfx("ok");
      onOk();
    }
  };
  const s = KIKAKU.sample;
  return (
    <section className="flex min-w-0 flex-col gap-3" data-testid="plan-editor" data-spot={spot.id}>
      <h3 className="text-3xl leading-relaxed font-black">
        <EmojiPic ch="📍" /> <RubyText text={spot.name} />
      </h3>
      <div
        className="flex flex-col gap-1 rounded-[var(--r-box)] bg-[#e2f2f3] px-4 pt-2.5 pb-3"
        data-testid="plan-form"
      >
        <p className="text-lg font-extrabold text-[#1a6b76]">
          <RubyText text={t("idoKikaku.form")} />
        </p>
        <p className="flex flex-wrap items-end gap-1.5 text-lg font-bold">
          <span className="text-cocoa text-base">
            <RubyText text={t("idoKikaku.sample", { spot: s.spot })} />
          </span>
          {(
            [
              ["idoKikaku.itsu", s.itsu, "bg-[#2f7d5b]"],
              ["idoKikaku.dare", s.dare, "bg-[#9a4a1f]"],
              ["idoKikaku.nani", s.nani, "bg-[#5a4a9a]"],
            ] as const
          ).map(([k, text, bg]) => (
            <span key={k} className="flex flex-col items-center gap-0.5">
              <span
                className={`rounded-full px-2.5 pt-3 pb-1 text-sm leading-tight font-extrabold text-white ${bg}`}
              >
                <RubyText text={t(k)} />
              </span>
              <span className="rounded-[0.8rem] bg-[#fffefa] px-3 pt-3 pb-1 shadow-[var(--lift-s)]">
                <RubyText text={text} />
              </span>
            </span>
          ))}
        </p>
      </div>
      <ol ref={list} className="flex flex-col gap-2">
        {lines.map((l, i) => {
          const n = idoLineLength(l);
          const over = n > IDO_STORY_MAX;
          return (
            <li key={i} className="flex items-center gap-2">
              <span className="text-cocoa w-14 shrink-0 text-base font-extrabold">
                <RubyText text={t("idoKikaku.line", { n: i + 1 })} />
              </span>
              <input
                type="text"
                lang="ja"
                value={l}
                onChange={(e) => write(i, e.target.value)}
                className={`input min-h-13 min-w-0 flex-1 text-xl ${over ? "border-[#b45a0c]!" : ""}`}
                aria-label={t("idoKikaku.line", { n: i + 1 })}
                data-testid={`plan-line-${i}`}
              />
              <span
                className={`w-16 shrink-0 text-right text-base font-extrabold tabular-nums ${
                  over ? "text-[#b45a0c]" : "text-[#6b5344]"
                }`}
                data-testid={`plan-count-${i}`}
              >
                {n} / {IDO_STORY_MAX}
              </span>
            </li>
          );
        })}
      </ol>
      {foot &&
        createPortal(
          <>
            {verdict?.miss && (
              <p
                className="say-ng order-first basis-full text-lg leading-[1.9]"
                data-testid="plan-verdict"
                data-miss={verdict.miss}
              >
                <RubyText text={t(MISS_KEY[verdict.miss], { n: (verdict.line ?? 0) + 1 })} />
              </p>
            )}
            {(ok || verdict?.miss === null) && (
              <p
                className="say-ok order-first basis-full text-lg leading-[1.9]"
                data-testid="plan-story-ok"
              >
                <RubyText text={t("idoKikaku.storyOk")} />
              </p>
            )}
            <Hints
              keys={["idoKikaku.hint1", "idoKikaku.hint2", "idoKikaku.hint3"]}
              testid="plan-story"
              bar
              onMore={setHints}
            />
            <button
              type="button"
              className={`btn ml-auto min-h-12 px-8 text-lg ${ok ? "btn-sub" : "btn-primary"}`}
              disabled={busy || !lines.some((l) => l.trim())}
              onClick={() => void check()}
              data-testid="plan-check"
            >
              <BtnIcon name={busy ? "clock" : "check"} />
              <RubyText text={t(busy ? "idoKikaku.checking" : "idoKikaku.check")} />
            </button>
          </>,
          foot,
        )}
    </section>
  );
}

/** 事実の カード（docs/research/大阪城.md の 確かめた 事実だけ）。 */
function FactCard({ spotId }: { spotId: string }) {
  const f = (CASTLE.spots ?? []).find((s) => s.id === spotId);
  return (
    <aside
      className="sticky-note mt-1.5 flex flex-col gap-1.5 self-start px-4 pt-5 pb-4 [--note:#fff0a8]"
      data-testid="plan-facts"
    >
      <p className="text-lg leading-[1.8] font-black">
        <EmojiPic ch="📜" /> <RubyText text={t("idoKikaku.facts")} />
      </p>
      {f ? (
        <ul className="flex flex-col gap-1.5 text-lg leading-[2] font-bold">
          <li className="text-xl font-extrabold">
            <EmojiText text={f.icon} /> <RubyText text={f.name} />
          </li>
          {[f.text, f.more, f.fact].filter(Boolean).map((x) => (
            <li key={x} className="list-inside list-disc">
              <RubyText text={x!} />
            </li>
          ))}
        </ul>
      ) : (
        <Help k="idoKikaku.noFacts" />
      )}
    </aside>
  );
}

/** チームの モードの 注意（事実の カードは 無い）。 */
function TeamNote() {
  return (
    <aside
      className="sticky-note mt-1.5 flex flex-col gap-1.5 self-start px-4 pt-5 pb-4 [--note:#fff0a8]"
      data-testid="plan-team-note"
    >
      <p className="text-lg leading-[1.8] font-black">
        <EmojiPic ch="✅" /> <RubyText text={t("idoKikaku.teacherCheck")} />
      </p>
      <Help k="idoKikaku.noAi" />
    </aside>
  );
}

// ── 2. 無料の 1本 ──

function FreeTab({
  plan,
  setPlan,
  where,
}: {
  plan: IdoPlan;
  setPlan: (fn: (p: IdoPlan) => IdoPlan) => void;
  where: LogWhere;
}) {
  const pick = (id: string, name: string) => {
    setPlan((p) => ({ ...p, freeSpotId: id }));
    logInput({
      kind: "choice",
      itemId: `ido:${plan.placeId}:free`,
      label: t("idoKikaku.freeTitle"),
      answer: name,
      where,
    });
  };
  return (
    <section className="flex flex-col gap-3" data-testid="plan-free">
      <h3 className="text-3xl leading-relaxed font-black">
        <RubyText text={t("idoKikaku.freeTitle")} />
      </h3>
      <Help k="idoKikaku.freeHelp" />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {plan.spots.map((s) => {
          const on = plan.freeSpotId === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                className="pick-card h-full w-full flex-col items-start gap-1.5 px-4 pt-3 pb-3 text-left"
                aria-pressed={on}
                onClick={() => pick(s.id, s.name)}
                data-testid={`plan-free-${s.id}`}
              >
                <span className="flex items-center gap-2 text-xl font-extrabold">
                  <span className={`tag ${on ? "tag-green" : ""}`}>
                    <RubyText text={t(on ? "ido.free" : "ido.paid")} />
                  </span>
                  <RubyText text={s.name} />
                </span>
                {s.story[0] && (
                  <span className="text-cocoa text-base font-bold">
                    <RubyText text={s.story[0]} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <GlossChips texts={plan.spots.flatMap((s) => [s.name, s.story[0]])} />
    </section>
  );
}

// ── 3. 値段 ──

/** 見こみの 人（丸い 頭の 人。髪と 服の 色を 順に 替える。買わない 人は ベージュ 1色）。 */
const HAIR = ["#4a342a", "#7a5232", "#2f2a33", "#b98046", "#5b4a3f"];
const WEAR = ["#f0846f", "#5fb7ad", "#f2b94b", "#7fa5dc", "#8cc07a", "#c78fc4"];
function Person({ i, on }: { i: number; on: boolean }) {
  const hair = on ? HAIR[i % 5]! : "#dccdb0";
  return (
    <svg viewBox="0 0 24 28" className="h-full w-full">
      <path d="M4 28c0-6 3.4-9 8-9s8 3 8 9z" fill={on ? WEAR[(i * 5) % 6]! : "#e6dac0"} />
      <circle cx="12" cy="11" r="7.6" fill={on ? "#ffdcbf" : "#efe4cb"} />
      <path
        d={
          i % 3 === 1
            ? "M3.6 17C2 6 6 2.4 12 2.4S22 6 20.4 17c-1.4-1-1.6-4-2-6.5C15 11 9 10.6 6.8 8.6 5.6 11 5.4 15 3.6 17z"
            : "M4.2 12C3 5 7 2.4 12 2.4S21 5 19.8 12c-1-1.6-1.4-2.4-1.8-3.8-3.4.8-7.6.6-10.6-1C6.4 8.6 5.6 10 4.2 12z"
        }
        fill={hair}
      />
      {on && (
        <g fill="#4a342a">
          <ellipse cx="9.2" cy="12.4" rx=".95" ry="1.35" />
          <ellipse cx="14.8" cy="12.4" rx=".95" ry="1.35" />
          <path
            d="M10 15.2q2 1.7 4 0"
            fill="none"
            stroke="#b5604a"
            strokeWidth=".9"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
}

function PriceTab({
  plan,
  setPlan,
  where,
}: {
  plan: IdoPlan;
  setPlan: (fn: (p: IdoPlan) => IdoPlan) => void;
  where: LogWhere;
}) {
  const row = KIKAKU.prices.find((r) => r.price === plan.price);
  const sales = row ? idoSales(row) : null;
  const pick = (price: number) => {
    setPlan((p) => ({ ...p, price }));
    logInput({
      kind: "choice",
      itemId: `ido:${plan.placeId}:price`,
      label: t("idoKikaku.priceTitle"),
      answer: t("ido.price", { price: price.toLocaleString("en-US") }),
      where,
    });
  };
  return (
    <section className="flex flex-col gap-3" data-testid="plan-price">
      <h3 className="text-3xl leading-relaxed font-black">
        <RubyText text={t("idoKikaku.priceTitle")} />
      </h3>
      <Help k="idoKikaku.priceHelp" />
      <div className="flex flex-wrap gap-3">
        {KIKAKU.prices.map((r) => {
          const on = plan.price === r.price;
          return (
            <button
              key={r.price}
              type="button"
              className="pick-card min-w-48 items-center justify-center px-6 pt-4 pb-2.5 text-3xl font-black"
              aria-pressed={on}
              onClick={() => pick(r.price)}
              data-testid={`plan-price-${r.price}`}
            >
              <EmojiPic ch="🎟️" />{" "}
              <RubyText text={t("ido.price", { price: r.price.toLocaleString("en-US") })} />
            </button>
          );
        })}
      </div>
      <div
        className="cream-box flex flex-col gap-1.5 rounded-[var(--r-box)] px-5 pt-3 pb-4"
        data-testid="plan-forecast"
        data-buyers={sales?.buyers ?? 0}
      >
        <p className="text-lg font-extrabold">
          <RubyText text={t("idoKikaku.forecastTitle")} />
        </p>
        <p className="text-cocoa text-base font-bold">
          <RubyText text={t("idoKikaku.forecastBase")} />
        </p>
        {/* 1つの 人の 印が 5人。買う 人は 色が 付く */}
        <div
          className="grid w-full max-w-[640px] grid-cols-10 justify-items-center gap-y-2 py-2"
          aria-hidden
        >
          {Array.from({ length: 20 }, (_, i) => (
            <span
              key={i}
              className={`h-14 w-12 ${sales && i < sales.buyers / 5 ? "" : "opacity-55"}`}
              data-buy={sales && i < sales.buyers / 5 ? "1" : "0"}
            >
              <Person i={i} on={Boolean(sales && i < sales.buyers / 5)} />
            </span>
          ))}
        </div>
        {sales ? (
          <>
            <p
              className="text-2xl leading-relaxed font-black text-[#a8620c]"
              data-testid="plan-buyers"
            >
              <RubyText text={t("idoKikaku.buyers", { n: sales.buyers })} />
            </p>
            <p
              className="text-2xl leading-relaxed font-black text-[#1a6b76]"
              data-testid="plan-yen"
            >
              <RubyText
                text={t("idoKikaku.yen", {
                  price: plan.price.toLocaleString("en-US"),
                  n: sales.buyers,
                  yen: sales.yen.toLocaleString("en-US"),
                })}
              />
            </p>
          </>
        ) : (
          <Help k="idoKikaku.forecastPick" />
        )}
        <p className="text-base leading-relaxed font-bold text-[#6b5a4a]" data-testid="plan-fake">
          <RubyText text={t("idoKikaku.fake")} />
        </p>
      </div>
    </section>
  );
}

// ── 4. 地図に のせる 店 ──

function ShopTab({
  plan,
  setPlan,
  team,
  where,
}: {
  plan: IdoPlan;
  setPlan: (fn: (p: IdoPlan) => IdoPlan) => void;
  team: boolean;
  where: LogWhere;
}) {
  const [names, setNames] = useState<Record<string, string>>({});
  const log = (answer: string) =>
    logInput({
      kind: "choice",
      itemId: `ido:${plan.placeId}:shop`,
      label: t("idoKikaku.shopTitle"),
      answer,
      where,
    });
  const toggle = (key: string, label: string) => {
    const on = plan.shops.includes(key);
    setPlan((p) => toggleShop(p, key));
    if (!on) log(label);
  };
  const addTeam = (kind: string) => {
    const name = (names[kind] ?? "").trim();
    if (!name) return;
    const key = teamShopKey(kind, name);
    if (!plan.shops.includes(key)) toggle(key, name);
    setNames((n) => ({ ...n, [kind]: "" }));
  };
  return (
    <section className="flex flex-col gap-3" data-testid="plan-shop">
      <h3 className="text-3xl leading-relaxed font-black">
        <RubyText text={t("idoKikaku.shopTitle")} />
      </h3>
      <Help k={team ? "idoKikaku.shopHelpTeam" : "idoKikaku.shopHelp"} />
      <div className="grid gap-4 sm:grid-cols-2">
        {SHOP_KINDS.map((kind) => {
          const mine = team
            ? plan.shops.filter((k) => splitTeamShop(k).kind === kind)
            : CASTLE.shops.filter((s) => s.kind === kind).map((s) => s.id);
          return (
            <div
              key={kind}
              className="flex flex-col gap-2.5 rounded-[var(--r-box)] px-4 pt-3 pb-4"
              style={{ background: KIND_BG[kind] }}
              data-testid={`plan-kind-${kind}`}
            >
              <p className="flex items-center gap-2 text-2xl leading-snug font-black [&>:last-child]:pt-1.5">
                <EmojiText text={KIND_ICON[kind]} /> <RubyText text={t(KIND_KEY[kind])} />
              </p>
              <div className="flex flex-wrap gap-1.5">
                {mine.map((key) => {
                  const shop = CASTLE.shops.find((s) => s.id === key);
                  const label = team ? splitTeamShop(key).name : (shop?.name ?? key);
                  const on = plan.shops.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className="pick-card items-center gap-1.5 rounded-full px-4 pt-2 pb-1 text-lg"
                      aria-pressed={on}
                      onClick={() => toggle(key, label)}
                      data-testid={team ? "plan-shop-chip" : `plan-shop-${key}`}
                    >
                      <EmojiText text={shop?.icon ?? (on ? "📍" : "")} /> <RubyText text={label} />
                      {team && on && <span aria-hidden> ×</span>}
                    </button>
                  );
                })}
              </div>
              {team && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    lang="ja"
                    value={names[kind] ?? ""}
                    maxLength={20}
                    onChange={(e) => setNames((n) => ({ ...n, [kind]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) addTeam(kind);
                    }}
                    className="input min-h-11 min-w-0 flex-1 text-lg"
                    aria-label={t(KIND_KEY[kind])}
                    data-testid={`plan-shop-input-${kind}`}
                  />
                  <button
                    type="button"
                    className="btn btn-sub min-h-11 px-4 text-base"
                    disabled={!(names[kind] ?? "").trim()}
                    onClick={() => addTeam(kind)}
                    data-testid={`plan-shop-add-${kind}`}
                  >
                    <BtnIcon name="plus" />
                    <RubyText text={t("idoKikaku.shopAdd")} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ── 5. ごほうび ──

function RewardTab({
  plan,
  setPlan,
  where,
}: {
  plan: IdoPlan;
  setPlan: (fn: (p: IdoPlan) => IdoPlan) => void;
  where: LogWhere;
}) {
  const [text, setText] = useState(plan.reward);
  const [miss, setMiss] = useState(false);
  const saved = useMemo(() => plan.reward.trim(), [plan.reward]);
  const send = () => {
    const bad = idoWriteMiss(text);
    setMiss(bad);
    logInput({
      kind: "write",
      itemId: `ido:${plan.placeId}:reward`,
      label: t("idoKikaku.rewardTitle"),
      answer: text,
      where,
    });
    if (bad) return;
    playSfx("ok");
    setPlan((p) => ({ ...p, reward: text.trim() }));
  };
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-3" data-testid="plan-reward">
      <h3 className="text-3xl leading-relaxed font-black">
        <RubyText text={t("idoKikaku.rewardTitle")} />
      </h3>
      <Help k="idoKikaku.rewardHelp" />
      <p className="text-lg font-extrabold text-[#1a6b76]">
        <RubyText text={t("idoKikaku.rewardForm")} />
      </p>
      <input
        type="text"
        lang="ja"
        value={text}
        maxLength={60}
        onChange={(e) => {
          setText(e.target.value);
          setMiss(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) send();
        }}
        className="input min-h-14 text-xl"
        aria-label={t("idoKikaku.rewardTitle")}
        data-testid="plan-reward-input"
      />
      {miss && (
        <p className="text-lg font-extrabold text-[#b45a0c]" data-testid="plan-reward-miss">
          <RubyText text={t("idoChosa.whyMiss")} />
        </p>
      )}
      <div className="flex flex-wrap items-start gap-3">
        <Hints
          keys={["idoKikaku.rewardHint1", "idoKikaku.rewardHint2", "idoKikaku.rewardHint3"]}
          testid="plan-reward"
        />
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
          disabled={!text.trim() || text.trim() === saved}
          onClick={send}
          data-testid="plan-reward-send"
        >
          <BtnIcon name="good" />
          <RubyText text={t("idoKikaku.rewardSend")} />
        </button>
      </div>
      {saved && (
        <p className="say-ok text-lg leading-[1.9]" data-testid="plan-reward-ok">
          <EmojiPic ch="🏅" /> <RubyText text={saved} />
        </p>
      )}
    </section>
  );
}
