import { useEffect, useState } from "react";
import { Sheet } from "@/app/test-memo/Sheet";
import { useAiLog, type AiLogEntry } from "@/lib/test-mode";
import { findInside, modelsOf, rulesOf, type Found } from "@/lib/test-memo/inside";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

const KIND: Record<AiLogEntry["kind"], UiKey> = {
  judge: "tmemo.aiJudge",
  reply: "tmemo.aiReply",
  voice: "tmemo.aiVoice",
  edit: "tmemo.aiEdit",
};

/** AIの 中身を 見る（管理者だけ）。この 画面の 決まりと 見本・AIに 送った 文・もとの データ。 */
export function AiInside({ onClose }: { onClose: () => void }) {
  const panel = usePlay((s) => s.panel);
  const model = usePlay((s) => s.hanasu?.model);
  const log = useAiLog((s) => s.list);
  const [found, setFound] = useState<Found[] | null>(null);
  useEffect(() => {
    let gone = false;
    void findInside(panel).then((f) => {
      if (!gone) setFound(f);
    });
    return () => {
      gone = true;
    };
  }, [panel]);
  const rules = found ? rulesOf(found) : [];
  const models = [...(model ? [model] : []), ...(found ? modelsOf(found) : [])];
  return (
    <Sheet title="tmemo.aiTitle" onClose={onClose} wide testid="tmemo-inside">
      <p className="text-cocoa text-sm font-bold">
        {panel ? [panel.id, panel.mode].filter(Boolean).join(" : ") : t("tmemo.aiNoPanel")}
      </p>
      <Block title="tmemo.aiRules" items={rules} testid="tmemo-rules" />
      <Block title="tmemo.aiModels" items={models} testid="tmemo-models" />
      <section className="flex flex-col gap-2" data-testid="tmemo-log">
        <h3 className="font-extrabold">
          <RubyText text={t("tmemo.aiLog")} />
        </h3>
        {log.length === 0 && (
          <p className="text-cocoa text-sm font-bold">
            <RubyText text={t("tmemo.aiNone")} />
          </p>
        )}
        {log.map((e, i) => (
          <details
            key={`${e.at}-${i}`}
            className="rounded-xl border-2 border-[#d5deec] p-2"
            open={i === 0}
          >
            <summary className="cursor-pointer text-sm font-extrabold">
              <RubyText text={t(KIND[e.kind])} /> {new Date(e.at).toLocaleTimeString("ja-JP")}
            </summary>
            {[
              ["tmemo.aiSystem", e.system],
              ["tmemo.aiInput", e.input],
              ["tmemo.aiAsk", e.ask ? JSON.stringify(e.ask, null, 2) : ""],
              ["tmemo.aiResult", e.result ?? ""],
            ].map(([k, v]) =>
              v ? (
                <div key={k}>
                  <p className="text-cocoa mt-1 text-xs font-extrabold">
                    <RubyText text={t(k as UiKey)} />
                  </p>
                  <Raw text={v} />
                </div>
              ) : null,
            )}
          </details>
        ))}
      </section>
      {(found ?? []).slice(0, 8).map((f, i) => (
        <details key={`${f.file}-${i}`} className="rounded-xl border-2 border-[#d5deec] p-2">
          <summary className="cursor-pointer text-sm font-extrabold">{f.file}</summary>
          <Raw text={JSON.stringify(f.value, null, 2)} />
        </details>
      ))}
    </Sheet>
  );
}

function Block({ title, items, testid }: { title: UiKey; items: string[]; testid: string }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-1" data-testid={testid}>
      <h3 className="font-extrabold">
        <RubyText text={t(title)} />
      </h3>
      {items.slice(0, 40).map((x) => (
        <Raw key={x} text={x} />
      ))}
    </section>
  );
}

const Raw = ({ text }: { text: string }) => (
  <pre className="max-h-72 overflow-auto rounded-lg bg-[#14284b] p-2 font-mono text-xs whitespace-pre-wrap text-white select-text">
    {text}
  </pre>
);
