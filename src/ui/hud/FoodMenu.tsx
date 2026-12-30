import { type CSSProperties, useCallback, useEffect, useState } from "react";
import type { FoodEntry } from "@/content/schema";
import {
  FOODS,
  foodBookCount,
  foodById,
  isHidden,
  menuFoods,
  researchKey,
  shokudoMenu,
  soldOutNow,
} from "@/lib/foods";
import { playSfx } from "@/lib/audio";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { hasResearchSite, ResearchPanel } from "@/ui/hud/ResearchPanel";
import { TalkPanel } from "@/ui/hud/TalkPanel";

const BASE = import.meta.env.BASE_URL;

/**
 * 料理の 絵（Codex で 作った 絵。無ければ 絵文字）。hidden の ときは「？」の 箱を 出す
 * （「？」の 料理は、たのむまで 絵を かくす。docs/design/08_ランチと飲み会.md §2）。
 */
export function FoodPicture({
  food,
  size,
  hidden = false,
}: {
  food: FoodEntry;
  size: "lg" | "md";
  hidden?: boolean;
}) {
  const box = size === "lg" ? "h-52 w-52 sm:h-60 sm:w-60" : "h-24 w-24 sm:h-28 sm:w-28";
  const emoji = size === "lg" ? "text-8xl" : "text-5xl";
  if (hidden) {
    return (
      <span
        className={`${box} relative grid shrink-0 place-items-center overflow-hidden rounded-[1.1rem] border-[3px] border-white bg-[#f3e6cb] ${emoji} font-black text-white shadow-[var(--lift-s)] [text-shadow:0_2px_6px_rgb(120_84_40/0.55)]`}
        aria-hidden
        data-testid="food-hidden"
      >
        {/* まだの 料理は、うすい ベージュの ぼやけた 絵に する（食べると 色が つく） */}
        {food.img && (
          <img
            src={`${BASE}img/foods/${food.img}`}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 [filter:grayscale(1)_sepia(0.55)_blur(3px)]"
          />
        )}
        <span className="relative">？</span>
      </span>
    );
  }
  if (food.img) {
    return (
      <img
        src={`${BASE}img/foods/${food.img}`}
        alt=""
        className={`${box} shrink-0 rounded-[1.1rem] border-[3px] border-white bg-white object-cover shadow-[var(--lift-s)]`}
        loading="lazy"
        data-testid="food-picture"
      />
    );
  }
  return (
    <span
      className={`${box} grid shrink-0 place-items-center rounded-2xl border-2 border-[#e6d4b3] bg-white ${emoji} leading-none`}
      aria-hidden
    >
      <EmojiText text={food.icon} />
    </span>
  );
}

/** おどろき度の ★（1〜3。のこりは うすい ☆）。 */
export function OdorokiStars({ n }: { n: number }) {
  return (
    <span
      className="tracking-wider text-[#c27b0e]"
      aria-label={`${n}/3`}
      data-testid="food-odoroki-stars"
    >
      {"★".repeat(n)}
      <span className="text-[#d9c7a3]">{"★".repeat(3 - n)}</span>
    </span>
  );
}

/**
 * おどろき度と「カンボジアでは？」の 問いかけ（docs/design/08_ランチと飲み会.md §2-1）。
 * 自分の 国と 比べて 考える ための 質問で、答えは 書かない（カンボジアの 食べ物に ついて 決めつけない）。
 */
function FoodCompare({ food }: { food: FoodEntry }) {
  if (!food.odoroki && !food.cambodia) return null;
  return (
    <section
      className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 py-2.5"
      data-testid="food-compare"
    >
      {food.odoroki && (
        <p className="flex items-center gap-2 text-lg font-extrabold" data-testid="food-odoroki">
          <span className="text-cocoa">
            <EmojiPic ch="😲" /> <RubyText text={t("food.odoroki")} />
          </span>
          <span className="text-2xl">
            <OdorokiStars n={food.odoroki} />
          </span>
        </p>
      )}
      {food.cambodia && (
        <p className="text-lg leading-[2.1] font-bold" data-testid="food-cambodia">
          <span className="mr-2 rounded-full bg-[#1f5f8b] px-3 py-1 text-base font-extrabold text-white">
            <RubyText text={t("food.cambodia")} />
          </span>
          <RubyText text={food.cambodia} />
        </p>
      )}
    </section>
  );
}

/** ねだん（price が あれば その ねだん。社員食堂は 会社の 食堂の ねだん）。 */
function Price({ food, price }: { food: FoodEntry; price?: number }) {
  return (
    <span className="font-extrabold">
      {(price ?? food.price).toLocaleString()}
      <RubyText text={t("tm.yen")} />
    </span>
  );
}

/**
 * 料理の カード（絵・名前・やさしい 日本語・英語・ねだん・味の ことば）。
 * hidden の ときは 名前と ねだんだけ 出して「たのむと 分かります。」と 書く。
 * ask は 字だけの メニューの とき（can = 店員さんに 聞ける・told = 聞いた あと。説明の 文だけ 出す）。
 */
export function FoodDetail({
  food,
  hidden = false,
  ask,
  price,
}: {
  food: FoodEntry;
  hidden?: boolean;
  ask?: "can" | "told";
  /** ねだんを かえる（社員食堂の ねだん）。 */
  price?: number;
}) {
  const canSpeak = useCanSpeak();
  return (
    <div className="flex flex-col items-center gap-2.5 text-center" data-food={food.id}>
      <div className="flex flex-col items-center gap-x-5 gap-y-2 sm:flex-row">
        <FoodPicture food={food} size="lg" hidden={hidden} />
        <div className="flex flex-col items-center gap-2">
          <p className="text-4xl leading-[1.8] font-extrabold" data-testid="food-name">
            <RubyText text={food.name} />
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 text-xl">
            <Price food={food} price={price} />
            {canSpeak && (
              <button
                type="button"
                className="btn btn-sub px-4 py-1.5"
                onClick={() => speakJa(food.name)}
              >
                <BtnIcon name="speaker" />
                <RubyText text={t("hud.speak")} />
              </button>
            )}
          </div>
        </div>
      </div>
      <section className="cream-box flex w-full flex-col items-center gap-1 rounded-2xl px-4 py-2.5">
        {hidden && ask === "told" ? (
          <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="food-told">
            <span className="mr-2 inline-block rounded-full bg-[#cb5827] px-3 pt-1 text-base leading-[2] font-extrabold text-white">
              <RubyText text={t("speaker.waiter")} />
            </span>
            <RubyText text={food.easy} />
          </p>
        ) : hidden ? (
          <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="food-mystery">
            <RubyText text={t(ask ? "food.askLead" : "food.mysteryLead")} />
          </p>
        ) : (
          <>
            <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="food-easy">
              <RubyText text={food.easy} />
            </p>
            <p lang="en" className="text-cocoa text-xl font-extrabold" data-testid="food-en">
              {food.en}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <span className="text-cocoa text-sm font-extrabold">
                <RubyText text={t("food.taste")} />
              </span>
              {food.tastes.map((x) => (
                <span
                  key={x}
                  className="rounded-full bg-[#8f6626] px-3 py-1 text-base font-extrabold text-white"
                >
                  <RubyText text={x} />
                </span>
              ))}
            </div>
          </>
        )}
      </section>
      {!hidden && <FoodCompare food={food} />}
    </div>
  );
}

/**
 * 絵つきの メニュー（台本の panel "food-menu"）。料理を 押すと 料理の カードが 出て、「これに する」で 決まる。
 * 決めた 料理は 台本の 変数（%food% = 名前、%senpai% = ヘンディさんの ひとこと、foodid = id）に 入る。
 * 読めずに「？」の 料理を たのんでも、まちがいでは ない（点は 引かない）。
 */
export function FoodMenuPanel({
  level = "basic",
  again = false,
  onDone,
}: {
  /** shokudo は 社員食堂の メニュー（foods.json の shokudo。会社の 食堂の ねだんで 出す）。 */
  level?: FoodEntry["level"];
  /** 上級の 2回目（売り切れの あと）。1回目に 選んだ 料理は「売り切れ」で 押せない。 */
  again?: boolean;
  onDone: () => void;
}) {
  const eaten = useGame((s) => s.foods);
  const soldout = usePlay((s) => (again ? s.vars.soldout : undefined));
  // 「思って いなかった 料理」で「ほかの 料理を たのむ」を 選んだ 料理（ヘンディさんが 食べる）。もう 一度は 選べない
  const passed = usePlay((s) => s.vars.passed ?? "");
  // 店員さんに「何ですか」と 聞いた 料理（id を「,」で つなぐ）
  const asked = usePlay((s) => s.vars.asked ?? "").split(",");
  const [asking, setAsking] = useState(false);
  const clearedBefore = useGame((s) => Boolean(s.stages["lunch-adv"]?.cleared));
  const [openId, setOpenId] = useState<string | null>(null);
  const shokudo = level === "shokudo";
  const prices = new Map(shokudo ? shokudoMenu().map((m) => [m.food.id, m.price]) : []);
  const list = shokudo ? shokudoMenu().map((m) => m.food) : menuFoods(level);
  const open = openId ? foodById(openId) : undefined;
  // 上級は 字だけの メニュー（絵と 説明は、たのむまで 出さない。食べた ことの ある 料理は 出す）
  const textOnly = level === "advanced";
  const hiddenOf = (food: FoodEntry) =>
    textOnly ? !eaten.includes(food.id) : isHidden(food, eaten);

  const choose = (food: FoodEntry) => {
    usePlay.setState((s) => ({
      vars: {
        ...s.vars,
        food: food.name,
        foodid: food.id,
        senpai: food.senpai,
        // 社員食堂の ねだん（料理が 来る 画面でも 同じ ねだんを 出す）
        ...(shokudo ? { foodprice: String(prices.get(food.id) ?? food.price) } : {}),
        // 上級の 1回目に 選んだ 料理は、あとで「売り切れ」に なる（2回目に 遊ぶ ときからは、ならない ことも ある）
        ...(textOnly && !again
          ? { soldout: soldOutNow(clearedBefore, Math.random()) ? food.id : "" }
          : {}),
      },
    }));
    onDone();
  };

  /** 分からない 料理を 店員さんに 聞く（声か、書いて。選択式に しない）。 */
  const ask = (food: FoodEntry) => {
    usePlay.setState((s) => ({ vars: { ...s.vars, askname: food.name, askeasy: food.easy } }));
    setAsking(true);
  };
  if (open && asking)
    return (
      <TalkPanel
        talkId="lunch-adv-nani"
        onDone={() => {
          usePlay.setState((s) => ({
            vars: { ...s.vars, asked: [s.vars.asked, open.id].filter(Boolean).join(",") },
          }));
          setAsking(false);
        }}
      />
    );
  const canAsk = Boolean(open && textOnly && hiddenOf(open) && !asked.includes(open.id));

  return (
    <div
      className="glass-rainbow pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-[30px] p-4 sm:p-5"
      data-testid="food-menu"
    >
      {open ? (
        <>
          <FoodDetail
            food={open}
            hidden={hiddenOf(open)}
            ask={textOnly ? (canAsk ? "can" : "told") : undefined}
            price={prices.get(open.id)}
          />
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-sub min-h-14 px-6 text-lg"
              onClick={() => setOpenId(null)}
              data-testid="food-card-back"
            >
              <BtnIcon name="back" />
              <RubyText text={t("food.back")} />
            </button>
            {canAsk && (
              <button
                type="button"
                className="btn btn-sub min-h-14 px-6 text-lg"
                onClick={() => ask(open)}
                data-testid="food-ask"
              >
                <BtnIcon name="chat" />
                <RubyText text={t("food.ask")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={() => choose(open)}
              data-testid="food-choose"
            >
              <BtnIcon name="good" />
              <RubyText text={t("food.choose")} />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-0.5 text-center">
            <h3 className="text-2xl font-extrabold">
              <RubyText
                text={t(
                  textOnly
                    ? "food.menuTitleAdv"
                    : shokudo
                      ? "food.menuTitleShokudo"
                      : "food.menuTitle",
                )}
              />
            </h3>
            <p className="text-cocoa font-bold">
              <RubyText
                text={t(
                  textOnly
                    ? "food.menuLeadAdv"
                    : shokudo
                      ? "food.menuLeadShokudo"
                      : "food.menuLead",
                )}
              />
            </p>
          </div>
          {textOnly ? (
            <div className="flex flex-col gap-2" data-testid="food-text-menu">
              {list.map((food) => {
                const out = food.id === soldout;
                const gone = passed.split(",").includes(food.id);
                return (
                  <button
                    key={food.id}
                    type="button"
                    className="cream-box flex items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                    onClick={() => setOpenId(food.id)}
                    disabled={out || gone}
                    data-testid={`food-item-${food.id}`}
                    data-soldout={out}
                    data-passed={gone}
                  >
                    <span className="text-2xl leading-[1.9] font-extrabold">
                      <RubyText text={food.name} />
                    </span>
                    <span className="flex items-center gap-2 text-lg">
                      {out && (
                        <span className="rounded-full bg-[#a3352c] px-3 py-1 text-base font-extrabold text-white">
                          <RubyText text={t("food.soldout")} />
                        </span>
                      )}
                      {gone && (
                        <span className="rounded-full bg-[#5f6b7a] px-3 py-1 text-base font-extrabold text-white">
                          <RubyText text={t("food.passed")} />
                        </span>
                      )}
                      <Price food={food} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className={`grid gap-3 ${shokudo ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}
              data-menu={shokudo ? "shokudo" : level}
            >
              {list.map((food, i) => (
                <button
                  key={food.id}
                  type="button"
                  className="cream-box flex flex-col items-center gap-1 rounded-2xl p-2.5 text-center transition hover:-translate-y-0.5"
                  onClick={() => setOpenId(food.id)}
                  data-testid={`food-item-${food.id}`}
                >
                  {/* 「？」は ときどき ゆれる（何だろう？と 押したく なる。1つずつ ずらす） */}
                  <span
                    className={isHidden(food, eaten) ? "food-wobble" : ""}
                    style={{ animationDelay: `${i * 0.45}s` }}
                  >
                    <FoodPicture food={food} size="md" hidden={isHidden(food, eaten)} />
                  </span>
                  <span className="text-lg leading-[1.9] font-extrabold">
                    <RubyText text={food.name} />
                  </span>
                  <Price food={food} price={prices.get(food.id)} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** めくる 時間（ms）。CSS の .food-flip-inner の transition と そろえる。 */
const FLIP_MS = 750;
/** めくった ときに 飛ぶ 紙ふぶき（少しだけ・1秒）。 */
const CONFETTI = ["#ff9fbf", "#ffd36e", "#8fd8ff", "#9be3b4", "#c9a6ff", "#ffb38a"];

/**
 * 「？」の カード。押すと くるっと めくれて、料理の 絵が 出る（小さな ごほうび。docs/design/12_1日目の流れ.md §7）。
 * めくる 前は ときどき ゆれて「押せる」と 知らせる。動きを 減らす 設定では、めくらずに 切りかわる。
 */
function FlipCard({
  food,
  flipped,
  onFlip,
}: {
  food: FoodEntry;
  flipped: boolean;
  onFlip: () => void;
}) {
  return (
    <div className="relative grid place-items-center">
      <button
        type="button"
        className={`food-flip ${flipped ? "" : "food-wobble"}`}
        onClick={onFlip}
        disabled={flipped}
        data-flipped={flipped}
        data-testid="food-flip"
        aria-label={food.name}
      >
        <span className="food-flip-inner">
          {/* おもての「？」: パステルの 虹の カード（めくりたく なる 形） */}
          <span
            className="food-flip-face grid h-52 w-52 place-items-center rounded-2xl border-4 border-white bg-gradient-to-br from-[#ffc7dc] via-[#ffe9b0] to-[#bfe6ff] text-9xl font-extrabold text-white shadow-[0_6px_0_#e6c3cf] [text-shadow:0_4px_0_rgb(160_110_130/0.35)] sm:h-60 sm:w-60"
            data-testid="food-hidden"
          >
            ？
          </span>
          <span className="food-flip-face food-flip-back">
            <FoodPicture food={food} size="lg" />
          </span>
        </span>
      </button>
      {flipped && (
        <span className="pointer-events-none absolute top-1/2 left-1/2" aria-hidden>
          {CONFETTI.flatMap((c, i) =>
            [0, 1].map((k) => {
              const a = ((i * 2 + k) / (CONFETTI.length * 2)) * Math.PI * 2;
              const style = {
                background: c,
                animationDelay: "0.35s",
                "--cx": `${Math.round(Math.cos(a) * 150)}px`,
                "--cy": `${Math.round(Math.sin(a) * 110 - 30)}px`,
                "--rot": `${(i * 2 + k) % 2 ? 260 : -220}deg`,
              } as CSSProperties;
              return (
                <span
                  key={`${i}-${k}`}
                  className="cheer-confetti absolute h-3 w-2 rounded-sm"
                  style={style}
                />
              );
            }),
          )}
        </span>
      )}
    </div>
  );
}

/**
 * 料理が 来る 画面（台本の panel "food-serve"）。メニューで 決めた 料理を 大きく 出す。
 * 「？」の 料理は、ふたを 開けるまで かくして おく（開けると 絵と 説明が 出て、食べ物ずかんに 入る）。
 * 何を たのんだかは、はっきり 書く（「納豆定食を たのみました。」）。
 *
 * 「思って いなかった 料理」（surprise。ランチの 上級）は、ふたを 開けると おどろきの ひとことが 出て、
 * 「食べて みる」か「ほかの 料理を たのむ」を 選ぶ（どちらも 正しい。docs/design/08_ランチと飲み会.md §2-1）。
 * 閉じた あとに 台本へ「food:eat」か「food:change」を 送る（台本は wait で 待つ。待って いない 台本では 捨てられる）。
 */
export function FoodServePanel({ onDone }: { onDone: () => void }) {
  const id = usePlay((s) => s.vars.foodid);
  // 社員食堂で 選んだ ときは、会社の 食堂の ねだん
  const priceVar = usePlay((s) => s.vars.foodprice);
  const price = priceVar ? Number(priceVar) : undefined;
  const food = id ? foodById(id) : undefined;
  // covered: ふたの 下（「？」）。surprise: 開けたら 思って いなかった 料理。open: 食べる（ずかんに 入る）
  const [step, setStep] = useState<"covered" | "surprise" | "open">(() =>
    food && isHidden(food, useGame.getState().foods) ? "covered" : "open",
  );
  const [flipping, setFlipping] = useState(false);

  const finish = useCallback(
    (kind: "eat" | "change") => {
      onDone();
      // 台本が 次の wait に 入ってから 送る（リスナーの 中で すぐ 送ると 合図が 落ちる）
      window.setTimeout(() => questEvents.emit(`food:${kind}`), 0);
    },
    [onDone],
  );

  useEffect(() => {
    // メニューを 通らずに 開いた ときは、何も 出さずに 先へ 進む
    if (!food) finish("eat");
    else if (step === "open") useGame.getState().eatFood(food.id);
  }, [food, step, finish]);

  if (!food) return null;
  // 「？」を めくる（docs/design/12_1日目の流れ.md §1-4・§7）。めくり おわってから 絵と 説明に 進む
  const reveal = () => {
    if (flipping) return;
    // 店員さんに 聞いて から たのんだ 料理は、「思って いなかった 料理」では ない
    const known = (usePlay.getState().vars.asked ?? "").split(",").includes(food.id);
    setFlipping(true);
    playSfx("ok");
    window.setTimeout(() => setStep(food.surprise && !known ? "surprise" : "open"), FLIP_MS);
  };
  const orderOther = () => {
    usePlay.setState((s) => ({
      vars: { ...s.vars, passed: [s.vars.passed, food.id].filter(Boolean).join(",") },
    }));
    finish("change");
  };
  return (
    <div
      className="glass-rainbow pop text-ink flex max-h-full w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-[30px] p-4 sm:p-5"
      data-testid="food-serve"
      data-food={food.id}
      data-step={step}
      data-flipped={flipping}
    >
      <p className="text-center text-xl leading-[2.1] font-extrabold" data-testid="food-ordered">
        <RubyText text={t("food.ordered", { food: food.name })} />
      </p>
      {step === "covered" && (
        <>
          <FlipCard food={food} flipped={flipping} onFlip={reveal} />
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={reveal}
            disabled={flipping}
            data-testid="food-open"
          >
            <BtnIcon name="food" />
            <RubyText text={t("food.open")} />
          </button>
        </>
      )}
      {step === "surprise" && (
        <>
          <section
            className="pop flex flex-col items-center gap-1 rounded-2xl border-2 border-[#e0a43a] bg-[#fff4dc] px-4 py-2.5 text-center"
            data-testid="food-surprise"
          >
            <p className="text-2xl leading-[2.1] font-extrabold">
              <EmojiPic ch="😲" /> <RubyText text={t("food.surpriseTitle")} />
            </p>
            <p className="text-xl leading-[2.1] font-bold" data-testid="food-surprise-line">
              <RubyText text={food.surprise ?? ""} />
            </p>
          </section>
          <p className="text-cocoa text-center font-extrabold">
            <RubyText text={t("food.surpriseLead")} />
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={() => setStep("open")}
              data-testid="food-try"
            >
              <BtnIcon name="food" />
              <RubyText text={t("food.tryEat")} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-14 px-6 text-xl"
              onClick={orderOther}
              data-testid="food-other"
            >
              <BtnIcon name="food" />
              <RubyText text={t("food.orderOther")} />
            </button>
          </div>
          {/* 選ぶ ボタンを 先に 出す（720px の 高さでも 見える ように）。絵と 説明は その 下 */}
          <FoodDetail food={food} />
        </>
      )}
      {step === "open" && (
        <>
          <div key="open" className="pop">
            <FoodDetail food={food} price={price} />
          </div>
          <p className="text-cocoa text-center font-extrabold" data-testid="food-in-book">
            <EmojiPic ch="📖" /> <RubyText text={t("food.inBook")} />
          </p>
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={() => finish("eat")}
            data-testid="food-serve-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        </>
      )}
    </div>
  );
}

/**
 * 食べ物ずかん（メニューから いつでも 見られる）。たのんだ 料理は 絵と 説明が 出る。
 * まだの 料理は「？」の まま（名前だけ）。「？」を 全部 うめたく なるように、のこりの 数を 出す。
 */
export function FoodBook() {
  const eaten = useGame((s) => s.foods);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ? foodById(openId) : undefined;
  const count = foodBookCount(eaten);
  // おどろく 料理・居酒屋と コンビニの 料理は、ずかんから 自分で 調べられる（作り物の 食べ物の サイトを 読む）
  const notes = useGame((s) => s.foodNotes);
  const noteFood = useGame((s) => s.noteFood);
  const [researching, setResearching] = useState(false);

  if (open && researching) {
    return (
      <ResearchPanel
        siteId={`food-${researchKey(open)}`}
        onDone={() => {
          noteFood(researchKey(open));
          setResearching(false);
        }}
      />
    );
  }
  if (open) {
    return (
      <div className="flex flex-col items-center gap-3" data-testid="food-book-card">
        <FoodDetail food={open} />
        {hasResearchSite(`food-${researchKey(open)}`) &&
          (notes.includes(researchKey(open)) ? (
            <p
              className="rounded-full bg-[#1f7a55] px-4 py-1.5 text-lg font-extrabold text-white"
              data-testid="food-researched"
            >
              <EmojiPic ch="🔎" /> <RubyText text={t("food.researched")} /> ✓
            </p>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-12 px-6 text-lg"
              onClick={() => setResearching(true)}
              data-testid="food-research-open"
            >
              <BtnIcon name="search" />
              <RubyText text={t("food.research")} />
            </button>
          ))}
        <button
          type="button"
          className="btn btn-sub min-h-12 px-6"
          onClick={() => setOpenId(null)}
          data-testid="food-book-back"
        >
          <BtnIcon name="back" />
          <RubyText text={t("food.bookBack")} />
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-testid="food-book">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-cocoa font-bold">
          <RubyText text={t(count.got === 0 ? "food.bookEmpty" : "food.bookLead")} />
        </p>
        <span className="tag tag-amber px-4 text-lg" data-testid="food-book-count">
          {count.got} / {count.total}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {FOODS.map((food) => {
          const got = eaten.includes(food.id);
          return (
            <button
              key={food.id}
              type="button"
              className="pick-card relative h-full w-full flex-col items-center gap-1 rounded-[var(--r-box)] px-2.5 pt-3 pb-1.5 text-center disabled:bg-[#fdf6e6] disabled:text-[#8a7560]"
              onClick={() => setOpenId(food.id)}
              disabled={!got}
              data-testid={`food-book-${food.id}`}
              data-got={got}
            >
              <FoodPicture food={food} size="md" hidden={!got} />
              {/* おどろき度は、まだの 料理にも 出す（「★3つの 料理は 何だろう」と 食べて みたく なる ように） */}
              {food.odoroki && (
                <span
                  className="text-base leading-none"
                  data-testid={`food-book-odoroki-${food.id}`}
                >
                  <OdorokiStars n={food.odoroki} />
                </span>
              )}
              {got && hasResearchSite(`food-${researchKey(food)}`) && (
                <span
                  className="absolute top-1.5 right-1.5 grid h-10 w-10 place-items-center rounded-full bg-white text-2xl leading-none shadow-[var(--lift-s)]"
                  aria-hidden
                >
                  <EmojiPic ch="🔎" />
                  {notes.includes(researchKey(food)) && (
                    <EmojiPic ch="✅" className="absolute -right-1 -bottom-1 text-base" />
                  )}
                </span>
              )}
              <span className="mt-auto text-xl leading-[1.7] font-extrabold">
                <RubyText text={food.name} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
