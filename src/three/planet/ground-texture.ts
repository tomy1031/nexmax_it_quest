import * as THREE from "three";
import type { Season } from "@/lib/season";
import type { AreaTheme } from "@/three/town-layout";
import {
  AREA_GLOBE_COORDS,
  HOUSES,
  TREES,
  LANDMARK,
  texturePoint,
} from "@/three/planet/planet-layout";

/** 大きな湖を置かず、明るい芝生・細い大阪の川・環状道路・8エリアの広場を描いたパステル地表テクスチャ。 */
export function createOsakaPlanetTexture(
  night: boolean,
  season: Season,
  low = false,
): THREE.CanvasTexture {
  // 絵は 1024×512 の 座標で 描き、高画質は 2倍（2048×1024）に 広げる（14章 §5）
  const w = 1024;
  const h = 512;
  const k = low ? 1 : 2;
  const canvas = document.createElement("canvas");
  canvas.width = w * k;
  canvas.height = h * k;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(k, k);

  const paintPlanet = (grassImg?: HTMLImageElement) => {
    ctx.clearRect(0, 0, w, h);

    // 1. 季節ごとの明るくやさしい芝生ベース
    const baseGreen = night
      ? "#38527a"
      : season === "winter"
        ? "#e8f2f5"
        : season === "autumn"
          ? "#a8d668"
          : "#75d8a1";
    const patchLight = night
      ? "#43608c"
      : season === "winter"
        ? "#f4fafc"
        : season === "autumn"
          ? "#bde07a"
          : "#9be39c";
    const patchWarm = night
      ? "#31496e"
      : season === "winter"
        ? "#d9e9f0"
        : season === "autumn"
          ? "#d6cf72"
          : "#5ac997";

    ctx.fillStyle = baseGreen;
    ctx.fillRect(0, 0, w, h);

    // やわらかい丘の模様
    const hills = [
      [140, 140, 130, 70, patchLight],
      [420, 350, 160, 80, patchWarm],
      [760, 180, 150, 75, patchLight],
      [920, 340, 130, 70, patchWarm],
      [280, 260, 120, 60, patchLight],
      [600, 120, 130, 65, patchWarm],
    ] as const;
    for (const [cx, cy, rx, ry, col] of hills) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (grassImg) {
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = night ? 0.16 : 0.22;
      const pattern = ctx.createPattern(grassImg, "repeat");
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }

    // 芝の濃淡と小さな葉。回転中の描画は従来と同じ地表1枚。
    ctx.save();
    for (let i = 0; i < (low ? 480 : 1250); i++) {
      const x = (i * 73.13 + 13 * Math.sin(i * 0.73)) % w;
      const y = 32 + ((i * 37.17 + 21 * Math.sin(i * 2.33)) % (h - 64));
      ctx.fillStyle = i % 3 ? "rgba(255,255,230,.28)" : "rgba(15,104,89,.17)";
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2, 0.95, 0.65, 0, Math.PI * 2);
      ctx.ellipse(x + 3.4, y, 2.2, 0.95, -0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. 細い大阪の川（淀川・堂島川イメージの細いキラキラした川。大きな湖にしない）
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = night ? "#4a6fa8" : "#dceeff";
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.bezierCurveTo(220, 230, 380, 350, 560, 275);
    ctx.bezierCurveTo(730, 205, 860, 330, 1024, 290);
    ctx.stroke();

    ctx.strokeStyle = night ? "#355d9e" : "#5cc6f7";
    ctx.lineWidth = 18;
    ctx.stroke();

    // 川面の白いキラキラハイライト
    ctx.strokeStyle = night ? "rgba(210,232,255,0.45)" : "rgba(255,255,255,0.72)";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([9, 18, 4, 10]);
    ctx.stroke();
    ctx.restore();

    // 3. 大阪環状線・御堂筋イメージのあたたかいクリーム色の道
    ctx.save();
    const road = () => {
      ctx.strokeStyle = night ? "#435a80" : "#c3b795";
      ctx.lineWidth = 16;
      ctx.stroke();
      ctx.strokeStyle = night ? "#707898" : "#fff1d0";
      ctx.lineWidth = 13;
      ctx.stroke();
      ctx.save();
      ctx.strokeStyle = night ? "#f5da90" : "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.restore();
    };
    ctx.beginPath();
    ctx.moveTo(0, 236);
    ctx.bezierCurveTo(260, 265, 510, 205, 760, 255);
    ctx.bezierCurveTo(880, 275, 960, 245, 1024, 236);
    road();

    // 縦の連絡道
    for (const x of [170, 390, 610, 840]) {
      ctx.beginPath();
      ctx.moveTo(x, 70);
      ctx.quadraticCurveTo(x + 28, 256, x - 18, 435);
      road();
    }
    ctx.restore();

    // 4. エリアそれぞれのパステル広場パッチ（座標に一致）
    const areaTints: Record<AreaTheme, string> = {
      join: night ? "#664d75" : "#ffe6ef",
      tickets: night ? "#6e5c52" : "#fff1de",
      protect: night ? "#3c6870" : "#dbf7ea",
      request: night ? "#6e5c52" : "#fff0d6",
      ses: night ? "#704a50" : "#ffe5de",
      aoba: night ? "#564c80" : "#ece4ff",
      deliver: night ? "#3c6870" : "#ddf6f2",
      ido: night ? "#704a50" : "#ffe9df",
      marine: night ? "#44608c" : "#e3ecfa",
      town1: night ? "#44608c" : "#dff3ff",
      town2: night ? "#6e5c52" : "#fff3d6",
      town3: night ? "#564c80" : "#efe8ff",
      town4: night ? "#6e5c52" : "#ffe9d2",
      town5: night ? "#704a50" : "#ffe3ea",
    };
    for (const [id, coord] of Object.entries(AREA_GLOBE_COORDS) as [
      AreaTheme,
      { lat: number; lon: number },
    ][]) {
      // Three.js SphereGeometry の UV に対応（u = (lon+180)/360 付近）
      const u = ((((coord.lon + 90) % 360) + 360) % 360) / 360;
      const v = 0.5 - coord.lat / 180;
      const px = u * w;
      const py = v * h;
      const shade = ctx.createRadialGradient(px, py + 3, 34, px, py + 3, 58);
      shade.addColorStop(0, "rgba(20,73,79,.34)");
      shade.addColorStop(1, "rgba(20,73,79,0)");
      ctx.fillStyle = shade;
      ctx.fillRect(px - 58, py - 55, 116, 116);
      ctx.fillStyle = areaTints[id];
      ctx.beginPath();
      ctx.ellipse(px, py, 52, 42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. 小さな花や桜の花びらドット
    const flowerCols = night
      ? ["#ffe89c", "#b8d0ff"]
      : ["#ffb8d6", "#fff2a8", "#ffffff", "#c4ecff"];
    for (let i = 0; i < 140; i += 1) {
      const fx = (i * 73.1) % w;
      const fy = 45 + ((i * 41.7) % (h - 90));
      ctx.fillStyle = flowerCols[i % flowerCols.length]!;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.6 + (i % 3) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    drawLandmarkGround(ctx, night, w, h);

    // 名所や街路樹の下にだけ柔らかい陰。回転しても建物に追従する。
    function softBase(lat: number, lon: number, r: number) {
      const [x, y] = texturePoint(lat, lon, w, h);
      ctx.save();
      ctx.translate(x + 3, y + 2);
      ctx.scale(1 / Math.cos((lat * Math.PI) / 180), 1);
      const falloff = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
      falloff.addColorStop(0, "rgba(23,67,75,.36)");
      falloff.addColorStop(1, "rgba(23,67,75,0)");
      ctx.fillStyle = falloff;
      ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.restore();
    }
    for (const [lat, lon] of TREES) softBase(lat, lon, 15);
    for (const [lat, lon] of HOUSES) softBase(lat, lon, 18);
    softBase(LANDMARK.O1_castle.lat, LANDMARK.O1_castle.lon, 44);
  };

  paintPlanet();
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = low ? 1 : 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;

  const img = new Image();
  img.onload = () => {
    paintPlanet(img);
    tex.needsUpdate = true;
  };
  img.src = `${import.meta.env.BASE_URL}img/tex/planet-grass.webp`;
  return tex;
}

/**
 * 名所の 足もとの 地面（14章 §2〜§4）: 大阪城の 堀・道頓堀川・金閣の 池・神戸の 港・ネオンモールの 駐車場。
 * 球の 上の 大きさを 合わせるため、横の 長さは 緯度で 広げる（1/cos 緯度）。
 */
function drawLandmarkGround(ctx: CanvasRenderingContext2D, night: boolean, w: number, h: number) {
  const L = LANDMARK;
  const water = night ? "#2a4f96" : "#5cc6f7";
  const waterEdge = night ? "#6f7fa8" : "#e9e2d2";
  const P = (lat: number, lon: number) => texturePoint(lat, lon, w, h);
  const wide = (lat: number) => 1 / Math.cos(THREE.MathUtils.degToRad(lat));
  const ellipse = (lat: number, lon: number, rx: number, ry: number) => {
    const [x, y] = P(lat, lon);
    ctx.beginPath();
    ctx.ellipse(x, y, rx * wide(lat), ry, 0, 0, Math.PI * 2);
  };

  // 大阪城の 堀（石垣の まわりの 水の 輪）
  ctx.save();
  ellipse(L.O1_castle.lat, L.O1_castle.lon, 50, 50);
  ctx.strokeStyle = waterEdge;
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.strokeStyle = water;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.restore();

  // 道頓堀川（-30, 経度 -34〜-10。幅 0.07 ≒ 6.5px）
  ctx.save();
  ctx.lineCap = "round";
  const [x0, y0] = P(L.O6_river.lat, L.O6_river.lon0);
  const [x1] = P(L.O6_river.lat, L.O6_river.lon1);
  for (const [col, lw] of [
    [waterEdge, 11],
    [water, 6.5],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y0);
    ctx.stroke();
  }
  ctx.restore();

  // 金閣の 池（だ円 26×16px）と 小さな 島
  ctx.fillStyle = waterEdge;
  ellipse(L.K2_kinkaku.lat, L.K2_kinkaku.lon + 1, 16, 10);
  ctx.fill();
  ctx.fillStyle = water;
  ellipse(L.K2_kinkaku.lat, L.K2_kinkaku.lon + 1, 13, 8);
  ctx.fill();
  ctx.fillStyle = night ? "#3d5a6e" : "#8ccf6a";
  ellipse(L.K2_kinkaku.lat - 1, L.K2_kinkaku.lon + 4, 3, 2);
  ctx.fill();

  // 神戸の 港（だ円 60×36px）と 突堤
  ctx.fillStyle = waterEdge;
  ellipse(L.B2_harbor.lat, L.B2_harbor.lon, 33, 20);
  ctx.fill();
  ctx.fillStyle = water;
  ellipse(L.B2_harbor.lat, L.B2_harbor.lon, 30, 18);
  ctx.fill();
  ctx.strokeStyle = waterEdge;
  ctx.lineWidth = 3;
  const [hx, hy] = P(L.B2_harbor.lat, L.B2_harbor.lon);
  ctx.beginPath();
  ctx.moveTo(hx + 18, hy - 16);
  ctx.lineTo(hx + 12, hy + 2);
  ctx.moveTo(hx - 20, hy - 14);
  ctx.lineTo(hx - 26, hy - 2);
  ctx.stroke();

  // ネオンモールの 駐車場（正面＝北の 側。灰色の 地に 白い 線）
  const [px0, py0] = P(L.K7_neonMall.lat + 9.5, L.K7_neonMall.lon - 9);
  const [px1, py1] = P(L.K7_neonMall.lat + 4.5, L.K7_neonMall.lon + 9);
  ctx.fillStyle = night ? "#4a4e66" : "#d9dbe2";
  ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
  ctx.strokeStyle = night ? "#8a8fae" : "#ffffff";
  ctx.lineWidth = 1;
  for (let x = px0 + 3; x < px1; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, py0 + 1);
    ctx.lineTo(x, py0 + (py1 - py0) * 0.4);
    ctx.moveTo(x, py1 - 1);
    ctx.lineTo(x, py1 - (py1 - py0) * 0.4);
    ctx.stroke();
  }
}
