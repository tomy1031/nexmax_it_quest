import { useMemo, useState } from "react";
import { BookOpen } from "@/app/library/BookOpen";
import { calmMotion } from "@/app/library/book-open";
import { buildUnits, type Unit } from "@/app/library/manga-direction";
import { MangaStage } from "@/app/library/MangaStage";
import { R, ReadingsProvider } from "@/app/library/parts";
import type { LibraryManga, MangaKashiItem } from "@/content/schema";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { BASE_URL } from "@/lib/env";
import { loadManga, useLibraryContent } from "@/lib/library";
import { judgeKoma, kashiItem, lendUnits } from "@/lib/manga-kashi";
import { renrakuFixOne } from "@/lib/renraku";
import type { ShitsumonJudgeResult } from "@/lib/shitsumon";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { HintLadder } from "@/ui/hud/HintLadder";
import { StuckModel } from "@/ui/hud/StuckModel";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { komaAspect, MangaKoma, type KomaImage } from "@/ui/manga/MangaKoma";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

type Step = "read" | "write" | "compare" | "after";

/** 読みこめない ときも 止まらない（null に して「つぎへ」を 出す）。 */
const load = (id: string) => loadManga(id).catch(() => null);

/**
 * 先輩が 貸して くれる まんが（panel "manga"。docs/design/24_レクチャーの時間.md §10）。
 * 本が 開く → 決めた ページだけ 読む → 1つの コマの 言葉を 自分で 書く（声でも） → もとの 言葉と ならべる → つづきを 読む。
 * 読む 画面は ライブラリの まんが（MangaStage）を そのまま 使う。start="write" は ライブラリから 書く 所だけを 開く とき。
 */
export function MangaKashi({
  id,
  start = "read",
  onDone,
}: {
  id: string;
  start?: "read" | "write";
  onDone: () => void;
}) {
  const item = kashiItem(id);
  const manga = useLibraryContent(item?.manga ?? "", load);
  if (item && manga === undefined)
    return (
      <div className="grid h-full place-items-center">
        <LoadingMeter />
      </div>
    );
  if (!item || !manga)
    return (
      <div className="grid h-full place-items-center p-6" data-testid="manga-kashi-missing">
        <button type="button" className="btn btn-primary" onClick={onDone}>
          <RubyText text={t("talk.stuck.skip")} /> <BtnIcon name="next" end />
        </button>
      </div>
    );
  return (
    <ReadingsProvider readings={manga.furigana}>
      <Kashi item={item} manga={manga} start={start} onDone={onDone} />
    </ReadingsProvider>
  );
}

function picOf(units: readonly Unit[], page: number, frame: number): KomaImage {
  const u = units.find((x) => x.pageIndex === page - 1)!;
  return { image: u.image ?? "", w: u.w, h: u.h, frame: u.frames[frame]! };
}

function Kashi({
  item,
  manga,
  start,
  onDone,
}: {
  item: MangaKashiItem;
  manga: LibraryManga;
  start: "read" | "write";
  onDone: () => void;
}) {
  const [step, setStep] = useState<Step>(start);
  const [opening, setOpening] = useState(() => start === "read" && !calmMotion());
  /** 学生が 書いた 文（見本で 進んだ ときは 空）と、もっと よく する 1つ。 */
  const [mine, setMine] = useState<{ text: string; tip: string | null }>({ text: "", tip: null });
  const units = useMemo(() => buildUnits(manga), [manga]);
  const read = useMemo(() => lendUnits(units, item.read, { cover: true }), [units, item]);
  const after = useMemo(
    () => lendUnits(units, start === "write" ? [] : (item.after ?? []), { cover: false }),
    [units, item, start],
  );
  const koma = picOf(units, item.koma.page, item.koma.frame);
  const moto = picOf(units, item.moto.page, item.moto.frame);

  return (
    <div className="h-full" data-testid="manga-kashi" data-item={item.id} data-step={step}>
      {step === "read" && (
        <MangaStage
          manga={manga}
          initial={0}
          lend={{ units: read, onFinish: () => setStep("write") }}
        />
      )}
      {step === "write" && (
        <Write
          item={item}
          manga={manga}
          pic={koma}
          onReread={() => setStep("read")}
          onDone={(text, tip) => {
            setMine({ text, tip });
            setStep("compare");
          }}
        />
      )}
      {step === "compare" && (
        <Compare
          item={item}
          manga={manga}
          koma={koma}
          moto={moto}
          mine={mine}
          last={after.length === 0}
          onNext={() => (after.length > 0 ? setStep("after") : onDone())}
        />
      )}
      {step === "after" && (
        <MangaStage manga={manga} initial={0} lend={{ units: after, onFinish: onDone, go: true }} />
      )}
      {opening && (
        <BookOpen
          mode="open"
          title={manga.title}
          own={manga.furigana}
          coverImage={`${BASE_URL}library/covers/${manga.id}.webp`}
          firstImage={read[0]?.image ?? null}
          from={null}
          onDone={() => setOpening(false)}
        />
      )}
    </div>
  );
}

/** 書く・くらべる 画面の わく（上に まんがの 題と、今 する こと）。 */
function Page({
  manga,
  title,
  children,
  side,
}: {
  manga: LibraryManga;
  title: string;
  children: React.ReactNode;
  side?: React.ReactNode;
}) {
  return (
    <main className="bg-pastel-page flex h-full flex-col overflow-y-auto">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2.5 pb-1.5 md:px-5">
        <h1 className="text-ink min-w-0 flex-1 pt-1.5 text-xl font-black md:text-2xl">
          <RubyText text={title} />
        </h1>
        <p className="text-cocoa hidden min-w-0 truncate pt-1 text-base font-extrabold sm:block">
          <EmojiPic ch="📖" /> <R text={manga.title} />
        </p>
        {side}
      </header>
      {children}
    </main>
  );
}

/** コマの 言葉を 書く。書いた 文は、そのまま 吹き出しに 入る。 */
function Write({
  item,
  manga,
  pic,
  onReread,
  onDone,
}: {
  item: MangaKashiItem;
  manga: LibraryManga;
  pic: KomaImage;
  onReread: () => void;
  onDone: (text: string, tip: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [fails, setFails] = useState(0);

  const send = async (answer: string, spoken: boolean) => {
    if (checking || !answer.trim()) return;
    setText(answer);
    setChecking(true);
    const res = await judgeKoma(useSettings.getState().geminiKey, item, answer, spoken);
    setChecking(false);
    const partial = Object.values(res.items).some((i) => i.status === "partial");
    logAnswer({
      kind: spoken ? "speak" : "write",
      itemId: `manga:${item.id}`,
      label: item.ask,
      answer: answer.trim(),
      result: !res.passed ? "ng" : partial ? "part" : "ok",
      judge: res.source,
    });
    if (res.passed) {
      playSfx("ok");
      onDone(answer.trim(), renrakuFixOne(res, item.fields)?.item.fix ?? null);
    } else {
      playSfx("ng");
      setResult(res);
      setFails((n) => n + 1);
    }
  };

  const voice = useVoice({
    // 聞きとる だけの 相手（返事は 使わない。判定は judgeKoma）
    system: () =>
      "You are only listening to a Japanese learner's short line for a manga. Always answer with just the word 'hai'.",
    voice: "Kore",
    onTurn: (heard) => void send(heard, true),
  });
  const fix = result ? renrakuFixOne(result, item.fields) : null;

  return (
    <Page
      manga={manga}
      title={t("manga.write.title")}
      side={
        <button
          type="button"
          className="btn btn-sub shrink-0 px-5 text-base"
          onClick={onReread}
          data-testid="koma-reread"
        >
          <BtnIcon name="again" />
          <RubyText text={t("manga.reread")} />
        </button>
      }
    >
      <div className="low:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] mx-auto grid w-full max-w-[1240px] flex-1 content-start gap-3 px-3 pb-4 md:px-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:content-center lg:items-center lg:gap-5">
        {/* たて長の コマでも、画面の 下に はみ出さない 大きさ */}
        <div className="mx-auto w-full" style={{ maxWidth: `${66 * komaAspect(pic)}vh` }}>
          <MangaKoma
            pic={pic}
            koma={item.koma}
            value={voice.mic === "talking" ? voice.heard : text}
            testid="koma-write"
          />
        </div>
        <section className="glass-rainbow flex min-w-0 flex-col gap-3 rounded-[2rem] px-4 pt-4 pb-5 md:px-6">
          <div className="flex items-start gap-2">
            <img
              src={`${BASE_URL}img/nexmax/guide.webp`}
              alt=""
              className="h-20 w-20 shrink-0 object-contain"
            />
            <p className="text-ink min-w-0 flex-1 rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-4 pb-2 text-xl leading-relaxed font-black [word-break:keep-all] shadow-[var(--lift-s)] md:text-2xl md:leading-relaxed">
              <RubyText text={item.ask} />
            </p>
          </div>
          <TalkInput
            voice={voice}
            placeholder={t("manga.write.placeholder")}
            busy={checking}
            onType={(v) => {
              setText(v);
              setResult(null);
            }}
            onSend={(v) => void send(v, false)}
            testid="koma"
          />
          {checking && (
            <p className="animate-pulse font-extrabold">
              <RubyText text={t("renraku.checking")} />
            </p>
          )}
          {!checking && result && (
            <div className="say-ng" role="status" data-testid="koma-fb" data-ok="0">
              <p className="text-xl font-black text-[#a5302a]">
                <RubyText text={t("manga.write.fail")} />
              </p>
              <p className="text-ink text-lg leading-relaxed font-bold">
                <RubyText text={fix?.item.fix ?? t("shitsumon.politeFix")} />
              </p>
            </div>
          )}
          {fails >= TALK_STUCK_AFTER && (
            <StuckModel
              lines={[item.model]}
              onSkip={() => {
                logInput({
                  kind: "task",
                  itemId: `manga:${item.id}:skip`,
                  label: item.ask,
                  answer: t("talk.stuck.skip"),
                });
                onDone("", null);
              }}
              testid="koma"
            />
          )}
          <HintLadder ladder={item.ladder} />
        </section>
      </div>
    </Page>
  );
}

/** 自分の 言葉と まんがの 言葉を ならべる。どちらが 正しいかは 言わない。 */
function Compare({
  item,
  manga,
  koma,
  moto,
  mine,
  last,
  onNext,
}: {
  item: MangaKashiItem;
  manga: LibraryManga;
  koma: KomaImage;
  moto: KomaImage;
  mine: { text: string; tip: string | null };
  last: boolean;
  onNext: () => void;
}) {
  const own = mine.text;
  return (
    <Page
      manga={manga}
      title={t(own ? "manga.compare.title" : "manga.compare.moto")}
      side={
        <button
          type="button"
          className="btn btn-primary min-h-14 shrink-0 px-7 text-xl"
          onClick={onNext}
          data-testid="koma-next"
        >
          <BtnIcon name={last ? "close" : "book"} />
          <RubyText text={t(last ? "manga.compare.close" : "manga.compare.next")} />
        </button>
      }
    >
      <div
        className={`mx-auto grid w-full flex-1 content-start items-start gap-3 px-3 pb-6 md:px-5 lg:gap-6 ${own ? "max-w-[1240px] md:grid-cols-2" : "max-w-[720px]"}`}
        data-testid="koma-compare"
        data-own={own ? "1" : "0"}
      >
        {own && (
          <p className="text-ink text-lg leading-[2] font-black [word-break:keep-all] md:col-span-2 md:text-center">
            <RubyText text={t("manga.compare.note")} />
          </p>
        )}
        {own && (
          <Side label={t("manga.compare.mine")} color="#177a53" pic={koma}>
            <MangaKoma pic={koma} koma={item.koma} value={own} testid="koma-mine" />
            {mine.tip && (
              <p
                className="sticky-note px-4 pt-3 pb-1.5 text-lg leading-relaxed font-bold"
                data-testid="koma-tip"
              >
                <EmojiPic ch="💡" /> <RubyText text={mine.tip} />
              </p>
            )}
          </Side>
        )}
        <Side label={t("manga.compare.manga")} color="#1c66a6" pic={moto}>
          <MangaKoma pic={moto} testid="koma-moto" />
          <p className="text-ink paper-card px-5 pt-3 pb-2 text-lg leading-[2] font-bold whitespace-pre-line">
            <R text={item.moto.text} />
          </p>
        </Side>
      </div>
    </Page>
  );
}

function Side({
  label,
  color,
  pic,
  children,
}: {
  label: string;
  color: string;
  pic: KomaImage;
  children: React.ReactNode;
}) {
  return (
    <section
      className="mx-auto flex w-full min-w-0 flex-col gap-2"
      // 絵と 言葉が、いっしょに 見える 大きさ
      style={{ maxWidth: `max(320px, ${47 * komaAspect(pic)}vh)` }}
    >
      <h2
        className="self-start rounded-full px-6 pt-3 pb-1 text-lg leading-snug font-black text-white shadow-[var(--lift-s)] [&_rt]:text-white"
        style={{ background: color }}
      >
        <RubyText text={label} />
      </h2>
      {children}
    </section>
  );
}
