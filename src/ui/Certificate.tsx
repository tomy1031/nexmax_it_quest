import { useState } from "react";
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
import { drawRuby, ensureFont, makeCanvas, roundRect } from "@/factory/text-canvas";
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

  const chipTones = [
    "bg-[#eef8ff] border-[#bce0fa]",
    "bg-[#eefbf3] border-[#b7e8cc]",
    "bg-[#fff2f6] border-[#f6c4d7]",
    "bg-[#f5f0ff] border-[#d9c4f7]",
    "bg-[#fff8e6] border-[#f2d699]",
  ];

  return (
    <div
      className="pop text-ink relative w-full max-w-3xl overflow-hidden rounded-[2.2rem] bg-[linear-gradient(180deg,#fffef9_0%,#fffaf0_58%,#f4fbf8_100%)] shadow-2xl"
      data-testid="certificate"
    >
      {/* nanobanana 3 で作った 金と桜と紙ふぶきの 飾り枠 */}
      <img
        src={`${BASE}img/ui/cert-frame.webp`}
        alt=""
        className="pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
      />
      <div className="relative z-20 flex flex-col items-center gap-3 px-12 pt-11 pb-12 sm:px-16 sm:pt-12 sm:pb-14">
        <p className="rounded-full bg-[#fff3d2] px-4 py-0.5 text-xs font-extrabold tracking-[0.35em] text-[#9a6d10]">
          NEXMAX IT QUEST
        </p>
        <h2 className="text-ink text-4xl font-black tracking-widest sm:text-5xl">
          <RubyText text={t("cert.title")} />
        </h2>
        <div className="flex w-full flex-col items-center gap-5 sm:flex-row">
          <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="grid h-30 w-30 place-items-center overflow-hidden rounded-full border-4 border-[#f0c558] bg-[linear-gradient(180deg,#dff4ff,#eefbf3)] shadow-md">
              {photo ? (
                <img src={photo} alt="" className="h-full w-full object-cover" />
              ) : (
                <img src={`${BASE}img/nexmax/hello.webp`} alt="" className="h-24 w-24" />
              )}
            </div>
            <img
              src={`${BASE}img/ui/cert-medal.webp`}
              alt=""
              className="h-14 w-auto drop-shadow-[0_4px_6px_rgba(160,112,18,0.28)]"
            />
          </div>
          <div className="flex flex-col gap-1.5 text-center sm:text-left">
            <p className="text-cocoa text-base font-bold">
              <RubyText text={t("cert.company")} />
            </p>
            <p className="text-3xl font-black">{profile.name}</p>
            <p className="text-lg font-extrabold text-[#178358]">
              <RubyText text={t(cert.stage)} />
            </p>
            <p className="text-base leading-[2.1] font-bold sm:text-lg">
              <RubyText text={t(cert.body)} />
            </p>
          </div>
        </div>
        <div className="cream-box w-full rounded-2xl p-3.5">
          <p className="mb-2 text-sm font-extrabold text-[#9a6d10]">
            <RubyText text={t("cert.words")} />
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {cert.words.map((w, idx) => (
              <div
                key={w.word}
                className={`rounded-xl border-2 px-3 py-1.5 shadow-2xs ${chipTones[idx % chipTones.length]}`}
              >
                <p className="text-base font-extrabold sm:text-lg">
                  <RubyText text={w.word} />
                </p>
                <p className="text-cocoa text-xs font-bold sm:text-sm">{w.en}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="text-ink/75 text-sm font-bold">
            <RubyText text={t("cert.date")} /> {date}
          </p>
          <img src={`${BASE}img/nexmax/cheer.webp`} alt="" className="bob h-16 w-16" />
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-sub"
              onClick={() => void save()}
              disabled={saving}
            >
              <RubyText text={t("cert.save")} />
            </button>
            <button
              type="button"
              className={next ? "btn btn-sub" : "btn btn-primary"}
              onClick={onClose}
              data-testid="cert-close"
            >
              <RubyText text={t(backKey)} />
            </button>
            {next && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={next.go}
                data-testid="cert-next"
              >
                <RubyText text={t(next.key)} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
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

/** 修了証の絵（1600×1000）。ふりがなは画面と同じ読み方のデータで描く。 */
async function renderCertificate(o: {
  name: string;
  nickname: string;
  photo: string | null;
  date: string;
  stageId: string;
}): Promise<string> {
  const cert = certOf(o.stageId);
  const W = 1600;
  const H = 1000;
  const [canvas, ctx] = makeCanvas(W, H);
  const texts = [
    t("cert.title"),
    t("cert.company"),
    t(cert.stage),
    t(cert.body),
    t("cert.words"),
    ...cert.words.map((w) => w.word),
  ];
  await ensureFont(texts.join(""));
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#fffdf6");
  g.addColorStop(1, "#eef7ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 24;
  ctx.strokeStyle = "#d9b64a";
  roundRect(ctx, 20, 20, W - 40, H - 40, 40);
  ctx.stroke();
  const title = await loadImage(`${BASE}img/title/title-small.webp`);
  if (title) {
    ctx.globalAlpha = 0.25;
    ctx.drawImage(title, 32, 32, W - 64, 200);
    ctx.globalAlpha = 1;
  }
  const ink = "#16264d";
  const ruby = "#0a6bd6";
  ctx.font = "800 28px sans-serif";
  ctx.fillStyle = "#9a7a12";
  ctx.textAlign = "center";
  ctx.fillText("NEXMAX IT QUEST", W / 2, 110);
  ctx.textAlign = "left";
  drawRuby(ctx, t("cert.title"), W / 2, 220, {
    size: 96,
    color: ink,
    rubyColor: ruby,
    align: "center",
  });
  const photo = o.photo
    ? await loadImage(o.photo)
    : await loadImage(`${BASE}img/nexmax/hello.webp`);
  if (photo) {
    ctx.save();
    roundRect(ctx, 120, 300, 260, 260, 36);
    ctx.clip();
    ctx.drawImage(photo, 120, 300, 260, 260);
    ctx.restore();
  }
  drawRuby(ctx, t("cert.company"), 440, 360, { size: 34, color: "#4a5a7a", rubyColor: ruby });
  ctx.font = "900 72px sans-serif";
  ctx.fillStyle = ink;
  ctx.fillText(o.name, 440, 450);
  drawRuby(ctx, t(cert.stage), 440, 530, { size: 40, color: "#0a6bd6", rubyColor: ruby });
  drawRuby(ctx, t(cert.body), 120, 650, { size: 38, color: ink, rubyColor: ruby });
  drawRuby(ctx, t("cert.words"), 120, 750, { size: 32, color: "#9a7a12", rubyColor: ruby });
  cert.words.forEach((w, i) => {
    const x = 120 + (i % 3) * 440;
    const y = 830 + Math.floor(i / 3) * 90;
    drawRuby(ctx, `${w.word}（${w.en}）`, x, y, { size: 34, color: ink, rubyColor: ruby });
  });
  ctx.font = "700 30px sans-serif";
  ctx.fillStyle = "#4a5a7a";
  ctx.textAlign = "right";
  ctx.fillText(o.date, W - 90, H - 80);
  ctx.textAlign = "left";
  return canvas.toDataURL("image/png");
}
