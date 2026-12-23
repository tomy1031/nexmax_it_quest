import { useEffect, useState } from "react";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { idoPlaceOfStory, idoUnsure, idoWriteMiss, type IdoMode } from "@/lib/ido";
import { useIdoPlan } from "@/lib/ido-plan";
import { speakJa, stopSpeak } from "@/lib/speak";
import { t, type UiKey } from "@/lib/t";
import type { IdoData, IdoPlace, IdoStory } from "@/content/schema";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import idoJson from "@content/ido.json";

const IDO = idoJson as IdoData;
const BASE = import.meta.env.BASE_URL;

/** 店の 種類の 名前（地図の 下の 印）。 */
const KIND_KEY: Record<IdoPlace["shops"][number]["kind"], UiKey> = {
  eat: "ido.kind.eat",
  stay: "ido.kind.stay",
  buy: "ido.kind.buy",
  do: "ido.kind.do",
};

/**
 * IDO の スマホの 画面（台本の panel "ido"。docs/design/19_案件の構成.md §23-3）。形を 似せた 作り物。
 * mode: start（言葉・国・年）・story:<id>（物語）・ticket（値段と 買う）・map（地図）・write（どこが 見たいか 1文で 書く）。
 * 物語・値段・店・地図の 点は content/ido.json から 出す（あとの ido-kikaku・ido-compe も 同じ 画面）。
 */
export function IdoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const m = parseMode(mode);
  if (m.kind === "write") return <IdoWrite onDone={onDone} />;
  if (m.kind === "mine") return <MineView onDone={onDone} />;
  const place = m.kind === "story" ? idoPlaceOfStory(IDO, m.id) : IDO.places[0]!;
  return (
    <Phone place={place}>
      {m.kind === "start" && <StartView onDone={onDone} />}
      {m.kind === "story" && <StoryView place={place} storyId={m.id} onDone={onDone} />}
      {m.kind === "ticket" && <TicketView place={place} onDone={onDone} />}
      {m.kind === "map" && <MapView place={place} onDone={onDone} />}
    </Phone>
  );
}

function parseMode(mode: string): IdoMode {
  if (mode.startsWith("story:")) return { kind: "story", id: mode.slice(6) };
  if (mode === "ticket" || mode === "map" || mode === "write" || mode === "mine")
    return { kind: mode };
  return { kind: "start" };
}

/** スマホの わく（上に IDO と 場所の 名前）。 */
function Phone({ place, children }: { place: IdoPlace; children: React.ReactNode }) {
  return (
    <div
      className="pop text-ink flex h-[min(88vh,var(--panel-h),700px)] w-full max-w-[400px] flex-col overflow-hidden rounded-[40px] border-[10px] border-[#2d2a33] bg-[#fffdf7] shadow-[0_18px_44px_rgba(40,30,30,0.35)]"
      data-testid="ido-phone"
    >
      <header className="flex items-center gap-2 bg-[linear-gradient(90deg,#1f4f7a,#2f6f9a)] px-4 pt-3 pb-2.5 text-white">
        <span className="rounded-lg bg-white/20 px-2 py-0.5 text-lg font-black tracking-widest">
          IDO
        </span>
        <span className="truncate text-lg font-extrabold">
          <RubyText text={place.name} />
        </span>
      </header>
      <div className="pretty-scroll flex min-h-0 flex-1 flex-col overflow-y-auto pb-2">
        {children}
      </div>
    </div>
  );
}

function StartView({ onDone }: { onDone: () => void }) {
  const [pick, setPick] = useState<Record<"lang" | "country" | "age", string | null>>({
    lang: null,
    country: null,
    age: null,
  });
  const rows = [
    { id: "lang", key: "ido.lang", opts: IDO.start.langs },
    { id: "country", key: "ido.country", opts: IDO.start.countries },
    { id: "age", key: "ido.age", opts: IDO.start.ages },
  ] as const;
  const ready = Boolean(pick.lang && pick.country && pick.age);
  const go = () => {
    for (const r of rows) {
      const o = r.opts.find((x) => x.id === pick[r.id]);
      logInput({
        kind: "choice",
        itemId: `ido:start:${r.id}`,
        label: t(r.key),
        answer: o?.label ?? "",
      });
    }
    playSfx("ok");
    onDone();
  };
  return (
    <div className="flex flex-1 flex-col gap-3 p-4" data-testid="ido-start">
      <p className="text-center text-xl font-extrabold text-[#1f4f7a]">
        <RubyText text={t("ido.startTitle")} />
      </p>
      {rows.map((r) => (
        <section key={r.id} className="flex flex-col gap-1.5">
          <p className="text-cocoa text-base font-extrabold">
            <RubyText text={t(r.key)} />
          </p>
          <div className="flex flex-wrap gap-2">
            {r.opts.map((o) => {
              const on = pick[r.id] === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  className={`min-h-11 rounded-full border-2 px-4 text-lg font-bold ${
                    on
                      ? "border-[#1f4f7a] bg-[#1f4f7a] text-white"
                      : "border-[#d9cbb0] bg-white text-[#3b2c23]"
                  }`}
                  aria-pressed={on}
                  onClick={() => setPick((p) => ({ ...p, [r.id]: o.id }))}
                  data-testid={`ido-${r.id}-${o.id}`}
                >
                  <RubyText text={o.label} />
                </button>
              );
            })}
          </div>
          <GlossChips texts={r.opts.map((o) => o.label)} />
        </section>
      ))}
      <button
        type="button"
        className="btn btn-primary mt-auto min-h-14 text-xl"
        disabled={!ready}
        onClick={go}
        data-testid="ido-start-go"
      >
        <RubyText text={t("ido.startGo")} />
      </button>
    </div>
  );
}

/** 物語の 1こま（絵が あれば 絵。無ければ 絵文字）。 */
function Frame({ story, index }: { story: IdoStory; index: number }) {
  const f = story.frames[index]!;
  // 読めなかった 絵（まだ 置いて いない 絵）。その 絵の 間だけ 絵文字に する
  const [bad, setBad] = useState<string | null>(null);
  const imgOk = bad !== f.img;
  return (
    <div className="relative grid aspect-[16/10] w-full shrink-0 place-items-center overflow-hidden bg-[linear-gradient(160deg,#2c4a6e,#4f7fa8_60%,#f2c48a)]">
      {f.img && imgOk ? (
        <img
          src={`${BASE}img/ido/${f.img}`}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setBad(f.img ?? null)}
        />
      ) : (
        <span aria-hidden className="text-[96px] drop-shadow-[0_6px_12px_rgba(0,0,0,0.3)]">
          {f.icon}
        </span>
      )}
      <span className="absolute top-2 left-2 rounded-full bg-black/45 px-2.5 py-0.5 text-sm font-bold text-white">
        {index + 1} / {story.frames.length}
      </span>
    </div>
  );
}

function StoryView({
  place,
  storyId,
  onDone,
  onBack,
}: {
  place: IdoPlace;
  storyId: string;
  onDone: () => void;
  onBack?: () => void;
}) {
  const story = place.stories.find((s) => s.id === storyId) ?? place.stories[0]!;
  const [i, setI] = useState(0);
  const last = i === story.frames.length - 1;
  const text = story.frames[i]!.text;
  // 1こまずつ 声で 読む（音を 消して いる 人は 読まない）
  useEffect(() => {
    speakJa(text, { who: "nexmax" });
    return () => stopSpeak();
  }, [text]);
  return (
    <div
      className="flex flex-1 flex-col"
      data-testid="ido-story"
      data-story={story.id}
      data-frame={i}
    >
      <div className="flex items-center gap-2 px-4 py-2">
        <span
          className={`rounded-full px-3 py-0.5 text-sm font-extrabold text-white ${
            story.free ? "bg-[#2f7d5b]" : "bg-[#9a4a1f]"
          }`}
        >
          <RubyText text={t(story.free ? "ido.free" : "ido.paid")} />
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={story.spot} />
        </span>
      </div>
      <Frame story={story} index={i} />
      <div className="flex items-start gap-2 px-4 py-3">
        <p className="flex-1 text-xl leading-[2.1] font-bold" data-testid="ido-story-text">
          <RubyText text={text} />
        </p>
        <SpeakButton text={text} variant="icon" testid="ido-story-speak" />
      </div>
      <div className="mt-auto flex flex-col gap-2 p-4">
        {last && story.free && !onBack && (
          <p
            className="rounded-2xl bg-[#fff1d6] px-3 py-2 text-center text-lg font-extrabold text-[#8a4b12]"
            data-testid="ido-more"
          >
            <RubyText text={t("ido.more")} />
          </p>
        )}
        {!last ? (
          <button
            type="button"
            className="btn btn-primary min-h-14 text-xl"
            onClick={() => setI(i + 1)}
            data-testid="ido-story-next"
          >
            <RubyText text={t("ido.next")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-14 text-xl"
            onClick={onBack ?? onDone}
            data-testid="ido-story-done"
          >
            <RubyText text={t(onBack ? "ido.backMap" : "ido.close")} />
          </button>
        )}
      </div>
    </div>
  );
}

function TicketView({ place, onDone }: { place: IdoPlace; onDone: () => void }) {
  const [bought, setBought] = useState(false);
  const buy = () => {
    setBought(true);
    playSfx("ok");
    logInput({
      kind: "task",
      itemId: `ido:${place.id}:ticket`,
      label: t("ido.ticketTitle"),
      answer: t("ido.price", { price: place.price.toLocaleString("en-US") }),
    });
  };
  return (
    <div
      className="flex flex-1 flex-col gap-3 p-4"
      data-testid="ido-ticket"
      data-state={bought ? "bought" : "buy"}
    >
      <div className="rounded-3xl border-2 border-dashed border-[#c9a24a] bg-[#fff8e6] p-4 text-center">
        <p className="text-2xl font-extrabold">
          🎟️ <RubyText text={t("ido.ticketTitle")} />
        </p>
        <p className="mt-1 text-lg font-bold">
          <RubyText text={t("ido.ticketBody")} />
        </p>
        <p className="mt-2 text-4xl font-black text-[#9a4a1f]" data-testid="ido-price">
          <RubyText text={t("ido.price", { price: place.price.toLocaleString("en-US") })} />
        </p>
      </div>
      <ul className="flex flex-col gap-1.5 text-lg font-bold">
        {place.stories.map((s) => (
          <li key={s.id} className="flex items-center gap-2">
            <span aria-hidden>{s.free || bought ? "🔓" : "🔒"}</span>
            <RubyText text={s.spot} />
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span aria-hidden>{bought ? "🔓" : "🔒"}</span>
          <RubyText text={t("ido.mapTitle")} />
        </li>
      </ul>
      <p
        className="rounded-2xl bg-[#eef2f6] px-3 py-2 text-base font-bold text-[#3d4b5c]"
        data-testid="ido-fake"
      >
        <RubyText text={t("ido.fake")} />
      </p>
      {bought ? (
        <>
          <p className="text-center text-xl font-extrabold text-[#157a4e]" data-testid="ido-bought">
            <RubyText text={t("ido.bought")} />
          </p>
          <button
            type="button"
            className="btn btn-primary mt-auto min-h-14 text-xl"
            onClick={onDone}
            data-testid="ido-ticket-done"
          >
            <RubyText text={t("ido.close")} />
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn btn-primary mt-auto min-h-14 text-xl"
          onClick={buy}
          data-testid="ido-buy"
        >
          <RubyText text={t("ido.buy")} />
        </button>
      )}
    </div>
  );
}

function MapView({ place, onDone }: { place: IdoPlace; onDone: () => void }) {
  const [story, setStory] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  if (story)
    return (
      <StoryView
        place={place}
        storyId={story}
        onDone={onDone}
        onBack={() => {
          setSeen((s) => new Set(s).add(story));
          setStory(null);
        }}
      />
    );
  return (
    <div className="flex flex-1 flex-col gap-2 p-3" data-testid="ido-map">
      <p className="text-center text-xl font-extrabold text-[#1f4f7a]">
        🗺️ <RubyText text={t("ido.mapTitle")} />
      </p>
      {/* 作り物の 地図（緑の 公園・水色の 堀・石垣の 四角）。点は データの x・y（%） */}
      <div className="relative aspect-[10/9] w-full shrink-0 overflow-hidden rounded-3xl border-2 border-[#c7dcb3] bg-[#dff0cf]">
        <div className="absolute inset-[12%] rounded-[28px] border-[10px] border-[#9fd3ee]" />
        <div className="absolute inset-[24%] rounded-2xl border-4 border-[#b9ab94] bg-[#efe6d4]" />
        {place.stories.map((s) => (
          <button
            key={s.id}
            type="button"
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            onClick={() => setStory(s.id)}
            data-testid={`ido-spot-${s.id}`}
            data-seen={seen.has(s.id) ? "1" : "0"}
          >
            <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-white bg-[#c4422f] text-lg text-white shadow-md">
              {seen.has(s.id) ? "✓" : "▶"}
            </span>
            <span className="mt-0.5 rounded-full bg-[#2d2a33] px-2 text-sm font-bold whitespace-nowrap text-white">
              <RubyText text={s.spot} />
            </span>
          </button>
        ))}
        {place.shops.map((s) => (
          <span
            key={s.id}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            data-testid={`ido-shop-${s.id}`}
          >
            <span
              aria-hidden
              className="grid h-8 w-8 place-items-center rounded-xl bg-white text-lg shadow"
            >
              {s.icon}
            </span>
            <span className="mt-0.5 rounded-full bg-white/90 px-1.5 text-xs font-bold whitespace-nowrap">
              <RubyText text={s.name} />
            </span>
          </span>
        ))}
      </div>
      <p className="text-cocoa text-base font-bold">
        <RubyText text={t("ido.mapHelp")} />
      </p>
      <ul className="flex flex-wrap gap-1.5 text-sm font-bold">
        {(Object.keys(KIND_KEY) as (keyof typeof KIND_KEY)[]).map((k) => (
          <li key={k} className="rounded-full border border-[#e2d4b8] bg-white px-2.5 py-0.5">
            {place.shops.find((s) => s.kind === k)?.icon} <RubyText text={t(KIND_KEY[k])} />
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn btn-primary mt-auto min-h-14 text-xl"
        onClick={onDone}
        data-testid="ido-map-done"
      >
        <RubyText text={t("ido.close")} />
      </button>
    </div>
  );
}

/**
 * 自分の 企画シート（ido-kikaku で 書いた 物語・無料の 1本・値段・店・ごほうび）を、観光客の スマホの 形で 見る。
 * 物語の こまは 自分の 文（絵は スポットの 絵文字）。声でも 読める。
 */
function MineView({ onDone }: { onDone: () => void }) {
  const plan = useIdoPlan((s) => s.plan);
  const base = IDO.places.find((p) => p.id === plan.placeId) ?? IDO.places[0]!;
  const stories: IdoStory[] = plan.spots
    .filter((s) => s.story.length > 0)
    .map((s) => {
      const icon = base.spots?.find((x) => x.id === s.id)?.icon ?? "📍";
      return {
        id: s.id,
        spot: s.name,
        free: s.id === plan.freeSpotId,
        x: 50,
        y: 50,
        frames: s.story.map((text) => ({ text, icon })),
      };
    });
  const place: IdoPlace = {
    ...base,
    price: plan.price,
    stories,
    shops: base.shops.filter((s) => plan.shops.includes(s.id)),
  };
  const [story, setStory] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  return (
    <Phone place={place}>
      {story ? (
        <StoryView
          place={place}
          storyId={story}
          onDone={onDone}
          onBack={() => {
            setSeen((s) => new Set(s).add(story));
            setStory(null);
          }}
        />
      ) : (
        <div className="flex flex-1 flex-col gap-2.5 p-4" data-testid="ido-mine">
          <p className="text-center text-xl font-extrabold text-[#1f4f7a]">
            <RubyText text={t("idoKikaku.mineTitle")} />
          </p>
          <ul className="flex flex-col gap-1.5">
            {stories.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center gap-2 rounded-2xl border-2 border-[#d9cbb0] bg-white px-3 text-left text-lg font-extrabold"
                  onClick={() => setStory(s.id)}
                  data-testid={`ido-mine-${s.id}`}
                  data-seen={seen.has(s.id) ? "1" : "0"}
                >
                  <span
                    className={`rounded-full px-2.5 pt-1 pb-0.5 text-sm text-white ${
                      s.free ? "bg-[#2f7d5b]" : "bg-[#9a4a1f]"
                    }`}
                  >
                    <RubyText text={t(s.free ? "ido.free" : "ido.paid")} />
                  </span>
                  <RubyText text={s.spot} />
                  <span aria-hidden className="ml-auto">
                    {seen.has(s.id) ? "✓" : "▶"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <GlossChips texts={stories.map((s) => s.spot)} />
          {plan.price > 0 && (
            <p className="text-base font-bold" data-testid="ido-mine-price">
              🎟️ <RubyText text={t("ido.price", { price: plan.price.toLocaleString("en-US") })} />
            </p>
          )}
          {place.shops.length > 0 && (
            <p className="flex flex-wrap gap-1.5 text-sm font-bold">
              {place.shops.map((s) => (
                <span
                  key={s.id}
                  className="rounded-full border border-[#e2d4b8] bg-white px-2.5 py-0.5"
                >
                  {s.icon} <RubyText text={s.name} />
                </span>
              ))}
            </p>
          )}
          {plan.reward && (
            <p
              className="rounded-2xl bg-[#fff1d6] px-3 py-2 text-base font-extrabold text-[#8a4b12]"
              data-testid="ido-mine-reward"
            >
              🏅 <RubyText text={t("idoKikaku.mineReward", { reward: plan.reward })} />
            </p>
          )}
          <button
            type="button"
            className="btn btn-primary mt-auto min-h-14 text-xl"
            onClick={onDone}
            data-testid="ido-mine-done"
          >
            <RubyText text={t("ido.close")} />
          </button>
        </div>
      )}
    </Phone>
  );
}

/** 「あなたなら、どこが 見たいですか。」を 1文で 書く（紙の 形。選択式に しない。必ず守るルール3）。 */
function IdoWrite({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const [miss, setMiss] = useState(false);
  /** 「分かりません」と 書いた（地図の 場所の 名前を 出す）。 */
  const [unsure, setUnsure] = useState(false);
  const [ok, setOk] = useState<string | null>(null);
  const [hint, setHint] = useState(0);
  const send = () => {
    const lost = idoUnsure(text);
    const bad = lost || idoWriteMiss(text);
    setMiss(bad);
    setUnsure(lost);
    logInput({
      kind: "write",
      itemId: "ido:osaka-castle:want",
      label: t("ido.writeTitle"),
      answer: text,
    });
    if (bad) {
      playSfx("ng");
      return;
    }
    playSfx("ok");
    setOk(text.trim());
  };
  const hints: UiKey[] = ["ido.hint1", "ido.hint2", "ido.hint3"];
  return (
    <div
      className="glass-rainbow pop text-ink flex w-full max-w-2xl flex-col gap-3 rounded-[30px] p-5"
      data-testid="ido-write"
      data-state={ok ? "ok" : "write"}
    >
      <h3 className="text-2xl font-extrabold">
        <RubyText text={t("ido.writeTitle")} />
      </h3>
      <p className="text-cocoa text-lg font-bold">
        <RubyText text={t("ido.writeHelp")} />
      </p>
      {ok ? (
        <>
          <p
            className="rounded-2xl bg-white px-4 py-3 text-xl font-bold"
            data-testid="ido-write-sent"
          >
            <RubyText text={ok} />
          </p>
          <p className="text-lg font-extrabold text-[#157a4e]" data-testid="ido-write-ok">
            <RubyText text={t("ido.writeOk")} />
          </p>
          <button
            type="button"
            className="btn btn-primary self-end px-8"
            onClick={onDone}
            data-testid="ido-write-done"
          >
            <RubyText text={t("ido.next")} />
          </button>
        </>
      ) : (
        <>
          <input
            type="text"
            lang="ja"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setMiss(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) send();
            }}
            className="text-ink min-h-14 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 text-xl font-bold outline-none focus:border-[#2f7d5b]"
            aria-label={t("ido.writeTitle")}
            data-testid="ido-write-input"
          />
          {miss && (
            <p className="text-lg font-extrabold text-[#b45a0c]" data-testid="ido-write-miss">
              <RubyText text={t(unsure ? "ido.writeUnsure" : "ido.writeMiss")} />
            </p>
          )}
          {unsure && (
            <ul className="flex flex-wrap gap-2 text-lg font-bold" data-testid="ido-write-places">
              {IDO.places[0]!.stories.map((s) => (
                <li key={s.id} className="rounded-xl border-2 border-[#e2d4b8] bg-white px-3 py-1">
                  <RubyText text={s.spot} />
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn btn-ghost min-h-10 px-4 text-base"
              disabled={hint >= hints.length}
              onClick={() => setHint((h) => Math.min(h + 1, hints.length))}
              data-testid="ido-write-hint"
            >
              <RubyText text={t("ido.hint")} />
            </button>
            <button
              type="button"
              className="btn btn-primary ml-auto px-8"
              disabled={!text.trim()}
              onClick={send}
              data-testid="ido-write-send"
            >
              <RubyText text={t("ido.writeSend")} />
            </button>
          </div>
          {hint > 0 && (
            <ol className="flex flex-col gap-1 text-lg font-bold" data-testid="ido-write-hints">
              {hints.slice(0, hint).map((k) => (
                <li key={k}>
                  💡 <RubyText text={t(k)} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
