import { useEffect, useState } from "react";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  allPlaced,
  cardsIn,
  furikaeriOf,
  judgeReason,
  place,
  placementText,
  unplace,
  useFurikaeriBoard,
} from "@/lib/furikaeri";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { StuckModel } from "@/ui/hud/StuckModel";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiText } from "@/ui/EmojiPic";

/** 箱の 色（1つ目 = 緑・2つ目 = こはく色。札は うすい 色、箱の 名前は こい 色）。 */
const BOX_STYLE = [
  { tag: "tag-green", body: "bg-[#dff3e6]" },
  { tag: "tag-amber", body: "bg-[#ffeecb]" },
] as const;

type Step = "sort" | "reason" | "done";

/**
 * ふりかえりの 画面（台本の panel "furikaeri"。docs/design/19_案件の構成.md §14）。
 * 1. 自分の 体験の カードを 2つの 箱に 分ける（正解を 決めない。どちらに 入れても よい）。カードの 下の 2つの ボタンで 入れる。
 *    入れた カードは 箱の 中に 出て、押すと もどる。3D の ホワイトボードにも 同じ 分け方が 出る。
 * 2. 1枚 選んで、理由を 1文で 書く（「から」「ので」が あれば 合格。中身の 正しさは 見ない）。ヒントは 押した 時だけ 3段。
 * 3D の ホワイトボードが 上に 見える ように、画面の 下に 出す（画面を 暗く しない）。
 */
export function FurikaeriPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const sort = furikaeriOf(id);
  const [placement, setPlacement] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>("sort");
  const [chosen, setChosen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [fails, setFails] = useState(0);
  const setBoard = useFurikaeriBoard((s) => s.set);

  // 3D の ホワイトボードに 今の 分け方を 映す
  useEffect(() => {
    setBoard(id, placement);
  }, [id, placement, setBoard]);

  if (!sort) return null;
  const done = allPlaced(sort, placement);
  const boxOf = (cardId: string) => sort.boxes.find((b) => b.id === placement[cardId]);

  const toReason = () => {
    // 先生の 画面へ: 分けた 結果（正解は ない）
    logInput({
      kind: "choice",
      itemId: `furikaeri:${sort.id}:sort`,
      label: sort.title,
      answer: placementText(sort, placement),
    });
    playSfx("click");
    setStep("reason");
  };

  const check = () => {
    const card = sort.cards.find((c) => c.id === chosen);
    const ok = judgeReason(text, sort.reason);
    logAnswer({
      kind: "write",
      itemId: `furikaeri:${sort.id}:reason`,
      label: `${sort.title}：${card?.text ?? ""}`,
      answer: `${boxOf(chosen ?? "")?.label ?? ""}「${card?.text ?? ""}」${text}`,
      result: ok ? "ok" : "ng",
    });
    setVerdict(ok);
    playSfx(ok ? "ok" : "ng");
    if (ok) setStep("done");
    else setFails((n) => n + 1);
  };

  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-2 sm:p-4"
      data-testid="furikaeri"
      data-step={step}
    >
      <div className="pop text-ink clip-board phone:max-h-[var(--panel-h)] flex max-h-[min(82vh,640px)] w-full max-w-5xl flex-col overflow-hidden">
        <PanelHead icon="🗂️" title={sort.title} paper />

        {step === "sort" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-5 pt-1.5 pb-2">
            <p className="cream-box rounded-2xl px-4 pt-2.5 pb-1.5 text-lg font-extrabold">
              <GlossText text={sort.lead} />
            </p>
            {/* まだ 入れて いない カード（下の 2つの ボタンで 箱に 入れる） */}
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="furikaeri-cards">
              {sort.cards
                .filter((c) => placement[c.id] === undefined)
                .map((c) => (
                  <li
                    key={c.id}
                    className="paper-card flex flex-col justify-between gap-1 px-2 pt-1.5 pb-2.5"
                    data-testid={`furikaeri-card-${c.id}`}
                  >
                    <span className="flex items-center gap-2 px-1 pt-1.5 text-lg leading-snug font-extrabold">
                      <span aria-hidden className="text-2xl">
                        <EmojiText text={c.icon} />
                      </span>
                      <RubyText text={c.text} />
                    </span>
                    <span className="grid grid-cols-2 gap-1.5 sm:grid-cols-1">
                      {sort.boxes.map((b, i) => (
                        <button
                          key={b.id}
                          type="button"
                          className={`pick-card min-h-11 items-center justify-start gap-1.5 px-2 pt-1 pb-0.5 text-left text-base leading-snug break-keep max-sm:flex-col max-sm:justify-center max-sm:gap-0 max-sm:text-center max-sm:text-sm lg:min-h-10 ${BOX_STYLE[i]!.body}`}
                          onClick={() => {
                            playSfx("click");
                            setPlacement((p) => place(sort, p, c.id, b.id));
                          }}
                          aria-label={b.label}
                          data-testid={`furikaeri-put-${c.id}-${b.id}`}
                        >
                          <span aria-hidden className="text-xl leading-none">
                            <EmojiText text={b.icon} />
                          </span>
                          <RubyText text={b.label} />
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
            </ul>
            {done && (
              <p className="say-ok text-lg" data-testid="furikaeri-sorted">
                <RubyText text={sort.sortDone} />
              </p>
            )}
            {/* 2つの 箱（入れた カードを 押すと もどる） */}
            <div className="grid gap-3 sm:grid-cols-2">
              {sort.boxes.map((b, i) => (
                <section
                  key={b.id}
                  className={`flex min-h-[7.5rem] flex-col gap-1 rounded-[1.6rem] p-3 ${BOX_STYLE[i]!.body}`}
                  data-testid={`furikaeri-box-${b.id}`}
                >
                  <h3 className={`tag self-start text-lg ${BOX_STYLE[i]!.tag}`}>
                    <span aria-hidden>
                      <EmojiText text={b.icon} />
                    </span>
                    <RubyText text={b.label} />
                    <span className="text-base">{cardsIn(sort, placement, b.id).length}</span>
                  </h3>
                  <ul className="flex flex-wrap gap-2">
                    {cardsIn(sort, placement, b.id).map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          className="pick-card min-h-11 items-center gap-1 px-3 pt-1.5 pb-1 text-base leading-snug font-bold"
                          onClick={() => {
                            playSfx("click");
                            setPlacement((p) => unplace(p, c.id));
                          }}
                          data-testid={`furikaeri-in-${c.id}`}
                        >
                          <span aria-hidden>
                            <EmojiText text={c.icon} />
                          </span>
                          <RubyText text={c.text} />
                          <span aria-hidden className="text-cocoa ml-1">
                            ↩
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <GlossChips
                    className=""
                    texts={cardsIn(sort, placement, b.id).map((c) => c.text)}
                  />
                </section>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pt-3 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="cream-box flex-1 rounded-2xl px-4 pt-3 pb-2 text-lg font-extrabold">
                <GlossText text={sort.reason.lead} />
              </p>
              {step === "reason" && <HintLadder ladder={sort.reason.ladder} />}
            </div>
            {/* カードを 1枚 選ぶ（入れた 箱の 色） */}
            <div className="flex flex-wrap gap-1.5" data-testid="furikaeri-pick">
              {sort.cards.map((c) => {
                const i = sort.boxes.findIndex((b) => b.id === placement[c.id]);
                const on = chosen === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={step === "done"}
                    className={`pick-card min-h-11 items-center gap-1 px-3 pt-1.5 pb-1 text-base leading-snug font-bold ${BOX_STYLE[i < 0 ? 0 : i]!.body}`}
                    onClick={() => {
                      playSfx("click");
                      setChosen(c.id);
                      setVerdict(null);
                    }}
                    aria-pressed={on}
                    data-testid={`furikaeri-pick-${c.id}`}
                  >
                    <span aria-hidden>
                      <EmojiText text={c.icon} />
                    </span>
                    <RubyText text={c.text} />
                  </button>
                );
              })}
            </div>
            <GlossChips texts={sort.cards.map((c) => c.text)} />
            <div
              className="flex flex-wrap items-center gap-2"
              data-hint-target="furikaeri-frames"
              data-testid="furikaeri-frames"
            >
              <span className="tag tag-teal">
                <RubyText text={t("sheet.frame")} />
              </span>
              {sort.reason.frames.map((f) => (
                <span
                  key={f}
                  className="cream-box rounded-2xl px-4 pt-3 pb-1.5 text-lg leading-snug font-bold"
                >
                  <RubyText text={f} />
                </span>
              ))}
            </div>
            <textarea
              className="input min-h-[4.5rem] text-lg"
              value={text}
              disabled={!chosen || step === "done"}
              placeholder={chosen ? t("chat.inputPlaceholder") : t("furikaeri.pickFirst")}
              onChange={(e) => {
                setText(e.target.value);
                setVerdict(null);
              }}
              data-testid="furikaeri-input"
            />
            {verdict !== null && (
              <p
                // カードが 多いと 下に かくれるので、判定が 出たら 見える 所まで 動かす
                ref={(el) => el?.scrollIntoView({ block: "nearest" })}
                className={`text-xl leading-[1.9] ${verdict ? "say-ok" : "say-ng"}`}
                data-testid="furikaeri-verdict"
                data-ok={verdict ? "1" : "0"}
              >
                <RubyText text={verdict ? sort.reason.ok : sort.reason.miss} />
              </p>
            )}
            {step === "reason" && sort.reason.model && fails >= TALK_STUCK_AFTER && (
              <StuckModel lines={[sort.reason.model]} onSkip={onDone} testid="furikaeri" />
            )}
          </div>
        )}

        <footer className="flex flex-wrap items-center gap-3 px-5 pt-1.5 pb-3">
          {step === "reason" && (
            <button
              type="button"
              className="btn btn-sub min-h-12 px-5"
              onClick={() => {
                playSfx("click");
                setStep("sort");
                setVerdict(null);
              }}
              data-testid="furikaeri-back"
            >
              <BtnIcon name="back" />
              <RubyText text={t("furikaeri.back")} />
            </button>
          )}
          {step === "sort" && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
              disabled={!done}
              onClick={toReason}
              data-testid="furikaeri-next"
            >
              <RubyText text={t("sheet.next")} /> <BtnIcon name="next" end />
            </button>
          )}
          {step === "reason" && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
              disabled={!chosen || !text.trim()}
              onClick={check}
              data-testid="furikaeri-check"
            >
              <BtnIcon name="check" />
              <RubyText text={t("sheet.check")} />
            </button>
          )}
          {step === "done" && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
              onClick={() => {
                playSfx("click");
                onDone();
              }}
              data-testid="furikaeri-done"
            >
              <RubyText text={t("sheet.next")} /> <BtnIcon name="next" end />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
