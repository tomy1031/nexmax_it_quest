import { useEffect, useRef } from "react";
import { useDialogueAudio } from "@/lib/dialogue-audio";
import { canBack, dialogueNext, goBack, shownLine, useDialogueBack } from "@/lib/dialogue-back";
import { speakJa, stopSpeak, useSpeakState } from "@/lib/speak";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { useAppSettings } from "@/lib/app-settings";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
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
  if (who === "me") return "bg-[var(--c-green)]";
  if (who === "nexmax") return "bg-[#1e80cf]";
  if (who === "hendy") return "bg-[#c65a2b]";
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

/** 顔の 絵の ふち（切れた 頭が 出ない ように 丸く 切る）。ネクマックスは ふちなしで はずむ。 */
const FACE =
  "h-16 w-16 shrink-0 self-start sm:absolute sm:bottom-3 sm:left-3 sm:h-28 sm:w-28 sm:self-auto low:absolute low:self-auto low:bottom-2 low:left-2.5 low:h-[4.75rem] low:w-[4.75rem]";

/**
 * セリフの 枠（1画面 1文）。枠の どこを 押しても 次へ 進む。
 * 文の 中の 点線の ことばは 押すと 助けが 出る（GlossText。進まない）。
 * 枠は button に しない（中に 押せる ことばを 入れるため）。
 */
export function Dialogue({
  autoReadPaused,
  covered = false,
}: {
  autoReadPaused: boolean;
  /** メニュー・日報が 上に ある（箱が 半分 見えない ように しまう）。 */
  covered?: boolean;
}) {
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
  // パネル・選択肢などが 出て いる 間は しまう（うしろに 箱が 半分 見えない ように）
  if (!line || blocked || covered) return null;
  const earlier = back > 0;
  const text = fill(line.text, { ...vars, nickname, name, teacher });
  // 撮った顔写真はキャラのセリフに出さない（tomy さん 2026-12-04）
  const face =
    line.who === "nexmax"
      ? `${BASE}img/nexmax/${line.pose ?? "guide"}.webp`
      : line.who === "hendy" || line.who === "yamamoto" || line.who === "matsui"
        ? `${BASE}img/people/${line.who}.webp`
        : null;
  return (
    <div className="phone:@container low:pt-5 low:pb-6 pointer-events-auto absolute right-0 bottom-0 left-0 flex justify-center px-3 pt-8 pb-8 sm:px-5">
      <div
        role="group"
        onClick={() => dialogueNext()}
        className={`pop bubble low:pt-8 low:pr-6 low:pb-7 w-full max-w-4xl cursor-pointer px-5 pt-7 pb-8 text-left sm:pr-10 sm:pb-9 ${face ? "low:min-h-[5.6rem] low:pl-[6.2rem] sm:min-h-36 sm:pl-37" : "low:min-h-[4.5rem] low:pl-7 sm:min-h-30 sm:pl-12"} ${earlier ? "outline-4 outline-offset-2 outline-[#e6a93c] outline-dashed" : ""}`}
        data-testid="dialogue"
        data-cover
        key={text}
      >
        <span
          className={`absolute -top-5 left-6 z-10 flex items-center gap-2 ${face ? "low:left-[5.8rem] sm:left-34" : "sm:left-8"}`}
        >
          <span className={`name-tag ${speakerBadgeColor(line.who)}`}>
            <RubyText text={speakerName(line.who, nickname)} />
          </span>
          {earlier ? (
            <span className="tag tag-amber" data-testid="dialogue-back-badge">
              <RubyText text={t("hud.backBadge")} />
            </span>
          ) : null}
        </span>
        <span className="flex items-start gap-3">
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
              className={`${FACE} ${line.who === "nexmax" ? "bob object-contain" : "rounded-full border-4 border-white bg-[#cfe9e4] object-cover object-top shadow-md"}`}
            />
          ) : null}
          <span className="text-ink low:text-[1.25rem] low:leading-[1.95] block min-w-0 flex-1 text-[1.4rem] leading-[2.15] font-extrabold sm:text-[1.75rem]">
            <GlossText text={text} />
          </span>
        </span>
        {/* 下の まん中で はずむ 三角（ふきだしの どこを 押しても 進む 印） */}
        <svg
          viewBox="0 0 24 17"
          className="next-mark absolute bottom-2 left-1/2 -ml-3 max-sm:left-8"
          fill="currentColor"
          aria-hidden
        >
          <path d="M4.2 1.5h15.6c2 0 3 2 1.8 3.5l-7.7 9.6a2.5 2.5 0 0 1-3.8 0L2.4 5C1.2 3.5 2.2 1.5 4.2 1.5z" />
        </svg>
        <span className="phone:right-4 absolute right-6 -bottom-5 flex items-center gap-2 whitespace-nowrap sm:right-9 @max-[21.9rem]:right-3 @max-[21.9rem]:gap-1.5">
          {canBack(log, back) ? (
            <button
              type="button"
              className="btn btn-sub min-h-11 px-3.5 pt-2.5 pb-1.5 text-[15px] leading-snug @max-[21.9rem]:px-2.5"
              onClick={(e) => {
                e.stopPropagation();
                goBack();
              }}
              data-testid="dialogue-back"
            >
              <BtnIcon name="again" />
              <RubyText text={t("hud.back")} />
            </button>
          ) : null}
          <SpeakButton
            text={text}
            who={line.who}
            stopPropagation
            // せまい スマホ・大きい 文字（設定）で ボタンが 3つ ならぶ ときは、印だけに する（文字の 段に かからない）
            className="text-[15px] @max-[21.9rem]:px-3 @max-[21.9rem]:[&>span:last-child]:hidden"
            testid="dialogue-speak"
          />
          <button
            type="button"
            className="btn btn-primary min-h-11 px-5 pt-2.5 pb-1.5 text-base leading-snug @max-[21.9rem]:px-4"
            data-testid="dialogue-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        </span>
      </div>
    </div>
  );
}
