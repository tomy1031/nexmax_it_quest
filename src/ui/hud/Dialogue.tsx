import { useEffect, useState } from "react";
import { canBack, dialogueNext, goBack, shownLine, useDialogueBack } from "@/lib/dialogue-back";
import { speakJa, stopSpeak, useCanSpeak } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { useAppSettings } from "@/lib/app-settings";
import { usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

function speakerName(who: string, nickname: string): string {
  if (who === "me") return nickname;
  return t(`speaker.${who}` as UiKey);
}

function speakerBadgeColor(who: string): string {
  if (who === "me") return "bg-[#1f9b6c]";
  if (who === "nexmax") return "bg-[#1e80cf]";
  if (who === "hendy") return "bg-[#d66838]";
  if (who === "yamamoto") return "bg-[#2f6b4f]";
  if (who === "announce") return "bg-[#8f6626]";
  // SES の ステージ（docs/design/12 §3）: りささん（営業）・奥田さん（先輩）・木村さん（ネオンモール）
  if (who === "risa") return "bg-[#3d5a8a]";
  if (who === "okuda") return "bg-[#2E4034]";
  if (who === "kimura") return "bg-[#5f6570]";
  return "bg-[#6e5648]";
}

const sideBtn =
  "flex min-h-11 items-center justify-center gap-1 rounded-2xl border-2 border-[#3b2c23] bg-[#4a382c] px-3 py-2 text-base font-extrabold text-white";

/**
 * セリフの 枠（1画面 1文）。枠の どこを 押しても 次へ 進む。
 * 文の 中の 点線の ことばは 押すと 助けが 出る（GlossText。進まない）。
 * 枠は button に しない（中に 押せる ことばを 入れるため）。
 */
export function Dialogue() {
  const current = usePlay((s) => s.line);
  const log = usePlay((s) => s.log);
  const back = useDialogueBack((s) => s.back);
  const canSpeak = useCanSpeak();
  const [spokenText, setSpokenText] = useState("");
  const nickname = useGame((s) => s.profile.nickname);
  // 台本の 変数（メニューで 決めた 料理の %food% など）
  const vars = usePlay((s) => s.vars);
  const name = useGame((s) => s.profile.name);
  const teacher = useAppSettings((s) => s.teacherName);
  // 新しい セリフが 来たら 今の セリフに 戻す
  useEffect(() => {
    useDialogueBack.getState().reset();
  }, [current]);
  const line = current ? (shownLine(log, back) ?? current) : null;
  const text0 = line ? fill(line.text, { ...vars, nickname, name, teacher }) : "";
  // 見せる セリフが 変わったら 声を 止める。閉じる ときも 止める
  useEffect(() => {
    stopSpeak();
  }, [text0]);
  useEffect(() => () => stopSpeak(), []);
  if (!line) return null;
  const earlier = back > 0;
  const text = fill(line.text, { ...vars, nickname, name, teacher });
  const speaking = spokenText === text;
  // 撮った顔写真はキャラのセリフに出さない（tomy さん 2026-12-04）
  const face =
    line.who === "nexmax"
      ? `${BASE}img/nexmax/${line.pose ?? "guide"}.webp`
      : line.who === "hendy" || line.who === "yamamoto"
        ? `${BASE}img/people/${line.who}.webp`
        : null;
  const announce = line.who === "announce";
  return (
    <div className="pointer-events-auto absolute right-0 bottom-0 left-0 flex justify-center p-3 sm:p-5">
      <div
        role="group"
        onClick={() => dialogueNext()}
        className={`pop text-ink flex w-full max-w-4xl cursor-pointer items-end gap-4 rounded-[30px] p-4 text-left sm:p-5 ${earlier ? "glass border-2 border-dashed border-[#e0a020]" : announce ? "glass border-[#e0b248]" : "glass-rainbow"}`}
        data-testid="dialogue"
        key={text}
      >
        {face ? (
          <img
            src={face}
            alt=""
            className={`h-20 w-20 shrink-0 rounded-2xl object-cover sm:h-24 sm:w-24 ${line.who === "nexmax" ? "bob" : "border-2 border-[#e6d4b3] bg-[#f8efdc]"}`}
          />
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border border-white/60 px-3.5 py-0.5 text-sm font-extrabold text-white shadow-xs ${speakerBadgeColor(line.who)}`}
            >
              <RubyText text={speakerName(line.who, nickname)} />
            </span>
            {earlier ? (
              <span
                className="inline-flex items-center rounded-full bg-[#8a5a0c] px-3 py-0.5 text-sm font-extrabold text-white"
                data-testid="dialogue-back-badge"
              >
                <RubyText text={t("hud.backBadge")} />
              </span>
            ) : null}
          </span>
          <span className="text-ink text-2xl leading-[2.4] font-extrabold sm:text-[1.7rem]">
            <GlossText text={text} />
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end">
          {canBack(log, back) ? (
            <button
              type="button"
              className={sideBtn}
              onClick={(e) => {
                e.stopPropagation();
                goBack();
              }}
              data-testid="dialogue-back"
            >
              ◀ <RubyText text={t("hud.back")} />
            </button>
          ) : null}
          {canSpeak ? (
            <button
              type="button"
              aria-pressed={speaking}
              className={`${sideBtn} ${speaking ? "bg-[#8a5a0c] ring-2 ring-[#e0a020]" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setSpokenText(text);
                speakJa(text, { onEnd: () => setSpokenText("") });
              }}
              data-testid="dialogue-speak"
            >
              🔊 <RubyText text={t("hud.speak")} />
            </button>
          ) : null}
          {/* つぎへ（大きめ。枠の どこを押しても 進む） */}
          <button
            type="button"
            className="btn btn-primary min-h-11 min-w-28 px-4 py-2 text-base"
            data-testid="dialogue-next"
          >
            <RubyText text={t("hud.next")} /> ▶
          </button>
        </span>
      </div>
    </div>
  );
}
