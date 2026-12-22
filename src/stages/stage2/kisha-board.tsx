import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby, roundRect } from "@/factory/text-canvas";
import { cardsIn, furikaeriOf, useFurikaeriBoard } from "@/lib/furikaeri";
import { usePlay } from "@/stages/play-store";
import { SES_BOARD_POS } from "@/stages/stage2/ses-meeting-state";
import { Interactable } from "@/three/Interactable";

/** 箱の 色（ふりかえりの 画面と 同じ）。 */
const HEAD = ["#1f7a4d", "#a8620f"] as const;
const BODY = ["#eaf7ef", "#fff4e2"] as const;

/**
 * 帰社日（kisha）と 3つの 働き方の おわり（ido-release）の 会議室の ホワイトボード（docs/design/19_案件の構成.md §14・§27）。
 * sortId = ふりかえりの 中身（content/furikaeri.json の id）。
 * 「良かった こと」「気を つける こと」の 2つの 箱と、ふりかえりの 画面で 入れた カードを 出す
 * （VR でも 読める ように、分けた 物を 3D にも 置く。AGENTS.md ルール10）。押せる 物は SesBoard と 同じ id（whiteboard）。
 */
export function KishaBoard({ sortId = "ses" }: { sortId?: string }) {
  const SORT = furikaeriOf(sortId);
  const showBoard = usePlay((s) => s.waitingFor === "click:whiteboard");
  const placement = useFurikaeriBoard((s) => (s.sortId === sortId ? s.placement : null));
  if (!SORT) return null;
  const key = JSON.stringify(placement ?? {});
  return (
    <Interactable
      id="whiteboard"
      marker={[SES_BOARD_POS[0], SES_BOARD_POS[1] + 0.85, SES_BOARD_POS[2] + 0.1]}
      disabled={!showBoard}
    >
      <group position={SES_BOARD_POS}>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[2.5, 1.3, 0.05]} />
          <meshStandardMaterial color="#b8bec7" />
        </mesh>
        <CanvasPanel
          width={2.4}
          height={1.2}
          ppm={360}
          deps={[key]}
          fontText={[
            SORT.title,
            ...SORT.boxes.map((b) => b.label),
            ...SORT.cards.map((c) => c.text),
          ].join("")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fbfcfd";
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, SORT.title, w / 2, h * 0.13, {
              size: h * 0.075,
              color: "#3b2c23",
              align: "center",
            });
            SORT.boxes.forEach((b, i) => {
              const x = w * (0.03 + i * 0.49);
              const bw = w * 0.45;
              const y = h * 0.18;
              const bh = h * 0.78;
              ctx.fillStyle = BODY[i]!;
              roundRect(ctx, x, y, bw, bh, h * 0.04);
              ctx.fill();
              ctx.fillStyle = HEAD[i]!;
              roundRect(ctx, x, y, bw, h * 0.15, h * 0.04);
              ctx.fill();
              // 濃い 色の 地の 文字は 白（ふりがなも 白）
              drawRuby(ctx, b.label, x + bw / 2, y + h * 0.12, {
                size: h * 0.07,
                color: "#ffffff",
                align: "center",
              });
              const cards = placement ? cardsIn(SORT, placement, b.id) : [];
              cards.forEach((c, j) => {
                const cy = y + h * (0.2 + j * 0.11);
                ctx.fillStyle = "#ffffff";
                roundRect(ctx, x + bw * 0.04, cy, bw * 0.92, h * 0.095, h * 0.02);
                ctx.fill();
                ctx.font = `${h * 0.06}px sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(c.icon, x + bw * 0.11, cy + h * 0.05);
                ctx.textBaseline = "alphabetic";
                drawRuby(ctx, c.text, x + bw * 0.2, cy + h * 0.08, {
                  size: h * 0.048,
                  color: "#3b2c23",
                  align: "left",
                });
              });
            });
          }}
        />
      </group>
    </Interactable>
  );
}
