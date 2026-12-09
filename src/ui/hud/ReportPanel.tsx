import { useState } from "react";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { delayReportCheck } from "@/lib/report-check";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";

/** 着いたことが書けているか（「着きました」「つきました」「着いた」など。学生に有利に見る）。 */
export function reportOk(text: string): boolean {
  const s = text.replace(/\s/g, "");
  return s.length >= 4 && /着|つき|つい|ツキ|arrive/i.test(s);
}

/**
 * 風邪で 休む 連絡が 書けているか（「すみません」・理由の「〜ので／から」・「休みます」の 3つ。
 * docs/design/08_ランチと飲み会.md §5-1。かなでも 漢字でも よい）。
 */
export function sickOk(text: string): boolean {
  const s = text.replace(/\s/g, "");
  return (
    /すみません|すいません|申し訳|もうしわけ/.test(s) &&
    /ので|から/.test(s) &&
    /休|やすみ|やすま/.test(s)
  );
}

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
    short: "report.sickShort",
    ok: sickOk,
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
    short?: UiKey;
    ok?: (text: string) => boolean;
  }
>;

/** 足りない ときの 文（どこが 足りないかを はっきり 書き、次に する ことを 1つ 添える）。 */
const DELAY_ERROR = {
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
    short?: UiKey;
    ok?: (s: string) => boolean;
  } = TEXTS[mode === "home" || mode === "sick" || mode === "delay" ? mode : "arrive"];
  const [hint, setHint] = useState(false);
  const [delayError, setDelayError] = useState<"late" | "minutes" | null>(null);
  const nickname = useGame((s) => s.profile.nickname);
  const setReport = useGame((s) => s.setReport);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const send = () => {
    if (delay) {
      const r = delayReportCheck(text);
      if (r !== "ok") {
        setDelayError(r);
        playSfx("ng");
        return;
      }
      setSent(text);
      playSfx("ok");
      return;
    }
    if (!(tx.ok ?? reportOk)(text)) {
      setError(true);
      playSfx("ng");
      return;
    }
    setSent(text);
    if (!home && !delay) setReport(text);
    playSfx("ok");
  };

  return (
    <div
      className="glass-light pop text-ink flex h-[min(78vh,580px)] w-full max-w-2xl flex-col overflow-hidden rounded-[28px]"
      data-testid="report"
    >
      <header className="bg-teal-btn border-teal-deep flex items-center gap-3 border-b-2 px-5 py-3 text-white">
        <Avatar who="hendy" />
        <span className="text-lg font-extrabold">
          <RubyText text={t("speaker.hendy")} />
        </span>
      </header>
      <div className="soft-scroll flex-1 overflow-y-auto px-5 py-4">
        <div className="cream-box mb-4 rounded-[20px] p-4">
          <p className="text-xl font-extrabold">
            <RubyText text={t("report.title")} />
          </p>
          <p className="mt-1 text-lg leading-[1.9] font-bold">
            <RubyText text={t(tx.help)} />
          </p>
          {delay && !hint ? (
            <button
              type="button"
              className="btn btn-amber mt-2 min-h-11 text-base"
              onClick={() => setHint(true)}
              data-testid="report-hint"
            >
              <RubyText text={t("report.delayHint")} />
            </button>
          ) : (
            <p
              className="bg-amber-soft text-amber-deep mt-2 rounded-2xl px-3 py-1.5 text-base leading-[1.9] font-extrabold"
              data-testid="report-example"
            >
              <RubyText text={t(tx.example)} />
            </p>
          )}
        </div>
        {sent && (
          <>
            <div className="mb-1 flex justify-end">
              <span className="pill pill-leaf stamp text-sm">
                <span aria-hidden>✓</span>
                <RubyText text={t("mail.sent")} />
              </span>
            </div>
            <div className="mb-3 flex justify-end">
              <p className="bg-leaf-soft text-ink border-leaf-btn/30 max-w-[80%] rounded-2xl rounded-br-sm border-2 px-4 py-2 text-lg font-bold">
                {sent}
              </p>
            </div>
            <div className="pop mb-3 flex gap-2">
              <Avatar who="hendy" />
              <div className="cream-box rounded-2xl rounded-bl-sm px-4 py-2 text-lg leading-[2.2] font-bold">
                <RubyText text={t(delay ? "report.delayHendy1" : "report.hendy1", { nickname })} />
                <br />
                <RubyText text={t(tx.reply)} />
              </div>
            </div>
          </>
        )}
      </div>
      <footer className="bg-paper-2 border-line flex flex-col gap-1.5 border-t-2 px-5 py-3">
        {sent ? (
          <button
            type="button"
            className="btn btn-primary min-h-[52px] self-end px-7 text-lg"
            onClick={onDone}
            data-testid="report-close"
          >
            <RubyText text={t("hud.close")} />
          </button>
        ) : (
          <div className="flex gap-2">
            <input
              className={`input min-h-[52px] flex-1 text-lg ${error || delayError ? "!border-coral-btn" : ""}`}
              value={text}
              placeholder={t("chat.inputPlaceholder")}
              onChange={(e) => {
                setText(e.target.value);
                setError(false);
                setDelayError(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && send()}
              data-testid="report-input"
            />
            <button
              type="button"
              className="btn btn-primary min-h-[52px] px-6 text-lg"
              onClick={send}
              data-testid="report-send"
            >
              <RubyText text={t("chat.send")} />
            </button>
          </div>
        )}
        {error && (
          <p
            className="fade-in text-coral-deep text-base leading-[1.9] font-extrabold"
            data-testid="report-error"
          >
            <RubyText text={t(tx.short ?? "report.short")} />
          </p>
        )}
        {delayError && (
          <p
            className="fade-in text-coral-deep text-base leading-[1.9] font-extrabold"
            data-testid="report-error"
          >
            <RubyText text={t(DELAY_ERROR[delayError])} />
          </p>
        )}
      </footer>
    </div>
  );
}
