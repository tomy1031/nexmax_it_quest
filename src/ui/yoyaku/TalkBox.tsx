import type { SceneLine } from "@/ui/yoyaku/scene";
import { t, type UiKey } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const COLOR: Record<string, string> = {
  yamamoto: "bg-[#2f6b4f]",
  ogawa: "bg-[#7a4a8a]",
  hendy: "bg-[#b5482a]",
};

/** いまの 話（自分の 言葉と、相手の 言葉）。続けて 同じ 人が 話す ときは、名前を 1回だけ 出す。 */
export function TalkBox({
  you,
  lines,
  playing,
}: {
  you: string | null;
  lines: readonly SceneLine[];
  playing: boolean;
}) {
  const groups: { who: SceneLine["who"]; lines: string[] }[] = [];
  for (const l of lines) {
    const last = groups[groups.length - 1];
    if (last?.who === l.who) last.lines.push(l.text);
    else groups.push({ who: l.who, lines: [l.text] });
  }
  return (
    <div
      className="cream-box flex min-h-24 flex-col gap-1.5 rounded-2xl px-3 py-2"
      data-testid="yoyaku-talk"
      data-playing={playing}
      role="status"
    >
      {you && (
        <p className="text-base leading-[1.9] font-bold" data-testid="yoyaku-you">
          <span className="mr-1.5 rounded-full bg-[#6e5648] px-2 pt-1 pb-0.5 text-xs font-extrabold text-white [&_rt]:text-white">
            <RubyText text={t("yoyaku.you")} />
          </span>
          <RubyText text={you} />
        </p>
      )}
      {groups.map((g, i) => (
        <div key={i} className="flex flex-col gap-0.5" data-testid="yoyaku-say" data-who={g.who}>
          <div className="flex min-h-8 items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 pt-3 pb-1.5 text-sm leading-none font-extrabold text-white [&_rt]:text-white ${COLOR[g.who] ?? "bg-[#6e5648]"}`}
            >
              <RubyText text={t(`speaker.${g.who}` as UiKey)} />
            </span>
            {!playing && <SpeakButton text={g.lines.join(" ")} who={g.who} variant="icon" />}
          </div>
          <p className="text-xl leading-[1.95] font-extrabold">
            {g.lines.map((l, k) => (
              <span key={k} className="block">
                <GlossText text={l} />
              </span>
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}
