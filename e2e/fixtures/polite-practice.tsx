import { createRoot } from "react-dom/client";
import tasks from "@content/bug-tasks.json";
import type { BugTask } from "@/content/schema";
import { flushAnswers } from "@/lib/answers";
import { useGame, useSettings } from "@/lib/store";
import { usePlay } from "@/stages/play-store";
import { TalkPanel } from "@/ui/hud/TalkPanel";
import { TesterReportPanel } from "@/ui/hud/TesterReportPanel";
import "@/styles/app.css";

const args = new URLSearchParams(location.search);
const mode = args.get("talk") ?? "morning";
const root = createRoot(document.querySelector("#root")!);
const name = "ソク ピセット";
const nickname = "ソク";
const done = () => root.render(<div data-testid="fixture-done" />);
const store = useGame.getState();
useGame.setState({ profile: { ...store.profile, name, nickname } });
usePlay.setState({ stageId: "stage2", sectionId: "fixture", vars: { name, nickname } });
useSettings.setState({ sound: args.get("sound") === "1", furigana: true, geminiKey: "" });
Object.assign(window, { flushFixtureAnswers: flushAnswers });
root.render(
  <main className="relative min-h-dvh bg-[#eedfc9]">
    {mode === "tester" ? (
      <TesterReportPanel
        task={tasks.tasks[0] as BugTask}
        draft={{
          where: "注文画面",
          action: "押しました",
          actual: "変わりません",
          expected: "合計が変わります",
        }}
        hendyState="free"
        hendyPersona="Reply with a short acknowledgement."
        hendyVoice="Puck"
        canFinishAfterPass
        onBusyWait={async () => undefined}
        onPassNext={done}
        onPassFinish={done}
        onBackToDesk={done}
      />
    ) : (
      <TalkPanel talkId={mode} onDone={done} />
    )}
  </main>,
);
