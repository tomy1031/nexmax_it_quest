import "@/ui/junbi/junbi.css";
import { usePlay } from "@/stages/play-store";
import { ChatStep } from "@/ui/junbi/ChatStep";
import { GamePanel } from "@/ui/junbi/GamePanel";
import { HenkanStep } from "@/ui/junbi/HenkanStep";
import { KanaStep, ReigaiStep } from "@/ui/junbi/KanaStep";
import { CheckStep } from "@/ui/junbi/CheckStep";
import { KibodoStep } from "@/ui/junbi/KibodoStep";
import { NameStep } from "@/ui/junbi/NameStep";

/** 台本の 変数: 腕だめしで 打てた 人（あかさたなと 例外の 練習を 飛ばす）。 */
const FAST_VAR = "junbi-hayai";

/** パソコンの 準備（docs/design/36_パソコンの準備.md）。mode ごとの 作業。 */
export default function JunbiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "game") return <GamePanel onDone={onDone} />;
  return (
    <div className="veil pointer-events-auto absolute inset-0 z-20 grid place-items-center overflow-y-auto px-3 pt-[var(--hud-bar)] pb-3">
      {mode === "kibodo" && <KibodoStep onDone={onDone} />}
      {mode === "check" && (
        <CheckStep
          onDone={(fast) => {
            usePlay.setState((s) => ({ vars: { ...s.vars, [FAST_VAR]: fast ? "1" : "" } }));
            onDone();
          }}
        />
      )}
      {mode === "kana" && <KanaStep onDone={onDone} />}
      {mode === "reigai" && <ReigaiStep onDone={onDone} />}
      {mode === "henkan" && <HenkanStep onDone={onDone} />}
      {mode === "namae" && <NameStep onDone={onDone} />}
      {mode === "chat" && <ChatStep onDone={onDone} />}
    </div>
  );
}
