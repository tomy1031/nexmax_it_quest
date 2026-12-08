import { useEffect, useState } from "react";
import type { FoodEntry } from "@/content/schema";
import { FOODS, foodBookCount, foodById, isHidden, menuFoods, researchKey } from "@/lib/foods";
import { speakJa, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { hasResearchSite, ResearchPanel } from "@/ui/hud/ResearchPanel";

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
        className={`${box} grid shrink-0 place-items-center rounded-2xl border-2 border-[#4a3610] bg-[#7a5a1e] ${emoji} font-extrabold text-white`}
        aria-hidden
        data-testid="food-hidden"
      >
        ？
      </span>
    );
  }
  if (food.img) {
    return (
      <img
        src={`${BASE}img/foods/${food.img}`}
        alt=""
        className={`${box} shrink-0 rounded-2xl border-2 border-[#e6d4b3] bg-white object-cover`}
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
      {food.icon}
    </span>
  );
}

function Price({ food }: { food: FoodEntry }) {
  return (
    <span className="font-extrabold">
      {food.price.toLocaleString()}
      <RubyText text={t("tm.yen")} />
    </span>
  );
}

/**
 * 料理の カード（絵・名前・やさしい 日本語・英語・ねだん・味の ことば）。
 * hidden の ときは 名前と ねだんだけ 出して「たのむと 分かります。」と 書く。
 */
export function FoodDetail({ food, hidden = false }: { food: FoodEntry; hidden?: boolean }) {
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
            <Price food={food} />
            {canSpeak && (
              <button
                type="button"
                className="btn btn-sky px-4 py-1.5"
                onClick={() => speakJa(food.name)}
              >
                🔊 <RubyText text={t("hud.speak")} />
              </button>
            )}
          </div>
        </div>
      </div>
      <section className="cream-box flex w-full flex-col items-center gap-1 rounded-2xl px-4 py-2.5">
        {hidden ? (
          <p className="text-xl leading-[2.1] font-bold sm:text-2xl" data-testid="food-mystery">
            <RubyText text={t("food.mysteryLead")} />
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
  level?: FoodEntry["level"];
  /** 上級の 2回目（売り切れの あと）。1回目に 選んだ 料理は「売り切れ」で 押せない。 */
  again?: boolean;
  onDone: () => void;
}) {
  const eaten = useGame((s) => s.foods);
  const soldout = usePlay((s) => (again ? s.vars.soldout : undefined));
  const [openId, setOpenId] = useState<string | null>(null);
  const list = menuFoods(level);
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
        // 上級の 1回目に 選んだ 料理は、あとで「売り切れ」に なる
        ...(textOnly && !again ? { soldout: food.id } : {}),
      },
    }));
    onDone();
  };

  return (
    <div
      className="glass-light pop text-ink flex max-h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-[28px] p-4 sm:p-5"
      data-testid="food-menu"
    >
      {open ? (
        <>
          <FoodDetail food={open} hidden={hiddenOf(open)} />
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn btn-sub min-h-14 px-6 text-lg"
              onClick={() => setOpenId(null)}
              data-testid="food-card-back"
            >
              <RubyText text={t("food.back")} />
            </button>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={() => choose(open)}
              data-testid="food-choose"
            >
              <RubyText text={t("food.choose")} />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-0.5 text-center">
            <h3 className="text-2xl font-extrabold">
              <RubyText text={t(textOnly ? "food.menuTitleAdv" : "food.menuTitle")} />
            </h3>
            <p className="text-cocoa font-bold">
              <RubyText text={t(textOnly ? "food.menuLeadAdv" : "food.menuLead")} />
            </p>
          </div>
          {textOnly ? (
            <div className="flex flex-col gap-2" data-testid="food-text-menu">
              {list.map((food) => {
                const out = food.id === soldout;
                return (
                  <button
                    key={food.id}
                    type="button"
                    className="cream-box flex items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left transition hover:-translate-y-0.5 disabled:opacity-60"
                    onClick={() => setOpenId(food.id)}
                    disabled={out}
                    data-testid={`food-item-${food.id}`}
                    data-soldout={out}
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
                      <Price food={food} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {list.map((food) => (
                <button
                  key={food.id}
                  type="button"
                  className="cream-box flex flex-col items-center gap-1 rounded-2xl p-2.5 text-center transition hover:-translate-y-0.5"
                  onClick={() => setOpenId(food.id)}
                  data-testid={`food-item-${food.id}`}
                >
                  <FoodPicture food={food} size="md" hidden={isHidden(food, eaten)} />
                  <span className="text-lg leading-[1.9] font-extrabold">
                    <RubyText text={food.name} />
                  </span>
                  <Price food={food} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * 料理が 来る 画面（台本の panel "food-serve"）。メニューで 決めた 料理を 大きく 出す。
 * 「？」の 料理は、ふたを 開けるまで かくして おく（開けると 絵と 説明が 出て、食べ物ずかんに 入る）。
 * 何を たのんだかは、はっきり 書く（「納豆定食を たのみました。」）。
 */
export function FoodServePanel({ onDone }: { onDone: () => void }) {
  const id = usePlay((s) => s.vars.foodid);
  const food = id ? foodById(id) : undefined;
  // 開いた ときに「？」だったか（ずかんに 入れた あとも、この 画面の 間は おぼえて おく）
  const [covered, setCovered] = useState(() =>
    food ? isHidden(food, useGame.getState().foods) : false,
  );

  useEffect(() => {
    // メニューを 通らずに 開いた ときは、何も 出さずに 先へ 進む
    if (!food) onDone();
    else if (!covered) useGame.getState().eatFood(food.id);
  }, [food, covered, onDone]);

  if (!food) return null;
  return (
    <div
      className="glass-light pop text-ink flex max-h-full w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-[28px] p-4 sm:p-5"
      data-testid="food-serve"
      data-food={food.id}
    >
      <p className="text-center text-xl leading-[2.1] font-extrabold" data-testid="food-ordered">
        <RubyText text={t("food.ordered", { food: food.name })} />
      </p>
      {covered ? (
        <>
          <div className="grid place-items-center">
            <FoodPicture food={food} size="lg" hidden />
          </div>
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={() => setCovered(false)}
            data-testid="food-open"
          >
            <RubyText text={t("food.open")} />
          </button>
        </>
      ) : (
        <>
          <div key="open" className="pop">
            <FoodDetail food={food} />
          </div>
          <p className="text-cocoa text-center font-extrabold" data-testid="food-in-book">
            📖 <RubyText text={t("food.inBook")} />
          </p>
          <button
            type="button"
            className="btn btn-primary min-h-14 self-center px-8 text-xl"
            onClick={onDone}
            data-testid="food-serve-next"
          >
            <RubyText text={t("hud.next")} />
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
              🔎 <RubyText text={t("food.researched")} /> ✓
            </p>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-12 px-6 text-lg"
              onClick={() => setResearching(true)}
              data-testid="food-research-open"
            >
              🔎 <RubyText text={t("food.research")} />
            </button>
          ))}
        <button
          type="button"
          className="btn btn-sub min-h-12 px-6"
          onClick={() => setOpenId(null)}
          data-testid="food-book-back"
        >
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
        <span
          className="rounded-full bg-[#8f6626] px-3 py-1 text-base font-extrabold text-white"
          data-testid="food-book-count"
        >
          {count.got} / {count.total}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FOODS.map((food) => {
          const got = eaten.includes(food.id);
          return (
            <button
              key={food.id}
              type="button"
              className="cream-box flex flex-col items-center gap-1 rounded-2xl p-2.5 text-center disabled:opacity-80"
              onClick={() => setOpenId(food.id)}
              disabled={!got}
              data-testid={`food-book-${food.id}`}
              data-got={got}
            >
              <FoodPicture food={food} size="md" hidden={!got} />
              {got && hasResearchSite(`food-${researchKey(food)}`) && (
                <span className="text-sm font-extrabold" aria-hidden>
                  {notes.includes(researchKey(food)) ? "🔎✓" : "🔎"}
                </span>
              )}
              <span className="text-lg leading-[1.9] font-extrabold">
                <RubyText text={food.name} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
