import { useEffect, useRef, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { judgeRenraku, postLines, renrakuItem } from "@/lib/renraku";
import type { ShitsumonJudgeResult } from "@/lib/shitsumon";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RenrakuRow, RenrakuVerdict } from "@/ui/hud/TsutaeruPanel";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

/**
 * NMChat の 下に 出る、みんなに 知らせる 文を 書く 欄（台本の panel "nmchat" の mode「post:<id>」。
 * docs/design/19_案件の構成.md §3）。だれに・何が あったか・何を して ほしいか の 3つの 部分を 型を 見て 書く。
 * 判定は 先輩に 伝える 画面と 同じ（src/lib/renraku.ts）。合格すると onSent で チャットに 出す 行を 返す。
 */
export function RenrakuPostBox({
  id,
  channelName,
  onSent,
}: {
  id: string;
  channelName: string;
  onSent: (lines: string[]) => void;
}) {
  const post = renrakuItem(id).post;
  const { fields, given = [] } = post;
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [fails, setFails] = useState(0);
  const filled = Object.values(texts).some((v) => v.trim());
  const title = post.title ?? t("renraku.post.title");
  const stuck = Boolean(post.model) && fails >= TALK_STUCK_AFTER;
  // まだ 送れない ときは、直す 欄（3回 目からは 見本）が 見える 所まで 動かす
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!result || result.passed) return;
    if (stuck) {
      list.current?.scrollTo?.({ top: list.current.scrollHeight });
      // スマホでは この 箱では なく 外が 動く
      list.current
        ?.querySelector('[data-testid="renraku-post-stuck"]')
        ?.scrollIntoView?.({ block: "nearest" });
    } else
      list.current
        ?.querySelector('[data-status="missing"], [data-status="partial"]')
        ?.scrollIntoView?.({ block: "nearest" });
  }, [result, stuck]);

  const send = async () => {
    if (checking || !filled) return;
    setChecking(true);
    const res = await judgeRenraku(useSettings.getState().geminiKey, post.context, fields, texts);
    setChecking(false);
    setResult(res);
    const lines = postLines(texts, fields);
    logAnswer({
      kind: "write",
      itemId: `nmchat-post:${id}`,
      label: title,
      answer: lines.join(" "),
      result: res.passed ? "ok" : "ng",
      judge: res.source,
    });
    if (res.passed) {
      playSfx("ok");
      onSent([...given, ...lines]);
    } else {
      setFails((n) => n + 1);
      playSfx("ng");
    }
  };

  return (
    <div
      className="phone:flex-none mx-3 mb-3 flex min-h-0 flex-col gap-1 rounded-2xl border-2 border-[#cfc6b4] bg-white px-3.5 pt-2.5 pb-2 sm:mx-5"
      data-testid="renraku-post"
      data-hint-target="renraku-post-fields"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <p className="inline-flex items-center gap-2 rounded-full bg-[#1d7a86] px-4 pt-2 pb-0.5 text-base leading-snug font-extrabold text-white [&_rt]:text-white">
          <span aria-hidden>
            <EmojiPic ch="📣" />
          </span>
          <RubyText text={title} />
        </p>
        <span className="text-cocoa text-base font-bold">
          <RubyText text={t("renraku.post.compose", { channel: channelName })} />
        </span>
        {post.ladder && <HintLadder ladder={post.ladder} className="ml-auto" />}
      </div>
      {/* 欄が 多い ときは ここだけ 動く。下の「次は」の 文と「送る」は いつも 見える */}
      <div
        ref={list}
        className="pretty-scroll phone:overflow-visible flex min-h-0 flex-col gap-1 overflow-y-auto"
        data-testid="renraku-post-list"
      >
        {given.map((line) => (
          <p
            key={line}
            className="rounded-xl bg-[#fbf3e0] px-3 pt-2.5 pb-1 text-lg leading-snug font-bold"
            data-testid="renraku-post-given"
          >
            <RubyText text={line} />
          </p>
        ))}
        {fields.map((f) => (
          <RenrakuRow
            key={f.id}
            field={f}
            value={texts[f.id] ?? ""}
            onChange={(v) => {
              setTexts((p) => ({ ...p, [f.id]: v }));
              if (result && !result.passed) setResult(null);
            }}
            onEnter={() => void send()}
            status={result?.items[f.id]?.status}
            testId="renraku-post"
          />
        ))}
        {post.model && stuck && (
          <StuckModel
            lines={post.model}
            onSkip={() => onSent([...post.model!])}
            testid="renraku-post"
          />
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        {checking && (
          <p className="flex-1 font-extrabold">
            <RubyText text={t("renraku.checking")} />
          </p>
        )}
        {!checking && result && (
          <RenrakuVerdict
            result={result}
            fields={fields}
            testId="renraku-post"
            failKey="renraku.post.fail"
          />
        )}
        <button
          type="button"
          className="btn btn-primary ml-auto text-xl"
          disabled={checking || !filled}
          onClick={() => void send()}
          data-testid="renraku-post-send"
        >
          <span aria-hidden>
            <EmojiPic ch="📨" />
          </span>{" "}
          <RubyText text={t("renraku.post.send")} />
        </button>
      </div>
    </div>
  );
}
