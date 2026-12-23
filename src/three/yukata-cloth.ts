import * as THREE from "three";

/** 浴衣の 布の 模様（Canvas で 描く。src/three/yukata.tsx と avatar-parts.ts が 使う）。 */
const texCache = new Map<string, THREE.CanvasTexture>();
/** 明るい 地か（模様の 色を 決める）。 */
const isLight = (hex: string) => {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.45;
};

/** あさがおの ような まるい 花と、細い 水の 線の 模様。 */
export function yukataTexture(base: string): THREE.CanvasTexture {
  const hit = texCache.get(base);
  if (hit) return hit;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  if (g) {
    const light = isLight(base);
    const petals = light ? ["#3f6fb5", "#d9628c"] : ["#ffffff", "#ffd0de"];
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    g.strokeStyle = light ? "#9fc3e6" : "#ffffff55";
    g.lineWidth = 4;
    for (const y of [60, 188]) {
      g.beginPath();
      for (let x = 0; x <= S; x += 8) {
        const yy = y + Math.sin((x / S) * Math.PI * 4) * 12;
        if (x) g.lineTo(x, yy);
        else g.moveTo(x, yy);
      }
      g.stroke();
    }
    const spots: [number, number, number, string][] = [
      [60, 52, 34, petals[0]!],
      [188, 120, 38, petals[1]!],
      [70, 196, 30, petals[1]!],
      [214, 226, 26, petals[0]!],
    ];
    for (const [x, y, r, color] of spots)
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          g.fillStyle = color;
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * Math.PI * 2 - 0.3;
            g.beginPath();
            g.arc(
              x + dx + Math.cos(a) * r * 0.5,
              y + dy + Math.sin(a) * r * 0.5,
              r * 0.5,
              0,
              Math.PI * 2,
            );
            g.fill();
          }
          g.fillStyle = "#ffe08a";
          g.beginPath();
          g.arc(x + dx, y + dy, r * 0.24, 0, Math.PI * 2);
          g.fill();
        }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(base, tex);
  return tex;
}
