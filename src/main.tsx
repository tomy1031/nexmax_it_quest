import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { startAnswers } from "@/lib/answers";
import { loadAppSettings, syncTeacherReading } from "@/lib/app-settings";
import { initAuth } from "@/lib/auth";
import { startProfileSync } from "@/lib/profile-sync";
import { startProgress } from "@/lib/progress";
import { startQualityAuto } from "@/lib/quality-start";
import { startViewport } from "@/lib/viewport";
import { installGlossEvents } from "@/ui/gloss-events";
import "@/styles/app.css";

startViewport();
// 画面の 部品が キーを 聞きはじめる 前に 入れる（ことばの カードが 開いて いる 間、下の 画面へ 流さない）
installGlossEvents();
void initAuth();
startProfileSync();
startProgress();
startAnswers();
startQualityAuto();
syncTeacherReading();
void loadAppSettings();

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
