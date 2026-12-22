import { useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";

/** 立て札の 板の 中心の 高さ（柱の 長さ）。 */
export const QR_SIGN_Y = 1.35;

/**
 * 立て札（柱と 板と QR）。QR は 決まった 形の 作り物（読んでも どこにも 行かない）。原点は 板の 中心。
 * seal = QR の 上に、少し ななめの 知らない シール（ちがう QR）が はって ある（ido-release。docs/design/19_案件の構成.md §27-2）。
 */
export function QrSign({ scale = 1, seal = false }: { scale?: number; seal?: boolean }) {
  const frame = useMemo(
    () =>
      merge([
        box(1.0, 1.15, 0.06, "#6b5a4c", { pos: [0, 0, -0.035] }),
        box(0.08, QR_SIGN_Y, 0.08, "#6b5a4c", { pos: [0, -QR_SIGN_Y / 2, -0.07] }),
      ]),
    [],
  );
  const qr = useMemo(() => qrCells(), []);
  const fake = useMemo(() => (seal ? qrCells(29) : null), [seal]);
  const title = t("ido.sign.title");
  const read = t("ido.sign.qr");
  return (
    <group scale={scale}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={0.92}
        height={1.07}
        ppm={380}
        fontText={`${title}${read}`}
        deps={[seal]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#1f4f7a";
          ctx.fillRect(0, 0, w, h * 0.17);
          drawRuby(ctx, title, w / 2, h * 0.135, {
            color: "#ffffff",
            rubyColor: "#ffffff",
            size: h * 0.085,
            align: "center",
          });
          // QR（21×21 の ます）
          const n = qr.length;
          const side = w * 0.62;
          const x0 = (w - side) / 2;
          const y0 = h * 0.22;
          const cell = side / n;
          ctx.fillStyle = "#1b1b1f";
          qr.forEach((row, y) =>
            row.forEach((on, x) => {
              if (on) ctx.fillRect(x0 + x * cell, y0 + y * cell, cell + 0.5, cell + 0.5);
            }),
          );
          if (fake) {
            // 上から はった シール: 少し 小さい・ななめ・黄色い 紙・かど が めくれて いる
            const s = side * 0.92;
            ctx.save();
            ctx.translate(w / 2 + side * 0.03, y0 + side / 2);
            ctx.rotate(0.12);
            ctx.fillStyle = "rgba(40,30,20,0.35)";
            ctx.fillRect(-s / 2 + s * 0.03, -s / 2 + s * 0.04, s, s);
            ctx.fillStyle = "#fff3b8";
            ctx.fillRect(-s / 2, -s / 2, s, s);
            const c = (s * 0.84) / n;
            ctx.fillStyle = "#3a2f6b";
            fake.forEach((row, y) =>
              row.forEach((on, x) => {
                if (on) ctx.fillRect(-s * 0.42 + x * c, -s * 0.42 + y * c, c + 0.5, c + 0.5);
              }),
            );
            ctx.fillStyle = "#e0c768";
            ctx.beginPath();
            ctx.moveTo(s / 2, s / 2 - s * 0.2);
            ctx.lineTo(s / 2 - s * 0.2, s / 2);
            ctx.lineTo(s / 2 - s * 0.19, s / 2 - s * 0.19);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          drawRuby(ctx, read, w / 2, h * 0.95, {
            color: "#2a2523",
            rubyColor: "#0a6bd6",
            size: h * 0.07,
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** QR に 見える 21×21 の ます（3すみの 目印＋決まった もよう）。 */
function qrCells(seed = 7): boolean[][] {
  const n = 21;
  const g = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  let s = seed;
  for (let y = 0; y < n; y += 1)
    for (let x = 0; x < n; x += 1) {
      s = (s * 1103515245 + 12345) % 2147483648;
      g[y]![x] = s % 7 < 3;
    }
  const finder = (ox: number, oy: number) => {
    for (let y = -1; y <= 7; y += 1)
      for (let x = -1; x <= 7; x += 1) {
        const px = ox + x;
        const py = oy + y;
        if (px < 0 || py < 0 || px >= n || py >= n) continue;
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3));
        g[py]![px] = ring !== 2 && ring <= 3;
      }
  };
  finder(0, 0);
  finder(n - 7, 0);
  finder(0, n - 7);
  return g;
}
