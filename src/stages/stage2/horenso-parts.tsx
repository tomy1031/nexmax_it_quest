import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawRuby, measureRuby, roundRect } from "@/factory/text-canvas";
import { HORENSO } from "@/lib/horenso";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import {
  HORENSO_BOARD_POS,
  HORENSO_BOARD_H as BOARD_H,
  HORENSO_BOARD_W as BOARD_W,
  type HorensoBoardPhase,
} from "@/stages/stage2/horenso-state";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";

/**
 * 会議室A に、3つの 伝え方（ステージ id "horenso"。docs/design/19_案件の構成.md §5）の ときだけ 出す ホワイトボード。
 * 進むのに 要る 物（3つの 絵・箱・名前）は 3D の ボードにも 出す（AGENTS.md ルール10）。
 * - pictures: 3つの 絵（バグを 言う 自分・チャットに 書く 自分・先輩に 聞く 自分）。fx: horenso-pictures
 * - boxes: 絵の 下に 3つの 箱（名前は まだ 出さない）。fx: horenso-boxes・horenso-sorted
 * - names: 箱に 名前（報告・連絡・相談）と、下に「報連相」。fx: horenso-names
 * 名前は 場面3（s03-namae）の パネルの あとで 初めて 出す。
 */

/** 3つの 絵（箱の 順と 同じ）。名前の 前の 言い方だけ。 */
const PICTURES: readonly { icon: string; key: Parameters<typeof t>[0] }[] = [
  { icon: "🐞🗣️", key: "horenso.board.pic1" },
  { icon: "💬📢", key: "horenso.board.pic2" },
  { icon: "❓🙋", key: "horenso.board.pic3" },
];

export function HorensoBoard({ phase }: { phase: HorensoBoardPhase }) {
  const waiting = usePlay((s) => s.waitingFor === "click:horenso-board");
  const fontText =
    PICTURES.map((p) => t(p.key)).join("") +
    HORENSO.boxes.map((b) => b.label + b.name).join("") +
    t("horenso.hourensou");
  return (
    <>
      <Interactable
        id="horenso-board"
        marker={[HORENSO_BOARD_POS[0], HORENSO_BOARD_POS[1] + 1.0, HORENSO_BOARD_POS[2] + 0.1]}
        disabled={!waiting}
      >
        <group position={HORENSO_BOARD_POS}>
          <mesh position={[0, 0, -0.03]}>
            <boxGeometry args={[BOARD_W + 0.1, BOARD_H + 0.1, 0.05]} />
            <meshStandardMaterial color="#b8bec7" />
          </mesh>
          <CanvasPanel
            width={BOARD_W}
            height={BOARD_H}
            ppm={400}
            deps={[phase]}
            fontText={fontText}
            draw={(ctx, w, h) => drawBoard(ctx, w, h, phase)}
          />
        </group>
      </Interactable>
      {/* 日本の なぜ？（名前が 出た あとだけ。名前の 前に 見えない ように） */}
      {phase === "names" && (
        <WhySpot
          why="horenso-naze"
          position={[
            HORENSO_BOARD_POS[0] + BOARD_W / 2 - 0.12,
            HORENSO_BOARD_POS[1] - BOARD_H / 2 + 0.12,
            HORENSO_BOARD_POS[2] + 0.05,
          ]}
          size={[0.22, 0.22, 0.1]}
          markerUp={0.02}
        />
      )}
    </>
  );
}

/** 札を 2行に 分ける 所（中黒か 読点の うしろ）。表示する 文ではなく 区切りの 印 */
const BREAKS = String.fromCharCode(0x30fb, 0x3001);
const CHUNK = new RegExp(`[^${BREAKS}]+[${BREAKS}]?`, "g");

function drawBoard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  phase: HorensoBoardPhase,
): void {
  ctx.fillStyle = "#fbfcfd";
  ctx.fillRect(0, 0, w, h);
  const colW = w / 3;
  HORENSO.boxes.forEach((b, i) => {
    const cx = colW * i + colW / 2;
    const pic = PICTURES[i]!;
    // 絵（絵文字 2つ）と、その 下の 短い 文
    ctx.font = `${h * 0.15}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pic.icon, cx, h * 0.14);
    ctx.textBaseline = "alphabetic";
    drawRuby(ctx, t(pic.key), cx, h * 0.33, { size: h * 0.055, color: "#2b3440", align: "center" });
    if (phase === "pictures") return;
    // 箱
    const bx = colW * i + colW * 0.06;
    const by = h * 0.4;
    const bw = colW * 0.88;
    const bh = h * (phase === "names" ? 0.43 : 0.5);
    ctx.fillStyle = `${b.color}1f`;
    roundRect(ctx, bx, by, bw, bh, h * 0.03);
    ctx.fill();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = h * 0.012;
    roundRect(ctx, bx, by, bw, bh, h * 0.03);
    ctx.stroke();
    // 箱の 札（名前の 前の 言い方）
    ctx.font = `${h * 0.07}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#000";
    ctx.fillText(b.icon, cx, by + h * 0.085);
    // 札が 箱の 幅に 入らない ときは、区切りの 所で 2行に する。それでも はみ出す 行は 字を 小さく する
    const max = bw * 0.92;
    const wide = (text: string) => measureRuby(ctx, text, { size: h * 0.05, color: "" });
    const lines = wide(b.label) > max ? (b.label.match(CHUNK) ?? [b.label]) : [b.label];
    const size = h * 0.05 * Math.min(1, max / Math.max(...lines.map(wide)));
    lines.forEach((l, k) =>
      drawRuby(ctx, l, cx, by + h * (lines.length > 1 ? 0.165 : 0.2) + k * size * 1.7, {
        size,
        color: "#2b3440",
        align: "center",
      }),
    );
    if (phase !== "names") return;
    // 名前（色の 濃い 帯の 上は 白い 字。ふりがなも 白）
    ctx.fillStyle = b.color;
    roundRect(ctx, bx + bw * 0.12, by + h * 0.275, bw * 0.76, h * 0.14, h * 0.03);
    ctx.fill();
    drawRuby(ctx, b.name, cx, by + h * 0.39, {
      size: h * 0.075,
      color: "#ffffff",
      align: "center",
    });
  });
  if (phase === "names") {
    ctx.fillStyle = "#1d3557";
    roundRect(ctx, w * 0.36, h * 0.845, w * 0.28, h * 0.145, h * 0.03);
    ctx.fill();
    drawRuby(ctx, t("horenso.hourensou"), w / 2, h * 0.965, {
      size: h * 0.07,
      color: "#ffffff",
      align: "center",
    });
  }
}
