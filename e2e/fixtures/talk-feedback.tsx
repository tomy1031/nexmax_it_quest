import { createRoot } from "react-dom/client";
import { TalkPanel } from "../../src/ui/hud/TalkPanel";
import "../../src/styles/app.css";

const talkId = new URLSearchParams(location.search).get("talk") ?? "konbini-register";
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <TalkPanel talkId={talkId} onDone={() => root.setAttribute("data-done", "1")} />,
  );
}
