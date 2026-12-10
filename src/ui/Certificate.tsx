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
    "bg-[#e6f5ff] border-[#a9d8fa] text-[#1f567d]",
    "bg-[#e8faf0] border-[#a5e3c2] text-[#1c6b45]",
    "bg-[#fff2f6] border-[#f6bdd1] text-[#8a324e]",
    "bg-[#fff6dd] border-[#f2d082] text-[#7a5210]",
    "bg-[#f3ecff] border-[#d2baf7] text-[#55368a]",
  ];

  return (
    <div
      className="pop text-ink relative w-full max-w-[780px] overflow-hidden rounded-[2rem] bg-[linear-gradient(180deg,#fffef9_0%,#fdf8eb_62%,#f7fbf8_100%)] shadow-[0_20px_50px_rgba(74,52,38,0.24)]"
      data-testid="certificate"
    >
      {/* nanobanana 3 で作った 金と桜と紙ふぶきの 飾り枠 */}
      <img
        src={`${BASE}img/ui/cert-frame.webp`}
        alt=""
        className="pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
      />
      <div className="relative z-20 flex flex-col items-center gap-2.5 px-14 pt-[92px] pb-[54px] sm:px-20 sm:pt-[96px] sm:pb-[58px]">
        {/* 見本準拠の ヘッダー（NEXMAX IT QUEST ＋ ✦ 修了証 ✦） */}
        <div className="flex flex-col items-center gap-0.5 text-center">
          <p className="text-xs font-black tracking-[0.34em] text-[#b4831a]">NEXMAX IT QUEST</p>
          <h2 className="text-ink flex items-center gap-3 text-3xl font-black tracking-[0.18em] sm:text-4xl">
            <span aria-hidden className="text-2xl text-[#f0ba3c]">
              ✦
            </span>
            <RubyText text={t("cert.title")} />
            <span aria-hidden className="text-2xl text-[#f0ba3c]">
              ✦
            </span>
          </h2>
        </div>

        {/* 見本準拠の 2カラム構成（左：公式ネクマックス丸メダル＋金メダル＋日付 / 右：氏名・ステージ・ことば・操作ボタン） */}
        <div className="grid w-full grid-cols-1 items-center gap-5 sm:grid-cols-[190px_1fr]">
          {/* 左列：丸メダル＋金リボンメダル＋日付 */}
          <div className="flex flex-col items-center gap-2.5">
            <div className="grid h-36 w-36 place-items-center overflow-hidden rounded-full border-[5px] border-[#f0c760] bg-[radial-gradient(circle_at_35%_30%,#ffffff_0%,#dff5ff_55%,#dcf7ea_100%)] shadow-[0_8px_20px_rgba(180,132,32,0.22)] ring-4 ring-white">
              {photo ? (
                <img src={photo} alt="" className="h-full w-full object-cover" />
              ) : (
                <img
                  src={`${BASE}img/nexmax/hello.webp`}
                  alt=""
                  className="bob h-28 w-28 object-contain drop-shadow"
                />
              )}
            </div>
            <img
              src={`${BASE}img/ui/cert-medal.webp`}
              alt=""
              className="-mt-1 h-16 w-auto drop-shadow-[0_4px_8px_rgba(166,116,20,0.28)]"
            />
            <p className="text-cocoa/85 text-sm font-extrabold tracking-wider">{date}</p>
          </div>

          {/* 右列：氏名・ステージ・本文・きょうのことばパステルタグ・3Dボタン */}
          <div className="flex min-w-0 flex-col gap-3 text-center sm:text-left">
            <div className="flex flex-col gap-0.5">
              <p className="text-cocoa text-sm font-extrabold">
                <RubyText text={t("cert.company")} />
              </p>
              <p className="text-3xl leading-tight font-black tracking-wide sm:text-4xl">
                {profile.name}
              </p>
              <p className="text-base font-extrabold text-[#1e887a] sm:text-lg">
                <RubyText text={t(cert.stage)} />
              </p>
              <p className="text-cocoa mt-0.5 text-sm leading-[1.9] font-bold sm:text-base">
                <RubyText text={t(cert.body)} />
              </p>
            </div>

            <div className="rounded-[20px] border-2 border-[#ebd8b7] bg-[#faf2e3]/90 p-3 shadow-inner">
              <p className="mb-2 text-xs font-extrabold tracking-wider text-[#9c6f18]">
                <RubyText text={t("cert.words")} />
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                {cert.words.map((w, idx) => (
                  <span
                    key={w.word}
                    className={`inline-flex items-baseline gap-1 rounded-full border-[1.5px] px-3 py-1 text-sm font-extrabold shadow-2xs ${chipTones[idx % chipTones.length]}`}
                  >
                    <RubyText text={w.word} />
                    <span className="text-xs font-bold opacity-80">({w.en})</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 sm:justify-end">
              <button
                type="button"
                className="btn btn-sub rounded-full px-5 py-2 text-sm"
                onClick={() => void save()}
                disabled={saving}
              >
                <RubyText text={t("cert.save")} />
              </button>
              <button
                type="button"
                className={`${next ? "btn btn-sub" : "btn btn-primary"} rounded-full px-5 py-2 text-sm`}
                onClick={onClose}
                data-testid="cert-close"
              >
                <RubyText text={t(backKey)} />
              </button>
              {next && (
                <button
                  type="button"
                  className="btn btn-primary rounded-full px-5 py-2 text-sm"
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
