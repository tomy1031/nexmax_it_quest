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
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { Avatar, ChatRow } from "@/ui/hud/chat-parts";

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
      className="phone-body pop text-ink flex h-[min(94vh,var(--panel-h),660px)] w-full max-w-lg flex-col overflow-hidden"
      data-testid="report"
    >
      <header className="work-head flex items-center gap-3 px-6 pt-4 pb-3 text-white">
        <Avatar who="hendy" />
        <span className="pt-1.5 text-xl font-black">
          <RubyText text={t("speaker.hendy")} />
        </span>
      </header>
      <div className="flex-1 overflow-y-auto bg-white px-4 py-3">
        <div className="sticky-note mb-4 px-5 pt-5 pb-3">
          <p className="text-xl leading-snug font-black">
            <RubyText text={t("report.title")} />
          </p>
          <p className="text-lg font-bold">
            <RubyText text={t(tx.help)} />
          </p>
          {!sent &&
            (!hint ? (
              <button
                type="button"
                className="btn btn-sub mt-2 min-h-11 text-base"
                onClick={() => setHint(true)}
                data-testid="report-hint"
              >
                <BtnIcon name="hint" />
                <RubyText text={t("report.delayHint")} />
              </button>
            ) : (
              <p className="text-lg font-extrabold text-[#8a3b22]" data-testid="report-example">
                <RubyText text={t(tx.example)} />
              </p>
            ))}
        </div>
        {sent && (
          <>
            <ChatRow who="me" name={nickname || t("ticket.you")}>
              <p className="text-lg leading-[2] font-bold break-words">{sent}</p>
            </ChatRow>
            <ChatRow who="hendy" name={t("speaker.hendy")} pop>
              <div className="text-lg leading-[2.1] font-bold">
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
            </ChatRow>
          </>
        )}
      </div>
      <footer className="flex flex-col gap-2 px-5 pt-2 pb-4">
        {error && (
          <p className="say-ng text-lg" role="alert" data-testid="report-error">
            <RubyText text={t(error)} />
          </p>
        )}
        {sent ? (
          <button
            type="button"
            className="btn btn-primary min-h-14 self-end px-8 text-xl"
            onClick={onDone}
            data-testid="report-close"
          >
            <BtnIcon name="close" />
            <RubyText text={t("hud.close")} />
          </button>
        ) : (
          <div className="flex gap-2">
            <input
              className="input min-h-14 min-w-0 flex-1 text-xl"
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
              className="btn btn-primary min-h-14 px-6 text-xl"
              onClick={send}
              data-testid="report-send"
            >
              <BtnIcon name="send" />
              <RubyText text={t("chat.send")} />
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
