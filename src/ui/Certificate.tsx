import retired from "@content/cert-retired.json";
import { useState } from "react";
import { createPortal } from "react-dom";
import junbi from "@content/stages/junbi.json";
import stage1 from "@content/stages/stage1.json";
import stage2 from "@content/stages/stage2.json";
import stage3 from "@content/stages/stage3.json";
import nomikai from "@content/stages/nomikai.json";
import nomikaiAdv from "@content/stages/nomikai-adv.json";
import konbini from "@content/stages/konbini.json";
import supermarket from "@content/stages/supermarket.json";
import kusuri from "@content/stages/kusuri.json";
import hyakkin from "@content/stages/hyakkin.json";
import hanko from "@content/stages/hanko.json";
import gomi from "@content/stages/gomi.json";
import kobe from "@content/stages/kobe.json";
import kyoto from "@content/stages/kyoto.json";
import nara from "@content/stages/nara.json";
import hanami from "@content/stages/hanami.json";
import matsuri from "@content/stages/matsuri.json";
import bonenkai from "@content/stages/bonenkai.json";
import hatsumode from "@content/stages/hatsumode.json";
import byoin from "@content/stages/byoin.json";
import bosai from "@content/stages/bosai.json";
import taifu from "@content/stages/taifu.json";
import shucho from "@content/stages/shucho.json";
import yubin from "@content/stages/yubin.json";
import ems from "@content/stages/ems.json";
import skillsheet from "@content/stages/skillsheet.json";
import idoShiru from "@content/stages/ido-shiru.json";
import hajimete from "@content/stages/hajimete.json";
import idoChosa from "@content/stages/ido-chosa.json";
import shiyosho from "@content/stages/shiyosho.json";
import shokudo from "@content/stages/shokudo.json";
import card from "@content/stages/card.json";
import kisha from "@content/stages/kisha.json";
import idoKikaku from "@content/stages/ido-kikaku.json";
import idoCompe from "@content/stages/ido-compe.json";
import idoRelease from "@content/stages/ido-release.json";
import kyuryo from "@content/stages/kyuryo.json";
import keihi from "@content/stages/keihi.json";
import kenshin from "@content/stages/kenshin.json";
import heya from "@content/stages/heya.json";
import horenso from "@content/stages/horenso.json";
import yukyu from "@content/stages/yukyu.json";
import kaerimichi from "@content/stages/kaerimichi.json";
import ame from "@content/stages/ame.json";
import shogai from "@content/stages/shogai.json";
import nippo from "@content/stages/nippo.json";
import review from "@content/stages/review.json";
import denwa from "@content/stages/denwa.json";
import shitsumon from "@content/stages/shitsumon.json";
import irai from "@content/stages/irai.json";
import ticket from "@content/stages/ticket.json";
import mail from "@content/stages/mail.json";
import security from "@content/stages/security.json";
import security2 from "@content/stages/security2.json";
import denwaAdv from "@content/stages/denwa-adv.json";
import shitsumonAdv from "@content/stages/shitsumon-adv.json";
import aobaSeiri from "@content/stages/aoba-seiri.json";
import aobaMiseru from "@content/stages/aoba-miseru.json";
import aobaUchiawase from "@content/stages/aoba-uchiawase.json";
import aobaKokai from "@content/stages/aoba-kokai.json";
import ticket2 from "@content/stages/ticket2.json";
import mittsu from "@content/stages/mittsu.json";
import sekkei from "@content/stages/sekkei.json";
import testStage from "@content/stages/test.json";
import mitsumori from "@content/stages/mitsumori.json";
import youken from "@content/stages/youken.json";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { drawRuby, ensureFont, makeCanvas, roundRect } from "@/factory/text-canvas";
import { drawInkan } from "@/factory/inkan";
import type { InkanSpec } from "@/lib/inkan";
import { BtnIcon } from "@/ui/BtnIcon";
import { InkanMark } from "@/ui/InkanMark";
import { InkanOsu } from "@/ui/InkanOsu";
import { useJunbi } from "@/lib/junbi/store";
import { GlossOff } from "@/ui/GlossOff";
import { seigaiha } from "@/ui/wagara";
import { RubyText } from "@/ui/RubyText";
import { StarRating } from "@/ui/StarRating";
import { useAvatarPortrait } from "@/ui/use-photo";

const BASE = import.meta.env.BASE_URL;

/** ステージごとの 修了証の ことば（題・文・きょうの ことば）。 */
const CERT: Record<string, { stage: UiKey; body: UiKey; words: { word: string; en: string }[] }> = {
  junbi: { stage: "junbi.certStage", body: "junbi.certBody", words: junbi.words },
  stage1: { stage: "cert.stage", body: "cert.body", words: stage1.words },
  stage2: { stage: "s2t.certStage", body: "s2t.certBody", words: stage2.words },
  stage3: { stage: "s2.certStage", body: "s2.certBody", words: stage3.words },
  "stage3-adv": {
    stage: "meetAdv.certStage",
    body: "meetAdv.certBody",
    words: retired.words["stage3-adv"],
  },
  "aoba-seiri": { stage: "seiri.certStage", body: "seiri.certBody", words: aobaSeiri.words },
  "aoba-miseru": { stage: "miseru.certStage", body: "miseru.certBody", words: aobaMiseru.words },
  "aoba-uchiawase": {
    stage: "uchiawase.certStage",
    body: "uchiawase.certBody",
    words: aobaUchiawase.words,
  },
  "aoba-kokai": { stage: "kokai.certStage", body: "kokai.certBody", words: aobaKokai.words },
  ticket2: { stage: "tkt2.certStage", body: "tkt2.certBody", words: ticket2.words },
  mittsu: { stage: "mittsu.certStage", body: "mittsu.certBody", words: mittsu.words },
  sekkei: { stage: "sekkei.certStage", body: "sekkei.certBody", words: sekkei.words },
  test: { stage: "test.certStage", body: "test.certBody", words: testStage.words },
  youken: { stage: "youken.certStage", body: "youken.certBody", words: youken.words },
  mitsumori: {
    stage: "mitsumori.certStage",
    body: "mitsumori.certBody",
    words: mitsumori.words,
  },
  review: { stage: "review.certStage", body: "review.certBody", words: review.words },
  shogai: { stage: "shogai.certStage", body: "shogai.certBody", words: shogai.words },
  nippo: { stage: "nippo.certStage", body: "nippo.certBody", words: nippo.words },
  denwa: { stage: "denwa.certStage", body: "denwa.certBody", words: denwa.words },
  mail: { stage: "nittei.certStage", body: "nittei.certBody", words: mail.words },
  security: { stage: "security.certStage", body: "security.certBody", words: security.words },
  security2: {
    stage: "security2.certStage",
    body: "security2.certBody",
    words: security2.words,
  },
  irai: { stage: "irai.certStage", body: "irai.certBody", words: irai.words },
  ticket: { stage: "tkt.certStage", body: "tkt.certBody", words: ticket.words },
  shitsumon: {
    stage: "shitsumon.certStage",
    body: "shitsumon.certBody",
    words: shitsumon.words,
  },
  "denwa-adv": { stage: "denwaAdv.certStage", body: "denwaAdv.certBody", words: denwaAdv.words },
  "shitsumon-adv": {
    stage: "shitsumonAdv.certStage",
    body: "shitsumonAdv.certBody",
    words: shitsumonAdv.words,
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
  byoin: { stage: "byoin.certStage", body: "byoin.certBody", words: byoin.words },
  yakusho: { stage: "yakusho.certStage", body: "yakusho.certBody", words: retired.words.yakusho },
  ginko: { stage: "ginko.certStage", body: "ginko.certBody", words: retired.words.ginko },
  gomi: { stage: "gomi.certStage", body: "gomi.certBody", words: gomi.words },
  kyoto: { stage: "kyoto.certStage", body: "kyoto.certBody", words: kyoto.words },
  hanami: { stage: "hanami.certStage", body: "hanami.certBody", words: hanami.words },
  matsuri: { stage: "matsuri.certStage", body: "matsuri.certBody", words: matsuri.words },
  bonenkai: { stage: "bonenkai.certStage", body: "bonenkai.certBody", words: bonenkai.words },
  hatsumode: { stage: "hatsumode.certStage", body: "hatsumode.certBody", words: hatsumode.words },
  nara: { stage: "nara.certStage", body: "nara.certBody", words: nara.words },
  kobe: { stage: "kobe.certStage", body: "kobe.certBody", words: kobe.words },
  nenmatsu: {
    stage: "nenmatsu.certStage",
    body: "nenmatsu.certBody",
    words: retired.words.nenmatsu,
  },
  shucho: { stage: "shucho.certStage", body: "shucho.certBody", words: shucho.words },
  taifu: { stage: "taifu.certStage", body: "taifu.certBody", words: taifu.words },
  bosai: { stage: "bosai.certStage", body: "bosai.certBody", words: bosai.words },
  ems: { stage: "ems.certStage", body: "ems.certBody", words: ems.words },
  yubin: { stage: "yubin.certStage", body: "yubin.certBody", words: yubin.words },
  hyakkin: { stage: "hyakkin.certStage", body: "hyakkin.certBody", words: hyakkin.words },
  hanko: { stage: "hanko.certStage", body: "hanko.certBody", words: hanko.words },
  heya: { stage: "heya.certStage", body: "heya.certBody", words: heya.words },
  kenshin: { stage: "kenshin.certStage", body: "kenshin.certBody", words: kenshin.words },
  keihi: { stage: "keihi.certStage", body: "keihi.certBody", words: keihi.words },
  kyuryo: { stage: "kyuryo.certStage", body: "kyuryo.certBody", words: kyuryo.words },
  kintai: { stage: "kintai.certStage", body: "kintai.certBody", words: retired.words.kintai },
  horenso: { stage: "horenso.certStage", body: "horenso.certBody", words: horenso.words },
  yukyu: { stage: "yukyu.certStage", body: "yukyu.certBody", words: yukyu.words },
  toritsugi: {
    stage: "toritsugi.certStage",
    body: "toritsugi.certBody",
    words: retired.words.toritsugi,
  },
  kaerimichi: {
    stage: "kaerimichi.certStage",
    body: "kaerimichi.certBody",
    words: kaerimichi.words,
  },
  ame: { stage: "ame.certStage", body: "ame.certBody", words: ame.words },
  skillsheet: {
    stage: "skillsheet.certStage",
    body: "skillsheet.certBody",
    words: skillsheet.words,
  },
  "ido-shiru": { stage: "idoShiru.certStage", body: "idoShiru.certBody", words: idoShiru.words },
  hajimete: {
    stage: "hajimete.certStage",
    body: "hajimete.certBody",
    words: hajimete.words,
  },
  "ido-chosa": { stage: "idoChosa.certStage", body: "idoChosa.certBody", words: idoChosa.words },
  shiyosho: {
    stage: "shiyosho.certStage",
    body: "shiyosho.certBody",
    words: shiyosho.words,
  },
  shokudo: {
    stage: "shokudo.certStage",
    body: "shokudo.certBody",
    words: shokudo.words,
  },
  card: {
    stage: "card.certStage",
    body: "card.certBody",
    words: card.words,
  },
  kisha: {
    stage: "kisha.certStage",
    body: "kisha.certBody",
    words: kisha.words,
  },
  "ido-kikaku": {
    stage: "idoKikaku.certStage",
    body: "idoKikaku.certBody",
    words: idoKikaku.words,
  },
  "ido-compe": {
    stage: "idoCompe.certStage",
    body: "idoCompe.certBody",
    words: idoCompe.words,
  },
  "ido-release": {
    stage: "idoRelease.certStage",
    body: "idoRelease.certBody",
    words: idoRelease.words,
  },
};
function certOf(stageId: string) {
  const cert = CERT[stageId] ?? CERT.stage1!;
  // シューティングを しないで 進んだ 人には、した ことだけを 書く
  if (stageId === "junbi" && junbiMarks().length === 0)
    return { ...cert, body: "junbi.certBodyLater" as const };
  return cert;
}

/** パソコンの 準備の 修了証だけに 出す 成績（docs/design/36_パソコンの準備.md §8）。一番 よい 記録。遊んで いなければ 空。 */
function junbiMarks(): { label: UiKey; value: string; big?: true }[] {
  const { best, listen } = useJunbi.getState();
  return [
    ...(best
      ? ([
          { label: "junbi.certGrade", value: best.grade, big: true },
          { label: "junbi.accuracy", value: `${best.accuracy}%` },
          { label: "junbi.speed", value: t("junbi.speedValue", { n: best.speed }) },
          { label: "junbi.meaning", value: `${best.meaningOk} / ${best.meaningAll}` },
          { label: "junbi.combo", value: String(best.maxCombo) },
        ] as const)
      : []),
    ...(listen ? [{ label: "junbi.certListen" as const, value: listen.grade }] : []),
  ];
}

/** 賞状の 紙の すかし（青海波。とても うすい 金色）。 */
const SEIGAIHA = seigaiha("rgba(233,201,122,.28)");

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
  /** 続けて 遊べる 次の ステージ。 */
  next?: { label: string; go: () => void; disabled?: boolean };
  /** 閉じる ボタンの 言葉（修了証の 一覧から 開いた ときは「一覧に もどる」）。 */
  backKey?: UiKey;
}) {
  const profile = useGame((s) => s.profile);
  const progress = useGame((s) => s.stages[stageId]);
  // 自分の 顔は アバターの 顔の 絵（写真は 使わない。tomy さん 2026-12-15）
  const photo = useAvatarPortrait();
  const [saving, setSaving] = useState(false);
  // はんこの 店で 印鑑を 作った 人だけ、修了証に 押せる（docs/design/27_買い物と印鑑.md §5）
  const inkan = useGame((s) => s.inkan);
  const stamped = useGame((s) => s.certInkan?.[stageId]);
  const stampCert = useGame((s) => s.stampCert);
  const [stamping, setStamping] = useState(false);
  const date = dateText(progress?.clearedAt);
  const cert = certOf(stageId);
  const marks = stageId === "junbi" ? junbiMarks() : [];

  const save = async () => {
    setSaving(true);
    try {
      const url = await renderCertificate({
        name: profile.name,
        nickname: profile.nickname,
        photo,
        date,
        stageId,
        inkan: stamped,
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
    "bg-[#dcf0ff] text-[#285a7c]",
    "bg-[#dcf5e6] text-[#226644]",
    "bg-[#fde2ea] text-[#85364e]",
    "bg-[#fef2cb] text-[#7a5414]",
    "bg-[#ece3ff] text-[#553887]",
  ];

  return (
    <div
      className="pop text-ink flex w-full max-w-[810px] flex-col gap-3"
      data-testid="certificate"
    >
      <div
        className="relative w-full overflow-hidden rounded-[var(--r-card)] bg-[#fffdf4] shadow-[var(--lift)] sm:aspect-[1018/734]"
        style={{ backgroundImage: SEIGAIHA, backgroundSize: "56px 28px" }}
      >
        {/* nanobanana 3 の金と桜と紙ふぶきの飾り枠（比率 1018:734 を保ち縦横に引き伸ばさない） */}
        <img
          src={`${BASE}img/ui/cert-frame.webp`}
          alt=""
          className="pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
        />
        <div className="relative z-20 flex h-full flex-col gap-2 px-10 pt-[12%] pb-[9.5%] sm:px-[9.5%]">
          {/* 見本準拠の ヘッダー（NEXMAX IT QUEST ＋ ✦ 修了証 ✦） */}
          <div className="flex flex-col items-center gap-0 text-center">
            <p className="text-[11px] font-black tracking-[0.34em] text-[#b4831a]">
              NEXMAX IT QUEST
            </p>
            <h2 className="text-ink flex items-center gap-3 text-4xl font-black tracking-[0.18em] sm:text-[44px]">
              <span aria-hidden className="text-xl text-[#f0ba3c]">
                ✦
              </span>
              <GlossOff>
                <RubyText text={t("cert.title")} />
              </GlossOff>
              <span aria-hidden className="text-xl text-[#f0ba3c]">
                ✦
              </span>
            </h2>
          </div>

          {/* 見本準拠の 2カラム構成（左：公式ネクマックス丸メダル＋金メダル＋日付 / 右：氏名・ステージ・ことば・3Dボタン） */}
          <div className="grid w-full flex-1 grid-cols-1 items-center gap-x-4 gap-y-2 sm:grid-cols-[9.5rem_1fr_7.5rem]">
            {/* 左列：二重金リングの丸メダル＋金リボンメダル＋日付 */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="grid h-34 w-34 place-items-center overflow-hidden rounded-full border-[4px] border-[#e8c362] bg-[radial-gradient(circle_at_35%_30%,#ffffff_0%,#dff5ff_55%,#dcf7ea_100%)] shadow-[0_8px_18px_rgba(180,132,32,0.2)] ring-[5px] ring-[#fdf5df]">
                {photo ? (
                  <img
                    src={photo}
                    alt=""
                    data-testid="cert-face"
                    className="h-full w-full scale-110 object-contain pt-1"
                  />
                ) : (
                  <img
                    src={`${BASE}img/nexmax/hello.webp`}
                    alt=""
                    className="h-26 w-26 object-contain drop-shadow"
                  />
                )}
              </div>
            </div>

            {/* 右の 列（画面では 3つ目）: 金の メダル・日付・星 */}
            <div className="order-last flex flex-col items-center gap-1.5 sm:col-start-3 sm:row-start-1">
              <img
                src={`${BASE}img/ui/cert-medal.webp`}
                alt=""
                className="h-20 w-auto drop-shadow-[0_4px_6px_rgba(166,116,20,0.26)]"
              />
              <p className="text-cocoa text-sm font-extrabold tracking-widest">{date}</p>
              {progress?.cleared && <StarRating stars={progress.stars ?? 5} testid="cert-stars" />}
            </div>

            {/* 右列：氏名・ステージ・本文・きょうのことば（枠なしやわらかパステルタグ）・3Dボタン */}
            <div className="contents">
              <div className="flex min-w-0 flex-col gap-1 text-center sm:col-start-2 sm:row-start-1">
                <p className="text-cocoa text-sm leading-relaxed font-extrabold">
                  <GlossOff>
                    <RubyText text={t("cert.company")} />
                  </GlossOff>
                </p>
                <div className="flex items-center justify-center gap-3">
                  <p className="min-w-0 border-b-2 border-[#e8c362] px-4 text-3xl leading-snug font-black tracking-wide sm:text-[34px]">
                    {profile.name}
                  </p>
                  {stamped && <InkanMark spec={stamped} size={50} testid="cert-inkan-mark" />}
                </div>
                <p className="pt-1 text-lg leading-relaxed font-black text-[var(--c-teal)]">
                  <GlossOff>
                    <RubyText text={t(cert.stage)} />
                  </GlossOff>
                </p>
                <p className="text-cocoa text-sm leading-[1.8] font-bold">
                  <RubyText text={t(cert.body)} />
                </p>
                {marks.length > 0 && (
                  <dl className="flex flex-wrap justify-center gap-1.5" data-testid="cert-marks">
                    {marks.map((m) => (
                      <div
                        key={m.label}
                        className={`rounded-[0.8rem] px-3 pt-1 pb-0.5 ${m.big ? "bg-[#ffe38a] text-[#5a3b00]" : "bg-[#e3f2f7] text-[#1d4a5c]"}`}
                      >
                        <dt className="text-xs leading-[1.7] font-extrabold">
                          <RubyText text={t(m.label)} />
                        </dt>
                        <dd className="text-lg leading-[1.5] font-black">
                          <RubyText text={m.value} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div className="rounded-[var(--r-box)] bg-[#f7efe0]/85 px-4 pt-2.5 pb-2 text-center sm:col-span-3">
                <p className="mb-1 text-xs font-extrabold tracking-wider text-[#8a5f10]">
                  <RubyText text={t("cert.words")} />
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {cert.words.map((w, idx) => (
                    <span
                      key={w.word}
                      className={`inline-flex items-baseline gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold sm:text-[12.5px] ${chipTones[idx % chipTones.length]}`}
                    >
                      <RubyText text={w.word} />
                      <span className="text-[11px] font-bold opacity-75">({w.en})</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ボタンは 賞状の 外（下）に 置く */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {inkan && !stamped && (
          <button
            type="button"
            className="btn btn-sub px-5 pt-2.5 pb-1.5 text-base leading-snug"
            onClick={() => setStamping(true)}
            data-testid="cert-inkan"
          >
            <BtnIcon name="stamp" />
            <RubyText text={t("inkan.certButton")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-sub px-5 pt-2.5 pb-1.5 text-base leading-snug"
          onClick={() => void save()}
          disabled={saving}
        >
          <RubyText text={t("cert.save")} />
        </button>
        <button
          type="button"
          className={`btn ${next ? "btn-sub" : "btn-primary"} px-5 pt-2.5 pb-1.5 text-base leading-snug`}
          onClick={onClose}
          data-testid="cert-close"
        >
          <RubyText text={t(backKey)} />
        </button>
        {next && (
          <button
            type="button"
            className="btn btn-primary px-5 pt-2.5 pb-1.5 text-base leading-snug"
            onClick={next.go}
            disabled={next.disabled}
            data-testid="cert-next"
          >
            <RubyText text={next.label} />
          </button>
        )}
      </div>
      {stamping &&
        inkan &&
        createPortal(
          <div
            className="veil fixed inset-0 z-[90] grid place-items-center overflow-y-auto p-3"
            role="dialog"
            aria-modal="true"
            data-testid="cert-inkan-dialog"
          >
            <div className="text-ink w-full max-w-2xl rounded-[var(--r-card)] border-4 border-white bg-[var(--paper)] p-5 shadow-[var(--lift)]">
              <InkanOsu
                spec={inkan}
                onDone={() => {
                  stampCert(stageId);
                  setStamping(false);
                }}
                other={{ key: "inkan.cancel", go: () => setStamping(false) }}
              >
                <p className="border-b-2 border-[#e8c362] pb-1 text-lg font-extrabold">
                  <RubyText text={t("cert.title")} />
                </p>
                <p className="mt-2 font-extrabold text-[#1d6478]">
                  <RubyText text={t(cert.stage)} />
                </p>
                <p className="mt-1 text-xl font-black break-words">{profile.name}</p>
              </InkanOsu>
            </div>
          </div>,
          document.body,
        )}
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
  inkan?: InkanSpec;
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
  await ensureFont(texts.join("") + (o.inkan?.text ?? ""));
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
    // アバターの 顔の 絵は うしろが すきとおって いるので、パステルの 色を しく
    ctx.fillStyle = "#e4f4ff";
    ctx.fillRect(120, 300, 260, 260);
    ctx.drawImage(photo, 120, 300, 260, 260);
    ctx.restore();
  }
  drawRuby(ctx, t("cert.company"), 440, 360, { size: 34, color: "#4a5a7a", rubyColor: ruby });
  ctx.font = "900 72px sans-serif";
  ctx.fillStyle = ink;
  ctx.fillText(o.name, 440, 450);
  if (o.inkan)
    drawInkan(ctx, o.inkan, Math.min(W - 130, 440 + ctx.measureText(o.name).width + 90), 425, 58);
  drawRuby(ctx, t(cert.stage), 440, 530, { size: 40, color: "#0a6bd6", rubyColor: ruby });
  drawRuby(ctx, t(cert.body), 120, 650, { size: 38, color: ink, rubyColor: ruby });
  if (o.stageId === "junbi") {
    const line = junbiMarks()
      .map((m) => `${t(m.label)} ${m.value}`)
      .join("　");
    drawRuby(ctx, line, 440, 590, { size: 27, color: "#7a5414", rubyColor: ruby });
  }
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
