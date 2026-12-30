import { useState } from "react";
import type { JunbanTask } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { junbanTaskOf, wrongTurn } from "@/lib/code-shigoto";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { JibunWrite, WorkLead } from "@/ui/hud/JibunWrite";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";

/**
 * 重なった 仕事の 順番を 決める 画面（台本の panel "junban"、mode は content/junban.json の id。docs/design/32_1人で進める仕事.md §3）。
 * カードを する 順に 押す → 順番と わけを、自分の 言葉で 先輩に 伝える（選ぶだけで 終わらない）。
 */
export function JunbanPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const task = junbanTaskOf(id);
  const [set, setSet] = useState(false);
  if (!task) return null;
  return (
    <div
      className="pop text-ink laptop flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="junban"
      data-mode={id}
      data-step={set ? "why" : "order"}
    >
      <PanelHead icon="🗂️" title={task.title}>
        <span className="ml-auto rounded-full bg-black/20 px-3 pt-2 pb-0.5 text-base font-extrabold text-white">
          <EmojiPic ch="🕘" /> <RubyText text={task.now} />
        </span>
      </PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-5">
        <WorkLead text={set ? task.why.lead : task.lead} />
        <Order task={task} onSet={() => setSet(true)} />
        {set && (
          <div className="mt-3">
            <JibunWrite
              id={`junban:${id}:why`}
              title={task.title}
              write={task.why}
              onDone={onDone}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function Order({ task, onSet }: { task: JunbanTask; onSet: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const press = (id: string) => {
    if (note?.ok) return;
    playSfx("click");
    setNote(null);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const check = () => {
    const wrong = wrongTurn(task, picked);
    logAnswer({
      kind: "choice",
      itemId: `junban:${task.id}`,
      label: task.lead,
      answer: picked.map((id) => task.cards.find((c) => c.id === id)!.what).join(" → "),
      result: wrong ? "ng" : "ok",
    });
    playSfx(wrong ? "ng" : "ok");
    setNote({ ok: !wrong, text: wrong ? wrong.miss : task.ok });
    if (wrong) setPicked([]);
    else onSet();
  };
  return (
    <div className="flex flex-col gap-3" data-hint-target="junban-cards">
      <div className="grid gap-3 md:grid-cols-3">
        {task.cards.map((c) => {
          const no = picked.indexOf(c.id) + 1;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => press(c.id)}
              aria-pressed={no > 0}
              className={`paper-card relative flex flex-col justify-start px-5 pt-4 pb-3 text-left transition ${no ? "outline-4 outline-[#1d7a86]" : "hover:bg-[#eef9fb]"}`}
              data-testid={`junban-${c.id}`}
              data-no={no || ""}
            >
              {no > 0 && (
                <span className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-[#1d7a86] text-xl font-extrabold text-white">
                  {no}
                </span>
              )}
              <span className="block pr-12 text-base leading-[2] font-extrabold text-[#17697a]">
                <EmojiPic ch={c.icon} />{" "}
                <RubyText text={t(`speaker.${c.from}` as Parameters<typeof t>[0])} />
              </span>
              <span className="block text-lg leading-[2] font-extrabold">
                <RubyText text={c.what} />
              </span>
              {[
                ["⏰", c.until],
                ["⏳", c.time],
                ["🙋", c.now],
              ].map(([icon, text]) => (
                <span key={icon} className="block text-base leading-[2] font-bold">
                  <EmojiPic ch={icon!} /> <RubyText text={text!} />
                </span>
              ))}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {note && (
          <p
            className={`pop min-w-0 flex-1 basis-56 text-lg leading-relaxed ${note.ok ? "say-ok" : "say-ng"}`}
            role="status"
            data-testid="junban-note"
            data-ok={note.ok ? "1" : "0"}
          >
            {note.ok ? "✓ " : "✕ "}
            <GlossText text={note.text} />
          </p>
        )}
        {!note?.ok && (
          <>
            <HintLadder ladder={task.ladder} />
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-14 px-7 text-lg"
              disabled={picked.length !== task.cards.length}
              onClick={check}
              data-testid="junban-set"
            >
              <BtnIcon name="good" />
              <RubyText text={t("junban.set")} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
