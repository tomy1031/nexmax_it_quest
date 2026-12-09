import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { loadAppSettings, syncTeacherReading } from "@/lib/app-settings";
import { initAuth } from "@/lib/auth";
import { startProfileSync } from "@/lib/profile-sync";
import { startProgress } from "@/lib/progress";
import "@/styles/app.css";

void initAuth();
startProfileSync();
startProgress();
syncTeacherReading();
void loadAppSettings();

// 自動の テスト（ブラウザを プログラムが 動かして いる とき）は、カードが 出る ときの 短い 動きを 止める。
// 動きの とちゅうで 画面の 写真が 撮れて、カードが うすく 写る・写らない ことが あった（2026-12-09）。
if (navigator.webdriver) document.documentElement.classList.add("no-enter-motion");

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
