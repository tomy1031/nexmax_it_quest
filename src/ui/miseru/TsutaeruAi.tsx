import { useEffect, useRef, useState } from "react";
import type { MiseruSection } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { colorOf, MISERU, missingAll, TOP_MAX, zairyoById } from "@/lib/miseru";
import { startMiseru, useMiseru } from "@/lib/miseru-store";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { HintLadder } from "@/ui/hud/HintLadder";
import { MiseruSectionView } from "@/ui/miseru/MiseruPage";
import { pace } from "@/ui/miseru/pace";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { usePageEdit } from "@/ui/miseru/use-page-edit";
import { usePageImages } from "@/ui/miseru/use-page-images";
import { useVoice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";

const { ui: UI, ai: AI } = MISERU;

/** いちばん 上の 言葉を、自分で 書く 欄（字は そのまま ページに 出る）。 */
export function OwnTop({ onSet }: { onSet: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!open)
    return (
      <button
        type="button"
        className="btn btn-sub"
        onClick={() => setOpen(true)}
        data-testid="miseru-own-open"
      >
        ✍️ <RubyText text={UI.ownTopOpen} />
      </button>
    );
  return (
    <form
      className="flex w-full flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onSet(text);
        setOpen(false);
      }}
    >
      <input
        type="text"
        lang="ja"
        value={text}
        maxLength={TOP_MAX}
        placeholder={UI.ownTopPlace}
        aria-label={UI.ownTopPlace}
        onChange={(e) => setText(e.target.value)}
        className="text-ink min-h-12 min-w-48 flex-1 rounded-2xl border-2 border-[#8a7357] bg-white px-3 text-lg font-bold outline-none placeholder:text-base placeholder:text-[#7a6a58] focus:border-[#2f7d5b]"
        data-testid="miseru-own-input"
      />
      <button
        type="submit"
        className="btn btn-primary"
        disabled={!text.trim()}
        data-testid="miseru-own-set"
      >
        <RubyText text={UI.ownTopSet} />
      </button>
    </form>
  );
}

/** AI の 一言。 */
export function AiLine({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <p
      role="status"
      className="flex items-start gap-2 rounded-2xl border-2 border-[#9dbbe0] bg-[#eef5ff] px-3 pt-2 pb-1 text-lg leading-[1.9] font-bold"
      data-testid="miseru-ai"
    >
      <span aria-hidden>🤖</span>
      <span>
        <GlossText text={lines.join(" ")} />
      </span>
    </p>
  );
}

/**
 * 第1章「AIに 伝える」（自分の 席の パソコンの 画面。docs/design/26_ページを見せる.md §3）。
 * 左の メモを 押すと、右の ページの その 所が その場で できる。順番も、渡すかも 自由。
 * 聞いて いない 所は 空いた まま。直さなくても「見せに 行く」で 進める。
 */
export function TsutaeruAi({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState(false);
  const page = useMiseru((s) => s.page);
  const heard = useMiseru((s) => s.heard);
  const images = usePageImages();
  const [flash, setFlash] = useState<MiseruSection | null>(null);
  const boxes = useRef<Partial<Record<MiseruSection, HTMLDivElement | null>>>({});
  const flashTimer = useRef(0);
  const edit = usePageEdit(({ section }) => {
    playSfx("card");
    setFlash(section);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1600);
    window.setTimeout(
      () => boxes.current[section]?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      pace(60),
    );
  });
  const { setLines } = edit;
  const voice = useVoice({
    system: () => MISERU.aiPersona,
    voice: "Puck",
    onTurn: (text) => {
      if (text) void edit.ask(text, null, "speak");
      else edit.setLines([AI.askTarget]);
    },
  });

  useEffect(() => {
    let alive = true;
    void startMiseru().then(() => {
      if (!alive) return;
      const s = useMiseru.getState();
      const lost = missingAll(s.page).find((id) => !s.heard.includes(id));
      setLines([
        ...AI.first,
        ...(lost ? [AI.missing.replace("%label%", zairyoById(lost)!.label), AI.leaveOpen] : []),
      ]);
      setReady(true);
    });
    return () => {
      alive = false;
      window.clearTimeout(flashTimer.current);
    };
  }, [setLines]);

  if (!ready) return null;
  const memos = heard.map((id) => zairyoById(id)).filter((z) => z !== undefined);
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-3 sm:pb-3">
      <div
        className="pop text-ink flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#d9cbb3] bg-[#fffdf7] shadow-2xl sm:flex-row"
        data-testid="miseru"
        data-mode="tsutaeru"
      >
        <div className="flex max-h-[52%] shrink-0 flex-col gap-2.5 overflow-y-auto p-3 sm:max-h-none sm:w-[42%] sm:max-w-[430px] [&>*]:shrink-0">
          <div>
            <h3 className="text-xl leading-[1.9] font-extrabold">
              📒 <RubyText text={UI.memoTitle} />
            </h3>
            <p className="text-base leading-[1.9] font-bold">
              <RubyText text={memos.length > 1 ? UI.memoLead : UI.memoNone} />
            </p>
          </div>
          <ul className="flex flex-wrap gap-2" data-testid="miseru-memos">
            {memos.map((z) => {
              const given = page.given.includes(z.id);
              return (
                <li key={z.id}>
                  <button
                    type="button"
                    disabled={given}
                    onClick={() => edit.give(z.id)}
                    className={`flex items-center gap-2 rounded-2xl border-2 px-3 pt-2.5 pb-1.5 text-left text-base leading-tight font-extrabold ${given ? "border-[#1f7a52] bg-[#e3f4ea]" : "border-[#c9a35a] bg-[#fff6d8] hover:bg-[#ffefbe]"}`}
                    data-testid={`miseru-memo-${z.id}`}
                    data-given={given}
                  >
                    <span aria-hidden>{given ? "✅" : z.icon}</span>
                    <RubyText text={z.label} />
                  </button>
                </li>
              );
            })}
          </ul>
          <AiLine lines={edit.lines} />
          <div className="flex flex-col gap-2 rounded-2xl border-2 border-[#e6d4b3] bg-white p-2.5">
            <p className="text-base leading-[1.8] font-extrabold">
              💬 <RubyText text={UI.askAi} />
            </p>
            <TalkInput
              voice={voice}
              placeholder={UI.askAiPlace}
              busy={edit.busy}
              onSend={(text) => void edit.ask(text, null)}
              testid="miseru-ask"
            />
            <div className="flex flex-wrap gap-2">
              <OwnTop onSet={(text) => edit.run({ op: "top-text", text }, [AI.ownTop])} />
              {edit.undoable && (
                <button
                  type="button"
                  className="btn btn-sub"
                  onClick={edit.undo}
                  data-testid="miseru-undo"
                >
                  ↩️ <RubyText text={UI.undo} />
                </button>
              )}
            </div>
          </div>
          <HintLadder className={HINT_ROW} ladder={MISERU.ladders.tsutaeru} />
          <GlossChips texts={[...memos.map((z) => z.label), ...edit.lines]} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 border-t-2 border-[#e6d4b3] bg-[#efe9dc] p-3 sm:border-t-0 sm:border-l-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-lg leading-[1.8] font-extrabold">
              🖥️ <RubyText text={UI.pageTitle} />
            </p>
            <button
              type="button"
              className="btn btn-primary shrink-0"
              onClick={() => {
                voice.stop();
                onDone();
              }}
              data-testid="miseru-go"
            >
              <RubyText text={UI.go} /> ▶
            </button>
          </div>
          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-xl border-4 border-[#2c2f36] bg-white"
            style={{ backgroundColor: colorOf(page.color).soft }}
            data-testid="miseru-page"
            data-hint-target="miseru-page"
          >
            {page.order.map((s) => (
              <div
                key={s}
                ref={(el) => {
                  boxes.current[s] = el;
                }}
                className={flash === s ? "relative z-10 outline-4 outline-[#ffb02e]" : ""}
                data-testid={`miseru-section-${s}`}
              >
                <MiseruSectionView page={page} section={s} images={images} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
