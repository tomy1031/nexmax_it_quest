import { useEffect, useRef } from "react";
import { useDialogueAudio } from "@/lib/dialogue-audio";
import { canBack, dialogueNext, goBack, shownLine, useDialogueBack } from "@/lib/dialogue-back";
import { speakJa, stopSpeak, useSpeakState } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { useAppSettings } from "@/lib/app-settings";
import { usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const BASE = import.meta.env.BASE_URL;
const MATSUI_DRAFT = "img/people/matsui-3d.webp";

function speakerName(who: string, nickname: string): string {
  if (who === "me") return nickname;
  return t(`speaker.${who}` as UiKey);
}

function speakerBadgeColor(who: string): string {
  if (who === "me") return "bg-[#1f9b6c]";
  if (who === "nexmax") return "bg-[#1e80cf]";
  if (who === "hendy") return "bg-[#d66838]";
  if (who === "yamamoto") return "bg-[#2f6b4f]";
  if (who === "matsui") return "bg-[#26365e]";
  if (who === "teacher") return "bg-[#d4578a]";
  if (who === "announce") return "bg-[#8f6626]";
  // SES の ステージ（docs/design/12 §3）: りささん（営業）・奥田さん（先輩）・木村さん（ネオンモール）
  if (who === "risa") return "bg-[#3d5a8a]";
  if (who === "okuda") return "bg-[#2E4034]";
  if (who === "kimura") return "bg-[#5f6570]";
  if (who === "harada") return "bg-[#2f3a4d]";
  if (who === "mori") return "bg-[#7a5f8a]";
  if (who === "tanaka") return "bg-[#4f6b5a]";
  return "bg-[#6e5648]";
}

const sideBtn =
  "flex min-h-11 items-center justify-center gap-1 rounded-2xl border-2 border-[#3b2c23] bg-[#4a382c] px-3 pt-2.5 pb-1.5 text-base leading-snug font-extrabold text-white shadow-[0_3px_0_#3b2c23]";

/**
 * セリフの 枠（1画面 1文）。枠の どこを 押しても 次へ 進む。
 * 文の 中の 点線の ことばは 押すと 助けが 出る（GlossText。進まない）。
 * 枠は button に しない（中に 押せる ことばを 入れるため）。
 */
export function Dialogue({ autoReadPaused }: { autoReadPaused: boolean }) {
  const current = usePlay((s) => s.line);
  const log = usePlay((s) => s.log);
  const back = useDialogueBack((s) => s.back);
  const nickname = useGame((s) => s.profile.nickname);
  // 台本の 変数（メニューで 決めた 料理の %food% など）
  const vars = usePlay((s) => s.vars);
  const name = useGame((s) => s.profile.name);
  const teacher = useAppSettings((s) => s.teacherName);
  const { accountId, enabled, sound } = useDialogueAudio();
  const autoRead = enabled && sound;
  const blocked = usePlay((s) =>
    Boolean(s.panel || s.choice || s.wordPreview || s.wordCheck || s.lock || s.tip),
  );
  const autoReadLine = useRef<{ line: typeof current; account: string | null } | null>(null);
  // OFF のあいだに聞きたい文を出し、ONに戻したらその文から再開できる。
  useEffect(() => {
    if (!enabled) autoReadLine.current = null;
  }, [enabled]);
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
  useEffect(() => {
    if (!autoRead || autoReadPaused || blocked || !current || back !== 0 || !text0) return;
    let cancel: (() => void) | undefined;
    const frame = window.requestAnimationFrame(() => {
      // 先に クリック・キー操作が あった 画面だけ。ブラウザの 再生制限は 今までの まま。
      if (!navigator.userActivation?.hasBeenActive || document.visibilityState !== "visible")
        return;
      if (autoReadLine.current?.line === current && autoReadLine.current.account === accountId)
        return;
      if (useSpeakState.getState().status !== "idle") return;
      autoReadLine.current = { line: current, account: accountId };
      cancel = speakJa(text0, { who: current.who, localOnly: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      cancel?.();
    };
  }, [accountId, autoRead, autoReadPaused, back, blocked, current, text0]);
  if (!line) return null;
  const earlier = back > 0;
  const text = fill(line.text, { ...vars, nickname, name, teacher });
  // 撮った顔写真はキャラのセリフに出さない（tomy さん 2026-12-04）
  const face =
    line.who === "nexmax"
      ? `${BASE}img/nexmax/${line.pose ?? "guide"}.webp`
      : line.who === "hendy" || line.who === "yamamoto" || line.who === "matsui"
        ? `${BASE}img/people/${line.who}.webp`
        : null;
  const announce = line.who === "announce";
  return (
    <div className="pointer-events-auto absolute right-0 bottom-0 left-0 flex justify-center p-3 sm:p-5">
      <div
        role="group"
        onClick={() => dialogueNext()}
        // せまい 幅（スマホ）では、ボタンを セリフの 下の 段に 回す（セリフが 1語ずつ 縦に ならばない・「聞く」が はみ出さない）
        className={`pop text-ink flex w-full max-w-4xl cursor-pointer flex-wrap items-end gap-3 rounded-[30px] p-4 text-left sm:flex-nowrap sm:gap-4 sm:p-5 ${earlier ? "glass border-2 border-dashed border-[#e0a020]" : announce ? "glass border-[#e0b248]" : "glass-rainbow"}`}
        data-testid="dialogue"
        key={text}
      >
        {face ? (
          <img
            src={face}
            alt=""
            // 松井社長の 本物の 絵（docs/codex/社長の話の絵.md）が まだ 無い 間は、3D で 撮った 仮の 絵を 出す
            onError={(e) => {
              const img = e.currentTarget;
              if (line.who === "matsui" && !img.src.endsWith(MATSUI_DRAFT))
                img.src = `${BASE}${MATSUI_DRAFT}`;
            }}
            className={`h-14 w-14 shrink-0 self-start rounded-2xl object-cover sm:h-24 sm:w-24 sm:self-end ${line.who === "nexmax" ? "bob" : "border-2 border-[#e6d4b3] bg-[#f8efdc]"}`}
          />
        ) : null}
        <span className="flex min-w-[60%] flex-1 flex-col items-start gap-1 sm:min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border border-white/60 px-3.5 pt-1.5 pb-0.5 text-sm leading-snug font-extrabold text-white shadow-xs ${speakerBadgeColor(line.who)}`}
            >
              <RubyText text={speakerName(line.who, nickname)} />
            </span>
            {earlier ? (
              <span
                className="inline-flex items-center rounded-full bg-[#8a5a0c] px-3 pt-1.5 pb-0.5 text-sm leading-snug font-extrabold text-white"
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
        <span className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2 self-end">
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
          <SpeakButton text={text} who={line.who} stopPropagation testid="dialogue-speak" />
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
