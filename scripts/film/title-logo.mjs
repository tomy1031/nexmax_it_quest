/**
 * 町の 名前「ネクストシティ大阪」の ロゴ（夜の 明かりの 色）を 描いて、うしろの 透けた 絵に する。
 *   node scripts/film/title-logo.mjs <KaiseiDecol-Bold.ttf> <出力.png>
 * 書体は Kaisei Decol（Google Fonts・SIL Open Font License）。画面の 読みこみを 重く しない ように、絵だけを 置く。
 */
/* global document */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("../..", import.meta.url));
const [ttf, out] = process.argv.slice(2);
const name = JSON.parse(readFileSync(`${root}content/ui.json`, "utf8")).text["story.world"];
const reading = JSON.parse(readFileSync(`${root}content/furigana.json`, "utf8")).entries;
const kana = reading.find(([surface]) => surface === "大阪");
const W = 2000;
const H = 640;
const CX = W / 2;
const R = 3600; // 地球儀の 丸みに そわせる 円
const CY = 430 + R;
const at = (x, r = R) => {
  const a = (x - CX) / R;
  return { x: CX + Math.sin(a) * r, y: CY - Math.cos(a) * r, deg: (a * 180) / Math.PI };
};
const chars = [...name];
const size = chars.map((c) => (/[大阪]/.test(c) ? 252 : c === "ィ" ? 214 : 222));
const adv = chars.map(
  (c, i) => size[i] * (/[大阪]/.test(c) ? 0.99 : c === "ト" ? 0.76 : c === "ィ" ? 0.8 : 0.88),
);
let x = CX - adv.reduce((a, b) => a + b, 0) / 2;
const centers = [];
const letters = chars
  .map((c, i) => {
    const p = at(x + adv[i] / 2);
    centers.push(x + adv[i] / 2);
    x += adv[i];
    return `<text x="0" y="0" font-size="${size[i]}" transform="translate(${p.x} ${p.y}) rotate(${p.deg})">${c}</text>`;
  })
  .join("");
const mid = (centers.at(-1) + centers.at(-2)) / 2;
const word = kana[1];
const ruby = [...word]
  .map((c, i) => {
    const p = at(mid + (i - (word.length - 1) / 2) * 72, R + 246);
    return `<text font-size="62" transform="translate(${p.x} ${p.y}) rotate(${p.deg})">${c}</text>`;
  })
  .join("");
const latin = [..."NEXT CITY OSAKA"]
  .map((c, i, all) => {
    const p = at(CX + (i - (all.length - 1) / 2) * 62, R - 118);
    return `<text font-size="54" transform="translate(${p.x} ${p.y}) rotate(${p.deg})">${c}</text>`;
  })
  .join("");
const arc = (from, to, r) => {
  const a = at(from, r);
  const b = at(to, r);
  return `M${a.x} ${a.y}A${r} ${r} 0 0 1 ${b.x} ${b.y}`;
};
const star = (sx, sy, s) =>
  `<path transform="translate(${sx} ${sy}) scale(${s})" d="M0-30C3-6 6-3 30 0C6 3 3 6 0 30C-3 6-6 3-30 0C-6-3-3-6 0-30Z" fill="#fffbe6"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" text-anchor="middle" font-family="logo">
<defs>
<linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="0" y1="-190" x2="0" y2="22">
<stop offset="0" stop-color="#ffffff"/><stop offset=".42" stop-color="#fff3c4"/><stop offset=".7" stop-color="#ffd56b"/><stop offset="1" stop-color="#ff9f45"/></linearGradient>
<linearGradient id="line" x1="0" x2="1"><stop offset="0" stop-color="#ffd98a" stop-opacity="0"/><stop offset=".5" stop-color="#ffe9b0"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></linearGradient>
<filter id="far" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="26"/></filter>
<filter id="near" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
</defs>
<g fill="#ff8a3c" stroke="#ff8a3c" stroke-width="16" opacity=".55" filter="url(#far)">${letters}</g>
<g fill="none" stroke="#141a4e" stroke-width="26" stroke-linejoin="round" opacity=".9">${letters}</g>
<g fill="#ffb347" stroke="#ffb347" stroke-width="8" opacity=".85" filter="url(#near)">${letters}</g>
<g fill="url(#gold)">${letters}</g>
<g fill="none" stroke="#141a4e" stroke-width="12" stroke-linejoin="round" opacity=".8">${ruby}${latin}</g>
<g fill="#ffffff">${ruby}</g>
<g fill="#ffe9b0">${latin}</g>
<path d="${arc(170, 500, R - 100)}" stroke="url(#line)" stroke-width="5" fill="none"/>
<path d="${arc(1500, 1830, R - 100)}" stroke="url(#line)" stroke-width="5" fill="none"/>
${star(150, 250, 1.15)}${star(212, 180, 0.55)}${star(1925, 300, 0.95)}${star(1100, 178, 0.6)}${star(845, 205, 0.4)}
</svg>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(
  `<style>@font-face{font-family:logo;src:url(data:font/ttf;base64,${readFileSync(ttf).toString("base64")})}body{margin:0}svg{display:block}</style>${svg}`,
);
await page.evaluate(() => document.fonts.load("100px logo", "ネ").then(() => document.fonts.ready));
await page.screenshot({ path: out, omitBackground: true });
await browser.close();
