import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { useAppSettings } from "@/lib/app-settings";
import { playActions, usePlay } from "@/stages/play-store";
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
  return "bg-[#6e5648]";
}

/**
 * セリフの 枠（1画面 1文）。枠の どこを 押しても 次へ 進む。
 * 文の 中の 点線の ことばは 押すと 助けが 出る（GlossText。進まない）。
 * 枠は button に しない（中に 押せる ことばを 入れるため）。
 */
export function Dialogue() {
  const line = usePlay((s) => s.line);
  const nickname = useGame((s) => s.profile.nickname);
  const name = useGame((s) => s.profile.name);
  const teacher = useAppSettings((s) => s.teacherName);
  if (!line) return null;
  const text = fill(line.text, { nickname, name, teacher });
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
        onClick={() => playActions.advance()}
        className={`pop glass text-ink flex w-full max-w-4xl cursor-pointer items-end gap-4 rounded-[28px] p-4 text-left sm:p-5 ${announce ? "border-[#e0b248]" : ""}`}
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
          <span
            className={`inline-flex items-center rounded-full px-3 py-0.5 text-sm font-extrabold text-white shadow-xs ${speakerBadgeColor(line.who)}`}
          >
            <RubyText text={speakerName(line.who, nickname)} />
          </span>
          <span className="text-ink text-2xl leading-[2.4] font-extrabold sm:text-[1.7rem]">
            <GlossText text={text} />
          </span>
        </span>
        {/* つぎへ（大きめ。枠の どこを押しても 進む） */}
        <button
          type="button"
          className="flex min-h-11 min-w-28 shrink-0 items-center justify-center gap-1 self-end rounded-2xl border-2 border-[#18825a] bg-[linear-gradient(180deg,#32bd86,#1f9b6c)] px-4 py-2 text-base font-extrabold text-white shadow-[0_3px_0_#136848]"
          data-testid="dialogue-next"
        >
          <RubyText text={t("hud.next")} /> ▶
        </button>
      </div>
    </div>
  );
}
