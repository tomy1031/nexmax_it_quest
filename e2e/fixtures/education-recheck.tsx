import { createRoot } from "react-dom/client";
import { flushAnswers } from "@/lib/answers";
import { useSettings } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { IraiPanel } from "@/ui/hud/IraiPanel";
import { SecurityPanel } from "@/ui/hud/SecurityPanel";
import { WordCheck } from "@/ui/hud/WordCheck";
import "@/styles/app.css";

const args = new URLSearchParams(location.search);
const mode = args.get("mode") ?? "memo";
const root = createRoot(document.querySelector("#root")!);
const done = () => root.render(<div data-testid="fixture-done">次の画面</div>);
const textScale = args.get("large") === "1" ? 1.3 : 1;
document.documentElement.style.fontSize = 16 * textScale + "px";
useSettings.setState({ sound: false, furigana: true, geminiKey: "", textScale });
usePlay.setState({
  stageId: mode === "security" ? "security" : "irai",
  sectionId: mode === "security" ? "s02-mail" : "s04-memo",
  wordCheck: mode === "words" ? ["irai", "shimekiri"] : null,
});
Object.assign(window, { flushFixtureAnswers: flushAnswers });
root.render(
  <main className="relative grid h-dvh place-items-center overflow-hidden bg-[#eedfc9] p-2">
    {mode === "words" ? (
      <WordCheck />
    ) : mode === "security" ? (
      <SecurityPanel mode="report" onDone={done} />
    ) : (
      <IraiPanel mode={mode} onDone={done} />
    )}
  </main>,
);
