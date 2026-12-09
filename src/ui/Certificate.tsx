import { Fragment, useState } from "react";
import stage1 from "@content/stages/stage1.json";
import stage2 from "@content/stages/stage2.json";
import stage3 from "@content/stages/stage3.json";
import nomikai from "@content/stages/nomikai.json";
import nomikaiAdv from "@content/stages/nomikai-adv.json";
import konbini from "@content/stages/konbini.json";
import supermarket from "@content/stages/supermarket.json";
import kusuri from "@content/stages/kusuri.json";
import yakusho from "@content/stages/yakusho.json";
import ginko from "@content/stages/ginko.json";
import kaerimichi from "@content/stages/kaerimichi.json";
import ame from "@content/stages/ame.json";
import shogai from "@content/stages/shogai.json";
import nippo from "@content/stages/nippo.json";
import review from "@content/stages/review.json";
import denwa from "@content/stages/denwa.json";
import shitsumon from "@content/stages/shitsumon.json";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import {
  drawRuby,
  ensureFont,
  FONT_FAMILY,
  makeCanvas,
  measureRuby,
  roundRect,
} from "@/factory/text-canvas";
import { RubyText } from "@/ui/RubyText";
import { usePhotoUrl } from "@/ui/use-photo";

const BASE = import.meta.env.BASE_URL;

/** ステージごとの 修了証の ことば（題・文・きょうの ことば）。 */
const CERT: Record<string, { stage: UiKey; body: UiKey; words: { word: string; en: string }[] }> = {
  stage1: { stage: "cert.stage", body: "cert.body", words: stage1.words },
  stage2: { stage: "s2t.certStage", body: "s2t.certBody", words: stage2.words },
  stage3: { stage: "s2.certStage", body: "s2.certBody", words: stage3.words },
  review: { stage: "review.certStage", body: "review.certBody", words: review.words },
  shogai: { stage: "shogai.certStage", body: "shogai.certBody", words: shogai.words },
  nippo: { stage: "nippo.certStage", body: "nippo.certBody", words: nippo.words },
  denwa: { stage: "denwa.certStage", body: "denwa.certBody", words: denwa.words },
  shitsumon: {
    stage: "shitsumon.certStage",
    body: "shitsumon.certBody",
    words: shitsumon.words,
  },
  nomikai: { stage: "nomikai.certStage", body: "nomikai.certBody", words: nomikai.words },
  "nomikai-adv": {
    stage: "nomikaiAdv.certStage",
    body: "nomikaiAdv.certBody",
    words: nomikaiAdv.words,
  },
  konbini: { stage: "konbini.certStage", body: "konbini.certBody", words: konbini.words },
  supermarket: {
    stage: "supermarket.certStage",
    body: "supermarket.certBody",
    words: supermarket.words,
  },
  kusuri: { stage: "kusuri.certStage", body: "kusuri.certBody", words: kusuri.words },
  yakusho: { stage: "yakusho.certStage", body: "yakusho.certBody", words: yakusho.words },
  ginko: { stage: "ginko.certStage", body: "ginko.certBody", words: ginko.words },
  kaerimichi: {
    stage: "kaerimichi.certStage",
    body: "kaerimichi.certBody",
    words: kaerimichi.words,
  },
  ame: { stage: "ame.certStage", body: "ame.certBody", words: ame.words },
};
function certOf(stageId: string) {
  return CERT[stageId] ?? CERT.stage1!;
}

function dateText(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 修了証（企画メモ「修了証を表示する」）。名前・顔写真・きょうの ことば。
 * 「画像で保存」は端末の中で絵を作って保存する（サーバーに送らない）。
 */
export function Certificate({
  stageId,
  onClose,
  backKey = "cert.back",
  next,
}: {
  stageId: string;
  onClose: () => void;
  /** 続けて 遊べる 次の ステージ（飲み会の あとの 帰りの 電車）。 */
  next?: { key: UiKey; go: () => void };
  /** 閉じる ボタンの 言葉（修了証の たなから 開いた ときは「たなに もどる」）。 */
  backKey?: UiKey;
}) {
  const profile = useGame((s) => s.profile);
  const progress = useGame((s) => s.stages[stageId]);
  const photo = usePhotoUrl();
  const [saving, setSaving] = useState(false);
  const date = dateText(progress?.clearedAt);
  const cert = certOf(stageId);

  const save = async () => {
    setSaving(true);
    try {
      const url = await renderCertificate({
        name: profile.name,
        nickname: profile.nickname,
        photo,
        date,
        stageId,
      });
      const a = document.createElement("a");
      a.href = url;
      a.download = `nexmax-it-quest-${stageId}.png`;
      a.click();
      playSfx("ok");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="pop text-ink border-amber-btn/60 from-paper to-paper-2 relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[840px] flex-col overflow-hidden rounded-[32px] border-[3px] bg-linear-to-b shadow-[var(--card-shadow-lg)]"
      data-testid="certificate"
    >
      <Frame />
      {/* 中が長いときは ここだけが動く（下の ボタンは いつも 見える） */}
      <div className="soft-scroll relative flex min-h-0 flex-col items-center gap-1.5 overflow-y-auto px-6 pt-4 pb-2 sm:px-10">
        <p className="text-amber-deep text-sm font-extrabold tracking-[0.42em]">NEXMAX IT QUEST</p>
        <h2 className="flex items-center gap-4 text-[40px] leading-[1.6] font-black">
          <span aria-hidden className="bg-amber-btn/45 h-0.5 w-12 rounded-full sm:w-20" />
          <span className="pl-[0.28em] tracking-[0.28em]">
            <RubyText text={t("cert.title")} />
          </span>
          <span aria-hidden className="bg-amber-btn/45 h-0.5 w-12 rounded-full sm:w-20" />
        </h2>

        <div className="flex w-full flex-col items-center gap-5 sm:flex-row sm:justify-center">
          <div className="border-amber-btn/60 bg-paper grid h-[104px] w-[104px] shrink-0 place-items-center rounded-[26px] border-2 p-1 shadow-[0_4px_10px_rgb(var(--shadow-rgb)/0.14)]">
            <div className="bg-leaf-soft grid h-full w-full place-items-center overflow-hidden rounded-[20px]">
              {photo ? (
                <img src={photo} alt="" className="h-full w-full object-cover" />
              ) : (
                <img src={`${BASE}img/nexmax/hello.webp`} alt="" className="h-[92%] w-[92%]" />
              )}
            </div>
          </div>
          <div className="flex min-w-0 flex-col items-center gap-1 sm:items-start">
            <p className="text-cocoa leading-[1.9] font-bold">
              <RubyText text={t("cert.company")} />
            </p>
            <p className="text-[32px] leading-[1.25] font-black">{profile.name}</p>
            <p className="pill pill-leaf mt-1 px-4 pt-1 pb-0.5 text-lg leading-[1.75]">
              <RubyText text={t(cert.stage)} />
            </p>
          </div>
        </div>

        <p className="max-w-[700px] text-center text-xl leading-[1.95] font-bold text-balance">
          <Phrases text={t(cert.body)} />
        </p>

        <div className="cream-box w-full rounded-[20px] px-3.5 pt-1.5 pb-3">
          <p className="text-amber-deep mb-0.5 flex items-center gap-2 leading-[1.9] font-extrabold">
            <span aria-hidden className="bg-amber-btn inline-block h-2.5 w-2.5 rounded-full" />
            <RubyText text={t("cert.words")} />
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-2">
            {cert.words.map((w) => (
              <div
                key={w.word}
                className="bg-paper border-line rounded-2xl border-[1.5px] px-3 pt-1 pb-1.5 shadow-[0_2px_0_rgb(214_190_150/0.5)]"
              >
                <p className="text-xl leading-[1.8] font-extrabold">
                  <RubyText text={w.word} />
                </p>
                <p className="text-cocoa text-[15px] leading-snug font-bold">{w.en}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 pt-2 pb-4 sm:px-10">
        <div className="flex items-center gap-3">
          <img src={`${BASE}img/nexmax/cheer.webp`} alt="" className="bob h-[68px] w-[68px]" />
          <p className="text-cocoa leading-[1.9] font-bold">
            <RubyText text={t("cert.date")} /> <span className="text-ink">{date}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            className="btn btn-sub min-h-13 px-5 text-lg"
            onClick={() => void save()}
            disabled={saving}
          >
            <RubyText text={t("cert.save")} />
          </button>
          <button
            type="button"
            className={`btn min-h-13 px-6 text-lg ${next ? "btn-sub" : "btn-primary"}`}
            onClick={onClose}
            data-testid="cert-close"
          >
            <RubyText text={t(backKey)} />
          </button>
          {next && (
            <button
              type="button"
              className="btn btn-primary min-h-13 px-6 text-lg"
              onClick={next.go}
              data-testid="cert-next"
            >
              <RubyText text={t(next.key)} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** 修了証の ふちの 飾り（CSS だけ）: 内がわの 細い 金色の 線・四すみの かぎ形・春の色の やわらかい ぼかし。 */
function Frame() {
  const corner = "border-amber-btn/55 absolute h-6 w-6";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="bg-sakura/30 absolute -top-14 -right-10 h-44 w-44 rounded-full blur-2xl" />
      <span className="bg-leaf/10 absolute -bottom-20 -left-16 h-48 w-48 rounded-full blur-2xl" />
      <span className="border-amber-btn/40 absolute inset-[7px] rounded-[23px] border-[1.5px]" />
      <span
        className={`${corner} top-[15px] left-[15px] rounded-tl-[14px] border-t-2 border-l-2`}
      />
      <span
        className={`${corner} top-[15px] right-[15px] rounded-tr-[14px] border-t-2 border-r-2`}
      />
      <span
        className={`${corner} bottom-[15px] left-[15px] rounded-bl-[14px] border-b-2 border-l-2`}
      />
      <span
        className={`${corner} right-[15px] bottom-[15px] rounded-br-[14px] border-r-2 border-b-2`}
      />
    </div>
  );
}

/** 文節（空白の 切れ目）ごとに まとめて、文節の 途中で 行が 折れない ように する。 */
function Phrases({ text }: { text: string }) {
  return text.split(" ").map((phrase, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="inline-block whitespace-nowrap">
        <RubyText text={phrase} />
      </span>
    </Fragment>
  ));
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** 文を、空白（文節の 切れ目）で 行に 分ける（canvas 用）。 */
function wrapBySpace(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && measureRuby(ctx, next, { size, color: "" }) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** 行の 長さが そろう ように 折り返す（最後の 行に 少しだけ 残さない）。 */
function wrapBalanced(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  maxWidth: number,
): string[] {
  const lines = wrapBySpace(ctx, text, size, maxWidth);
  if (lines.length < 2) return lines;
  const total = measureRuby(ctx, text, { size, color: "" });
  for (let w = total / lines.length; w < maxWidth; w += 16) {
    const tighter = wrapBySpace(ctx, text, size, w);
    if (tighter.length <= lines.length) return tighter;
  }
  return lines;
}

/** 画面の 修了証と 同じ 色（docs/design/10_見た目の決まり.md）。 */
const C = {
  ink: "#4a3428",
  cocoa: "#6a5041",
  gold: "#c9a45a",
  goldDeep: "#8a570a",
  leaf: "#1c9364",
  line: "#e6d2ac",
  box: "#f9ecd3",
  paper: "#fffaf0",
};

/**
 * 修了証の絵（1600×1000）。ふりがなは画面と同じ読み方のデータで描く。
 * 色と 並びは 画面の 修了証に そろえる（クリームの 地・金色の 二重の 細い ふち・こげ茶の 字）。長い 文は 文節で 折り返す。
 */
async function renderCertificate(o: {
  name: string;
  nickname: string;
  photo: string | null;
  date: string;
  stageId: string;
}): Promise<string> {
  const cert = certOf(o.stageId);
  const W = 1600;
  const texts = [
    t("cert.title"),
    t("cert.company"),
    t(cert.stage),
    t(cert.body),
    t("cert.words"),
    t("cert.date"),
    ...cert.words.map((w) => w.word),
  ];
  await ensureFont(texts.join(""));

  // 先に 並びを 決める（文の 行の 数と ことばの 数で、絵の 高さが 変わる）
  const bodySize = 36;
  const bodyTop = 590;
  const ruler = makeCanvas(8, 8)[1];
  const bodyLines = wrapBalanced(ruler, t(cert.body), bodySize, W - 320);
  const cols = 4;
  const rows = Math.ceil(cert.words.length / cols);
  const boxX = 110;
  const boxW = W - 220;
  const cellW = (boxW - 40) / cols;
  // 英語の 意味が 長い ときは、2行に 折り返す（わくの 高さも 合わせる）
  const enSize = 19;
  ruler.font = `700 ${enSize}px ${FONT_FAMILY}`;
  const enLines = cert.words.map((w) => {
    const lines: string[] = [];
    let line = "";
    for (const word of w.en.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && ruler.measureText(next).width > cellW - 52) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  });
  const rowH = 96 + (Math.max(1, ...enLines.map((l) => l.length)) - 1) * 24;
  const boxY = bodyTop + bodyLines.length * 68 - 28;
  const boxH = 66 + rows * rowH + 14;
  const H = Math.max(1000, boxY + boxH + 112);
  const [canvas, ctx] = makeCanvas(W, H);

  // 地（クリーム）と、春の色の やわらかい ぼかし
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#fffdf6");
  g.addColorStop(1, "#fff3df");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const blob = (x: number, y: number, r: number, rgb: string) => {
    const b = ctx.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, `rgb(${rgb} / 0.32)`);
    b.addColorStop(1, `rgb(${rgb} / 0)`);
    ctx.fillStyle = b;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(W - 120, 90, 300, "255 183 213");
  blob(110, H - 80, 320, "150 214 150");

  // ふち（金色の 二重の 細い 線）と、四すみの かぎ形
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 8;
  roundRect(ctx, 14, 14, W - 28, H - 28, 44);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  roundRect(ctx, 32, 32, W - 64, H - 64, 30);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const [sx, sy] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    const cx = sx === 1 ? 52 : W - 52;
    const cy = sy === 1 ? 52 : H - 52;
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * 46);
    ctx.arcTo(cx, cy, cx + sx * 46, cy, 22);
    ctx.lineTo(cx + sx * 46, cy);
    ctx.stroke();
  }

  // 題
  ctx.font = `800 26px ${FONT_FAMILY}`;
  ctx.fillStyle = C.goldDeep;
  ctx.textAlign = "center";
  ctx.fillText("N E X M A X   I T   Q U E S T", W / 2, 96);
  ctx.textAlign = "left";
  const titleW = drawRuby(ctx, t("cert.title"), W / 2, 226, {
    size: 88,
    weight: 900,
    color: C.ink,
    align: "center",
  });
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 3;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + dir * (titleW / 2 + 36), 196);
    ctx.lineTo(W / 2 + dir * (titleW / 2 + 186), 196);
    ctx.stroke();
  }

  // 写真（無ければ ネクマックス）と 名前
  const photo = o.photo
    ? await loadImage(o.photo)
    : await loadImage(`${BASE}img/nexmax/hello.webp`);
  const px = 150;
  const py = 268;
  const ps = 230;
  ctx.fillStyle = C.paper;
  roundRect(ctx, px - 10, py - 10, ps + 20, ps + 20, 46);
  ctx.fill();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.save();
  roundRect(ctx, px, py, ps, ps, 36);
  ctx.clip();
  ctx.fillStyle = "#e6f6ea";
  ctx.fillRect(px, py, ps, ps);
  if (photo) ctx.drawImage(photo, px, py, ps, ps);
  ctx.restore();

  const tx = px + ps + 56;
  drawRuby(ctx, t("cert.company"), tx, 330, { size: 32, weight: 700, color: C.cocoa });
  ctx.font = `900 68px ${FONT_FAMILY}`;
  ctx.fillStyle = C.ink;
  ctx.fillText(o.name, tx, 416);
  // ステージの 名前（みどりの 札に 白い 字。ふりがなも 白）
  const stageSize = 34;
  const stageW = measureRuby(ctx, t(cert.stage), { size: stageSize, color: "" });
  ctx.fillStyle = C.leaf;
  roundRect(ctx, tx, 440, stageW + 64, 70, 35);
  ctx.fill();
  drawRuby(ctx, t(cert.stage), tx + 32, 495, { size: stageSize, color: "#ffffff" });

  // 何が できたか（文節で 折り返す。まん中に そろえる）
  bodyLines.forEach((line, i) => {
    drawRuby(ctx, line, W / 2, bodyTop + i * 68, {
      size: bodySize,
      weight: 700,
      color: C.ink,
      align: "center",
    });
  });

  // きょうの ことば（4列。英語の 意味は 下の 行に）
  ctx.fillStyle = C.box;
  roundRect(ctx, boxX, boxY, boxW, boxH, 28);
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawRuby(ctx, t("cert.words"), boxX + 30, boxY + 50, { size: 28, color: C.goldDeep });
  cert.words.forEach((w, i) => {
    const x = boxX + 20 + (i % cols) * cellW;
    const cy = boxY + 66 + Math.floor(i / cols) * rowH;
    ctx.fillStyle = C.paper;
    roundRect(ctx, x + 6, cy, cellW - 12, rowH - 10, 18);
    ctx.fill();
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawRuby(ctx, w.word, x + 24, cy + 50, { size: 30, color: C.ink });
    ctx.font = `700 ${enSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = C.cocoa;
    (enLines[i] ?? []).forEach((line, k) => ctx.fillText(line, x + 24, cy + 76 + k * 24));
  });

  // 日付
  const dateY = H - 62;
  const dw = drawRuby(ctx, t("cert.date"), 110, dateY, { size: 26, weight: 700, color: C.cocoa });
  ctx.font = `800 28px ${FONT_FAMILY}`;
  ctx.fillStyle = C.ink;
  ctx.fillText(o.date, 110 + dw + 18, dateY);
  return canvas.toDataURL("image/png");
}
