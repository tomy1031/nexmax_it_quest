import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { judgeRenraku, postLines, renrakuItem } from "@/lib/renraku";
import type { ShitsumonJudgeResult } from "@/lib/shitsumon";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RenrakuRow, RenrakuVerdict } from "@/ui/hud/TsutaeruPanel";
import { RubyText } from "@/ui/RubyText";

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
  const { fields } = post;
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [fails, setFails] = useState(0);
  const filled = Object.values(texts).some((v) => v.trim());
  const title = post.title ?? t("renraku.post.title");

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
      onSent(lines);
    } else {
      setFails((n) => n + 1);
      playSfx("ng");
    }
  };
  // 見本が ある ときだけ: 3回 うまく いかなかったら、見本を 見せて 先へ 進める
  const model = fails >= 3 && !checking ? post.model : undefined;

  return (
    <div
      className="flex shrink-0 flex-col gap-0.5 border-t-2 border-[#f0e3ca] bg-white px-4 pt-1.5 pb-1"
      data-testid="renraku-post"
      data-hint-target="renraku-post-fields"
    >
      <div className="flex items-center gap-2">
        <p className="inline-flex items-center gap-2 rounded-full bg-[#58acb6] px-3 py-0.5 text-sm font-extrabold text-white">
          <span aria-hidden>📣</span>
          <RubyText text={title} />
        </p>
        <span className="text-cocoa text-sm font-bold">
          <RubyText text={t("renraku.post.compose", { channel: channelName })} />
        </span>
        {post.ladder && <HintLadder ladder={post.ladder} className="ml-auto" />}
      </div>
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
      {model && (
        <p
          className="rounded-xl bg-[#fff3dc] px-3 text-base leading-[2] font-bold"
          data-testid="renraku-post-model"
        >
          <span className="font-extrabold text-[#8a540c]">
            <RubyText text={t("marine.model")} />：
          </span>
          <RubyText text={model.join(" ")} />
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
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
        {model && (
          <button
            type="button"
            className="btn btn-sub"
            onClick={() => onSent([...model])}
            data-testid="renraku-post-rescue"
          >
            <RubyText text={t("marine.sendModel")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary ml-auto"
          disabled={checking || !filled}
          onClick={() => void send()}
          data-testid="renraku-post-send"
        >
          <span aria-hidden>📨</span> <RubyText text={t("renraku.post.send")} />
        </button>
      </div>
    </div>
  );
}
