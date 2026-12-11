import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { startAnswers } from "@/lib/answers";
import { loadAppSettings, syncTeacherReading } from "@/lib/app-settings";
import { initAuth } from "@/lib/auth";
import { startProfileSync } from "@/lib/profile-sync";
import { startProgress } from "@/lib/progress";
import { startQualityAuto } from "@/lib/quality-start";
import "@/styles/app.css";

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
