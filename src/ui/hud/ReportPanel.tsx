import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import {
  arrivalReportCheck,
  delayReportCheck,
  sickReportCheck,
  usedOsoi,
} from "@/lib/report-check";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";

export { reportOk, sickOk } from "@/lib/report-check";

/** 連絡の 中身（朝の「阿波座駅に 着きました」と、帰りの 電車の「家の 駅に 着きました」）。 */
const TEXTS = {
  arrive: {
    help: "report.help",
    example: "report.example",
    reply: "report.hendy2",
  },
  home: {
    help: "report.homeHelp",
    example: "report.homeExample",
    reply: "report.homeHendy2",
  },
  sick: {
    help: "report.sickHelp",
    example: "report.sickExample",
    reply: "report.sickHendy2",
  },
  delay: {
    help: "report.delayHelp",
    example: "report.delayExample",
    reply: "report.delayHendy2",
  },
} as const satisfies Record<
  string,
  {
    help: UiKey;
    example: UiKey;
    reply: UiKey;
  }
>;

/** 足りない ときの 文（どこが 足りないかを はっきり 書き、次に する ことを 1つ 添える）。 */
const REPORT_ERROR = {
  apology: "report.sickApology",
  reason: "report.sickReason",
  fact: "report.sickFact",
  absence: "report.sickShort",
  arrival: "report.short",
  place: "report.place",
  late: "report.delayNoLate",
  minutes: "report.delayNoMin",
} as const satisfies Record<string, UiKey>;

/**
 * ヘンディさんへの連絡（NMChat の DM）。自分で書く（選択式にしない。必ず守るルール3）。
 * 書けたら、ヘンディさんが返事をくれる。mode が home の ときは、帰りの 電車で 家の 駅に 着いた 連絡
 * （ステージ1の 連絡の 文は 上書き しない）。mode が sick の ときは、風邪で 会社を 休む 連絡（薬局の ステージ）。
 * mode が delay の ときは、雨の 朝の「電車が おくれて います。〜分 ほど おくれます。」の 連絡。
 * 形（れい）は、ヒントを 押した ときだけ 出す（自分で 書く 練習。docs/design/01_ステージ1.md の「雨の 朝」）。
 */
export function ReportPanel({ onDone, mode }: { onDone: () => void; mode?: string }) {
  const delay = mode === "delay";
  // 朝の「着きました」の 文だけ 保存する（帰りの 連絡・休む 連絡・おくれる 連絡は 上書き しない）
  const home = mode === "home" || mode === "sick";
  const tx: {
    help: UiKey;
    example: UiKey;
    reply: UiKey;
  } = TEXTS[mode === "home" || mode === "sick" || mode === "delay" ? mode : "arrive"];
  const [hint, setHint] = useState(false);
  const nickname = useGame((s) => s.profile.nickname);
  const setReport = useGame((s) => s.setReport);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<UiKey | null>(null);

  const send = () => {
    const log = (ok: boolean) =>
      logAnswer({
        kind: "write",
        itemId: `report:${mode ?? "arrive"}:text`,
        label: t(tx.help),
        answer: text,
        result: ok ? "ok" : "ng",
      });
    const result = delay
      ? delayReportCheck(text)
      : mode === "sick"
        ? sickReportCheck(text)
        : arrivalReportCheck(text, home);
    log(result === "ok");
    if (result !== "ok") {
      // 帰りの 連絡で「家に 着きました」と 書いた とき: 今は 駅（家では ない）
      setError(result === "place" && mode === "home" ? "report.placeHome" : REPORT_ERROR[result]);
      playSfx("ng");
      return;
    }
    setSent(text);
    if (!home && !delay) setReport(text);
    playSfx("ok");
  };

  return (
    <div
      className="glass-rainbow pop text-ink flex h-[min(72vh,var(--panel-h),560px)] w-full max-w-2xl flex-col overflow-hidden rounded-[30px]"
      data-testid="report"
    >
      <header className="flex items-center gap-3 bg-gradient-to-r from-[#22859c] via-[#1f758e] to-[#235d6e] px-4 py-3 text-white shadow-sm">
        <Avatar who="hendy" />
        <span className="text-lg font-extrabold">
          <RubyText text={t("speaker.hendy")} />
        </span>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="cream-box mb-3 rounded-2xl p-3.5">
          <p className="text-lg font-extrabold">
            <RubyText text={t("report.title")} />
          </p>
          <p className="font-bold">
            <RubyText text={t(tx.help)} />
          </p>
          {!sent &&
            (!hint ? (
              <button
                type="button"
                className="btn btn-sub mt-1 text-sm"
                onClick={() => setHint(true)}
                data-testid="report-hint"
              >
                <RubyText text={t("report.delayHint")} />
              </button>
            ) : (
              <p className="text-cocoa font-bold" data-testid="report-example">
                <RubyText text={t(tx.example)} />
              </p>
            ))}
        </div>
        {sent && (
          <>
            <div className="mb-3 flex justify-end">
              <p className="text-ink max-w-[80%] rounded-2xl rounded-br-sm border border-[#a8e2c4] bg-[#dff7ea] px-4 py-2 text-lg font-bold">
                {sent}
              </p>
            </div>
            <div className="pop mb-3 flex gap-2">
              <Avatar who="hendy" />
              <div className="cream-box rounded-2xl rounded-bl-sm px-4 py-2 text-lg leading-[2.2] font-bold">
                <RubyText text={t(delay ? "report.delayHendy1" : "report.hendy1", { nickname })} />
                <br />
                <RubyText text={t(tx.reply)} />
                {delay && usedOsoi(sent) && (
                  <>
                    <br />
                    <span data-testid="report-osoi-note">
                      <RubyText text={t("report.delayOkure")} />
                    </span>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
      <footer className="flex flex-col gap-2 border-t-2 border-[#efe2c6] bg-[#fff9ec] p-3">
        {error && (
          <p className="font-extrabold text-[#c43a4b]" role="alert" data-testid="report-error">
            <RubyText text={t(error)} />
          </p>
        )}
        {sent ? (
          <button
            type="button"
            className="btn btn-primary self-end"
            onClick={onDone}
            data-testid="report-close"
          >
            <RubyText text={t("hud.close")} />
          </button>
        ) : (
          <div className="flex gap-2">
            <input
              className="input flex-1"
              value={text}
              placeholder={t("chat.inputPlaceholder")}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && send()}
              data-testid="report-input"
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={send}
              data-testid="report-send"
            >
              <RubyText text={t("chat.send")} />
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
