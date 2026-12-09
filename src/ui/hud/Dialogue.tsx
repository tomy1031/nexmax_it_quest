import { useEffect, useState, type CSSProperties } from "react";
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

/** 名札の 色（話す 人ごと。濃い 色の 地に 白い 字）。 */
function speakerColor(who: string): string {
  if (who === "me") return "var(--color-leaf-btn)";
  if (who === "nexmax") return "var(--color-sky-btn)";
  if (who === "hendy") return "#cf6232";
  if (who === "yamamoto") return "#2f7a57";
  if (who === "announce") return "var(--color-amber-btn)";
  return "var(--color-cocoa-btn)";
}

const sideBtn = "btn btn-sub min-h-12 gap-1.5 px-4 py-2 text-base";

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
    <div className="pointer-events-auto absolute right-0 bottom-0 left-0 flex justify-center px-3 pt-8 pb-9 sm:px-6 sm:pb-10">
      <div
        role="group"
        onClick={() => dialogueNext()}
        className={`pop glass text-ink relative flex min-h-[9.5rem] w-full max-w-[920px] cursor-pointer items-center gap-5 rounded-[32px] px-5 pt-7 pb-8 text-left sm:px-8 ${earlier ? "border-amber-btn border-dashed" : announce ? "border-[#e0b248]" : ""}`}
        data-testid="dialogue"
        key={text}
      >
        {/* 名札（枠の 左上に 少し ななめに のる） */}
        <span className="absolute -top-5 left-6 flex items-center gap-2 sm:left-8">
          <span
            className="nameplate text-lg"
            style={{ "--p-bg": speakerColor(line.who) } as CSSProperties}
          >
            <RubyText text={speakerName(line.who, nickname)} />
          </span>
          {earlier ? (
            <span className="pill pill-amber text-sm" data-testid="dialogue-back-badge">
              <RubyText text={t("hud.backBadge")} />
            </span>
          ) : null}
        </span>
        {face ? (
          <img
            src={face}
            alt=""
            className={`h-20 w-20 shrink-0 self-center object-cover sm:h-24 sm:w-24 ${line.who === "nexmax" ? "bob" : "border-line bg-paper-3 rounded-full border-[3px] shadow-[0_3px_0_rgb(214_190_150/0.8)]"}`}
          />
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col items-start self-center">
          <span className="text-ink text-[26px] leading-[2.15] font-extrabold sm:text-[28px]">
            <GlossText text={text} />
          </span>
        </span>
        {/* ボタンは 枠の 下の ふちに のせる（文の 場所を 広く 使う） */}
        <span className="absolute right-5 -bottom-6 flex flex-wrap items-center justify-end gap-2.5 sm:right-7">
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
              <span aria-hidden>◀</span> <RubyText text={t("hud.back")} />
            </button>
          ) : null}
          {canSpeak ? (
            <button
              type="button"
              aria-pressed={speaking}
              className={`${sideBtn} ${speaking ? "btn-amber" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setSpokenText(text);
                speakJa(text, { onEnd: () => setSpokenText("") });
              }}
              data-testid="dialogue-speak"
            >
              <span aria-hidden>🔊</span> <RubyText text={t("hud.speak")} />
            </button>
          ) : null}
          {/* つぎへ（大きめ。枠の どこを押しても 進む） */}
          <button
            type="button"
            className="btn btn-primary min-h-12 min-w-32 gap-1.5 px-5 py-2 text-lg"
            data-testid="dialogue-next"
          >
            <RubyText text={t("hud.next")} />
            <span className="next-nudge" aria-hidden>
              ▶
            </span>
          </button>
        </span>
      </div>
    </div>
  );
}
