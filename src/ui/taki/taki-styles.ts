/**
 * ウォーターフォールの 時間だけで 足す 見た目（quest-styles.ts の わく・字・色の 上に 足す）。
 * 授業で 4人で 1台を 囲む ので、字は 30の 場面の ゲームより 少し 大きい。
 */
export const TAKI_STYLES = `
.quest-shell.tk-shell { background-position: center; background-size: cover; image-rendering: pixelated; }
.quest-shell .tk-paper { image-rendering: auto; }
.quest-shell .tk-title { min-height: 0; max-width: 1200px; border-radius: 10px; }
.quest-shell .tk-title picture img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.quest-shell .tk-title .qx-over { min-height: min(760px, calc(100dvh - var(--hud-bar, 0px) - 28px)); justify-items: center; }
.quest-shell .tk-title .qx-win { width: 100%; max-width: 460px; }
.quest-shell .tk-title .qx-logo-sub { font-size: 15px; line-height: 1.8; padding: 4px 14px 0; }
.quest-shell .tk-title .qx-btn { font-size: 17px; }
.quest-shell .tk-menu { padding: 10px 12px; }
.quest-shell .tk-menu { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.quest-shell .tk-menu p { margin: 0; }
.quest-shell .tk-small { font-size: 14px; line-height: 1.9; color: #fff; }
.quest-shell .tk-menu .tk-small { margin-bottom: 4px; }
.quest-shell .tk-input { flex: 1; min-width: 0; height: 48px; background: #fff; color: #10142b; border: 3px solid #8ccdff; font: 700 24px var(--font-rounded), sans-serif; letter-spacing: .3em; text-align: center; }
.quest-shell .tk-input:focus { outline: 3px solid var(--qx-yellow); }
.quest-shell .tk-bad { border: 2px solid var(--qx-red); background: #3a1414; padding: 6px 10px; font-size: 16px; line-height: 2; }

.quest-shell .tk-play .qx-say { font-size: 17px; }
.quest-shell .tk-play .qx-who { font-size: 15px; line-height: 1.9; }
.quest-shell .tk-play .qx-q { font-size: 17px; }
.quest-shell .tk-play .qx-rt { font-size: 16px; margin: 0; }
.quest-shell .tk-play .qx-hud .qx-ch, .quest-shell .tk-play .qx-plate { font-size: 14px; line-height: 1.9; }
.quest-shell .tk-play .qx-opts { grid-template-columns: minmax(0, 1fr); }
.quest-shell .tk-play .qx-opts li { border: 0; }
.quest-shell .tk-play .qx-opt { grid-template-columns: 30px minmax(0, 1fr); gap: 10px; align-items: center; font-size: 17px; min-height: 48px; padding: 4px 8px; border: 2px solid #4a5478; background: #101736; color: #fff; }
.quest-shell .tk-play .qx-opts { gap: 6px; }
.quest-shell .tk-play .qx-opt:not(:disabled):hover, .quest-shell .tk-play .qx-opt:focus-visible { background: #1d3f9a; border-color: #fff; }
.quest-shell .tk-play .qx-opt:disabled { cursor: default; border-style: dashed; }
.quest-shell .tk-no { display: grid; place-items: center; width: 28px; height: 28px; background: #1d3f9a; color: #fff; font-size: 16px; }
.quest-shell .tk-wait .tk-no { background: #39436a; }

.quest-shell .tk-say { border: 2px solid #39436a; background: #070a18; padding: 6px 10px; display: grid; gap: 6px; font-size: 15px; line-height: 2; }
.quest-shell .tk-say p { margin: 0; }
.quest-shell .tk-form { margin: 0; border-left: 5px solid var(--qx-yellow); padding: 2px 10px; background: #1a2145; font-size: 17px; line-height: 2.1; }
.quest-shell .tk-first { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.quest-shell .tk-play .qx-cmd > * { min-width: 0; max-width: 100%; }
.quest-shell .tk-saids { display: flex; gap: 8px; }
.quest-shell .tk-said { font-size: 15px; min-height: 44px; padding: 4px 12px; }
.quest-shell .tk-said.tk-done { background: #134a46; --c: var(--qx-teal); }
.quest-shell .gloss-chip { background: #1a2145; border-color: #8ccdff; color: #fff; }
.quest-shell .tk-paper { background: #fffaf0; border: 3px solid #8ccdff; padding: 10px; color: #3b2c23; font-family: var(--font-rounded), sans-serif; }

.quest-shell .tk-paper .btn { border-radius: 4px; }
.quest-shell .tk-paper .btn:not(:disabled) { color: #fff; }
.quest-shell .tk-paper .input { border-radius: 0; border-color: #1d3f9a; background: #fff; }

.quest-shell .tk-chapter { position: absolute; inset: 0; z-index: 7; display: grid; place-content: center; gap: 6px; text-align: center; background: rgba(2, 3, 8, .82); pointer-events: none; animation: tk-out .5s steps(5) 1.5s forwards; }
.quest-shell .tk-chapter b { font-weight: 400; font-size: 24px; line-height: 1.9; color: var(--qx-yellow); }
.quest-shell .tk-chapter span { font-size: 15px; }
@keyframes tk-out { to { opacity: 0; visibility: hidden; } }
@media (prefers-reduced-motion: reduce) { .quest-shell .tk-chapter { display: none; } }

.quest-shell img.tk-bug { display: inline-block; width: 22px; height: 22px; object-fit: contain; vertical-align: middle; }
.quest-shell .tk-play .qx-falls .qx-l { font-size: 15px; color: #fff; }

.quest-shell .tk-number { text-align: center; padding: 12px; }
.quest-shell .tk-number p { margin: 0; line-height: 2; }
.quest-shell .tk-number b { display: block; font-weight: 400; font-size: 52px; line-height: 1.3; letter-spacing: .2em; padding-left: .2em; color: var(--qx-yellow); }
.quest-shell .tk-recap { list-style: none; margin: 0; padding: 8px 4px; display: grid; gap: 6px; }
.quest-shell .tk-recap li { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 8px; align-items: start; font-size: 16px; line-height: 1.9; }
.quest-shell .tk-recap li + li { border-top: 1px dotted #2c3558; padding-top: 4px; }
.quest-shell .tk-recap .qx-k { margin-top: 6px; }
.quest-shell .tk-recap small { display: block; font-size: 14px; color: var(--qx-blue); }
.quest-shell .tk-recap em { display: flex; gap: 6px; align-items: center; font-style: normal; font-size: 15px; color: #ffb3b3; }
.quest-shell .tk-cheer { position: relative; display: flex; justify-content: center; gap: 10px; }
.quest-shell .tk-cheer::before { content: ""; position: absolute; left: 50%; top: 6px; width: 11px; height: 11px; box-shadow: -290px 20px #ffd84a, -250px 84px #ff8fb0, -226px 6px #7fe3c4, -268px 128px #8ccdff, -300px 160px #7fe3c4, 236px 14px #8ccdff, 268px 70px #ffd84a, 292px 26px #ff8fb0, 246px 122px #7fe3c4, 284px 158px #ffd84a; animation: tk-fall .6s steps(5) both; }
@keyframes tk-fall { from { transform: translateY(-60px); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .quest-shell .tk-cheer::before { animation: none; } }
.quest-shell .qx-end-title { text-shadow: 3px 3px 0 #05091e, -2px 0 0 #05091e, 2px 0 0 #05091e, 0 -2px 0 #05091e, 0 2px 0 #05091e; }
.quest-shell .tk-band { justify-self: center; margin: 0; padding: 2px 18px; background: rgba(5, 9, 30, .82); text-align: center; }
.quest-shell .tk-cheer img { width: 76px; height: 76px; object-fit: contain; animation: tk-jump .5s steps(3) 4 alternate; }
.quest-shell .tk-cheer img:nth-child(even) { animation-delay: .25s; }
@keyframes tk-jump { to { transform: translateY(-12px); } }
.quest-shell .tk-last { padding: 10px 12px; }
.quest-shell .tk-last p { margin: 0 0 4px; line-height: 2; }
@container qx-play (max-width: 639px) {
  .quest-shell .tk-saids { gap: 6px; }
  .quest-shell .tk-said { flex: 1 1 0; min-width: 0; padding: 4px; overflow-wrap: anywhere; }
  .quest-shell .tk-said .tk-small { display: block; }
}
@container qx-play (min-width: 640px) {
  .quest-shell .tk-play .qx-grid { grid-template-columns: 200px minmax(0, 1fr); grid-template-areas: "head head" "scene scene" "party cmd"; }
  .quest-shell .tk-play .qx-say { font-size: 20px; }
  .quest-shell .tk-play .qx-pcard .qx-face { width: 38px; height: 38px; }
  .quest-shell .tk-play .qx-pcard .qx-nm { font-size: 16px; line-height: 1.8; }
  .quest-shell .tk-play .qx-scene .qx-bg { object-position: 50% 40%; }
  .quest-shell .tk-play .qx-enemy { height: 94%; left: 18%; }
  .quest-shell .tk-play .qx-troop { top: auto; right: 4%; width: 46%; height: 66%; display: flex; justify-content: flex-end; }
  .quest-shell .tk-play .qx-mem { position: relative; left: auto !important; top: auto !important; width: auto; height: 100%; }
  .quest-shell .tk-play .qx-mem.qx-turn { transform: translateY(-14%); }
}
@media (min-width: 700px) {
  .quest-shell .tk-play .qx-scene { height: 250px; }
  .quest-shell .tk-play[data-step="choose"] .qx-scene, .quest-shell .tk-play[data-step="map"] .qx-scene, .quest-shell .tk-play[data-step="reason"] .qx-scene { height: 160px; }
  .quest-shell .tk-title .qx-logo { font-size: 68px; }
  .quest-shell .qx-end-title { font-size: 40px; }
  .quest-shell .tk-cheer img { width: 104px; height: 104px; }
}

@container qx-cab (max-height: 700px) {
  .quest-shell .tk-title .qx-over { min-height: 420px; }
}

/* TakiPanel */
.tk-mosaic { position: absolute; inset: 0; z-index: 60; background: #04050b; }
.tk-mosaic canvas { width: 100%; height: 100%; image-rendering: pixelated; }
`;
