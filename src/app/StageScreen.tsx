import { useGLTF, useTexture } from "@react-three/drei";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import stage1Json from "@content/stages/stage1.json";
import stage2Json from "@content/stages/stage2.json";
import stage3Json from "@content/stages/stage3.json";
import lunchJson from "@content/stages/lunch.json";
import lunch2Json from "@content/stages/lunch2.json";
import nomikaiJson from "@content/stages/nomikai.json";
import nomikaiAdvJson from "@content/stages/nomikai-adv.json";
import konbiniJson from "@content/stages/konbini.json";
import supermarketJson from "@content/stages/supermarket.json";
import kusuriJson from "@content/stages/kusuri.json";
import yakushoJson from "@content/stages/yakusho.json";
import ginkoJson from "@content/stages/ginko.json";
import hyakkinJson from "@content/stages/hyakkin.json";
import hankoJson from "@content/stages/hanko.json";
import gomiJson from "@content/stages/gomi.json";
import kobeJson from "@content/stages/kobe.json";
import kyotoJson from "@content/stages/kyoto.json";
import naraJson from "@content/stages/nara.json";
import hanamiJson from "@content/stages/hanami.json";
import matsuriJson from "@content/stages/matsuri.json";
import bonenkaiJson from "@content/stages/bonenkai.json";
import hatsumodeJson from "@content/stages/hatsumode.json";
import byoinJson from "@content/stages/byoin.json";
import bosaiJson from "@content/stages/bosai.json";
import taifuJson from "@content/stages/taifu.json";
import shuchoJson from "@content/stages/shucho.json";
import nenmatsuJson from "@content/stages/nenmatsu.json";
import yubinJson from "@content/stages/yubin.json";
import emsJson from "@content/stages/ems.json";
import skillsheetJson from "@content/stages/skillsheet.json";
import hajimeteJson from "@content/stages/hajimete.json";
import shiyoshoJson from "@content/stages/shiyosho.json";
import shokudoJson from "@content/stages/shokudo.json";
import cardJson from "@content/stages/card.json";
import kishaJson from "@content/stages/kisha.json";
import kyuryoJson from "@content/stages/kyuryo.json";
import keihiJson from "@content/stages/keihi.json";
import kenshinJson from "@content/stages/kenshin.json";
import heyaJson from "@content/stages/heya.json";
import kintaiJson from "@content/stages/kintai.json";
import horensoJson from "@content/stages/horenso.json";
import yukyuJson from "@content/stages/yukyu.json";
import toritsugiJson from "@content/stages/toritsugi.json";
import kaerimichiJson from "@content/stages/kaerimichi.json";
import ameJson from "@content/stages/ame.json";
import lunchAdvJson from "@content/stages/lunch-adv.json";
import shogaiJson from "@content/stages/shogai.json";
import nippoJson from "@content/stages/nippo.json";
import reviewJson from "@content/stages/review.json";
import denwaJson from "@content/stages/denwa.json";
import shitsumonJson from "@content/stages/shitsumon.json";
import iraiJson from "@content/stages/irai.json";
import ticketJson from "@content/stages/ticket.json";
import mailJson from "@content/stages/mail.json";
import securityJson from "@content/stages/security.json";
import security2Json from "@content/stages/security2.json";
import denwaAdvJson from "@content/stages/denwa-adv.json";
import shitsumonAdvJson from "@content/stages/shitsumon-adv.json";
import stage3AdvJson from "@content/stages/stage3-adv.json";
import idoShiruJson from "@content/stages/ido-shiru.json";
import aobaSeiriJson from "@content/stages/aoba-seiri.json";
import aobaMiseruJson from "@content/stages/aoba-miseru.json";
import aobaUchiawaseJson from "@content/stages/aoba-uchiawase.json";
import aobaKokaiJson from "@content/stages/aoba-kokai.json";
import ticket2Json from "@content/stages/ticket2.json";
import mittsuJson from "@content/stages/mittsu.json";
import idoChosaJson from "@content/stages/ido-chosa.json";
import sekkeiJson from "@content/stages/sekkei.json";
import testJson from "@content/stages/test.json";
import idoKikakuJson from "@content/stages/ido-kikaku.json";
import idoCompeJson from "@content/stages/ido-compe.json";
import idoReleaseJson from "@content/stages/ido-release.json";
import mitsumoriJson from "@content/stages/mitsumori.json";
import youkenJson from "@content/stages/youken.json";
import type { StageFile } from "@/content/schema";
import { isStageHidden } from "@/app/stage-order";
import { useAppSettings } from "@/lib/app-settings";
import { useAuth } from "@/lib/auth";
import { isDevTools, isSupabaseConfigured } from "@/lib/env";
import { t } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { playActions, probes, usePlay } from "@/stages/play-store";
import { StageRunner } from "@/stages/runner";
import * as THREE from "three";
import { player } from "@/three/player";
import { liveCamera } from "@/three/CameraRig";
import { useLayout } from "@/three/layout";
import { World } from "@/three/World";
import { visibleBashoTags } from "@/three/WhySpot";
import { Hud } from "@/ui/hud/Hud";
import { QualityCard } from "@/ui/hud/QualityCard";
import { RubyText } from "@/ui/RubyText";
import { LoadingCover } from "@/ui/LoadingCover";
import { SceneLoadBoundary, SceneLoadRecovery } from "@/app/SceneLoadBoundary";

const STAGES: Record<string, StageFile> = {
  stage1: stage1Json as StageFile,
  stage2: stage2Json as StageFile,
  stage3: stage3Json as StageFile,
  lunch: lunchJson as StageFile,
  lunch2: lunch2Json as StageFile,
  "lunch-adv": lunchAdvJson as StageFile,
  nomikai: nomikaiJson as StageFile,
  "nomikai-adv": nomikaiAdvJson as StageFile,
  konbini: konbiniJson as StageFile,
  supermarket: supermarketJson as StageFile,
  kusuri: kusuriJson as StageFile,
  byoin: byoinJson as StageFile,
  yakusho: yakushoJson as StageFile,
  ginko: ginkoJson as StageFile,
  hyakkin: hyakkinJson as StageFile,
  hanko: hankoJson as StageFile,
  gomi: gomiJson as StageFile,
  kyoto: kyotoJson as StageFile,
  nara: naraJson as StageFile,
  hanami: hanamiJson as StageFile,
  matsuri: matsuriJson as StageFile,
  bonenkai: bonenkaiJson as StageFile,
  hatsumode: hatsumodeJson as StageFile,
  kobe: kobeJson as StageFile,
  bosai: bosaiJson as StageFile,
  taifu: taifuJson as StageFile,
  shucho: shuchoJson as StageFile,
  nenmatsu: nenmatsuJson as StageFile,
  yubin: yubinJson as StageFile,
  ems: emsJson as StageFile,
  skillsheet: skillsheetJson as StageFile,
  "ido-shiru": idoShiruJson as StageFile,
  hajimete: hajimeteJson as StageFile,
  "ido-chosa": idoChosaJson as StageFile,
  shiyosho: shiyoshoJson as StageFile,
  shokudo: shokudoJson as StageFile,
  card: cardJson as StageFile,
  kisha: kishaJson as StageFile,
  "ido-kikaku": idoKikakuJson as StageFile,
  "ido-compe": idoCompeJson as StageFile,
  "ido-release": idoReleaseJson as StageFile,
  kyuryo: kyuryoJson as StageFile,
  keihi: keihiJson as StageFile,
  kenshin: kenshinJson as StageFile,
  heya: heyaJson as StageFile,
  kintai: kintaiJson as StageFile,
  horenso: horensoJson as StageFile,
  yukyu: yukyuJson as StageFile,
  toritsugi: toritsugiJson as StageFile,
  kaerimichi: kaerimichiJson as StageFile,
  ame: ameJson as StageFile,
  shogai: shogaiJson as StageFile,
  nippo: nippoJson as StageFile,
  review: reviewJson as StageFile,
  denwa: denwaJson as StageFile,
  shitsumon: shitsumonJson as StageFile,
  irai: iraiJson as StageFile,
  ticket: ticketJson as StageFile,
  mail: mailJson as StageFile,
  security: securityJson as StageFile,
  security2: security2Json as StageFile,
  "denwa-adv": denwaAdvJson as StageFile,
  "shitsumon-adv": shitsumonAdvJson as StageFile,
  "stage3-adv": stage3AdvJson as StageFile,
  "aoba-seiri": aobaSeiriJson as StageFile,
  "aoba-miseru": aobaMiseruJson as StageFile,
  "aoba-uchiawase": aobaUchiawaseJson as StageFile,
  "aoba-kokai": aobaKokaiJson as StageFile,
  ticket2: ticket2Json as StageFile,
  mittsu: mittsuJson as StageFile,
  sekkei: sekkeiJson as StageFile,
  test: testJson as StageFile,
  youken: youkenJson as StageFile,
  mitsumori: mitsumoriJson as StageFile,
};

/** The loader caches rejections as well as results. Leave unrelated assets in cache. */
function clearFailedSceneAsset(error: Error) {
  const asset = /^Could not load (.+?):\s/.exec(error.message)?.[1];
  if (!asset) return;
  try {
    const url = new URL(asset, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (/\.(?:glb|gltf)$/i.test(url.pathname)) useGLTF.clear(asset);
    else if (/\.(?:png|jpe?g|webp|avif)$/i.test(url.pathname)) useTexture.clear(asset);
  } catch {
    // The rest of the stage must remain usable even when a failing URL isn't recognized.
  }
}

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * ステージの画面。3D（World）と、その上に重ねる表示（Hud）。台本は StageRunner が進める。
 * ?from=<場面> でその場面から始める（つづきから・章から・テスト）。?fast=1 で待ち時間を縮める（テスト用）。
 */
export default function StageScreen({ stageId }: { stageId: string }) {
  const stage = STAGES[stageId];
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const from = params.get("from") ?? undefined;
  const fast = isDevTools && params.get("fast") === "1";
  // 先生が 隠した ステージ（05_先生の画面.md §15）。住所を 知って いても 入れない（管理者は 中を 見られる）
  const isAdmin = useAuth((s) => s.isAdmin);
  const openUntil = useAppSettings((s) => s.openUntil);
  const hidden = !isAdmin && !fast && isStageHidden(openUntil, stageId);
  useEffect(() => {
    if (!hidden) return;
    // 設定を まだ 読んで いない ときは 少し 待つ（先生が「表示」に した ステージを、開き直した 人から 閉じない）
    const id = window.setTimeout(
      () => navigate("/stages", { replace: true }),
      openUntil === null && isSupabaseConfigured ? 3000 : 0,
    );
    return () => window.clearTimeout(id);
  }, [hidden, openUntil, navigate]);
  const [gl] = useState(webglOk);
  // 修了証から次の仕事へ・体験を飛ばすときは、同じ Canvas のまま sceneKey が 1 に戻る。
  const [drawn, setDrawn] = useState<string | null>(null);
  const route = JSON.stringify([stageId, from, fast]);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<{ route: string; cause: Error } | null>(null);
  const currentError = error?.route === route ? error.cause : null;
  const locked = usePlay((s) => Boolean(s.lock));
  const frame = usePlay((s) =>
    s.stageId === stageId && s.scene
      ? JSON.stringify([stageId, from, fast, s.scene, s.sceneKey])
      : null,
  );

  useEffect(() => {
    if (!stage || !gl || hidden) return;
    const runner = new StageRunner({ stage, startSection: from, fast });
    void runner.run();
    return () => runner.stop();
  }, [stage, from, fast, gl, hidden]);

  // テストと開発のための道具（ブラウザの自動操作から、クリックの代わりに合図を送る）
  useEffect(() => {
    if (!isDevTools && !fast) return;
    const w = window as unknown as Record<string, unknown>;
    w.__quest = {
      emit: (name: string, payload?: unknown) => questEvents.emit(name, payload),
      play: () => usePlay.getState(),
      /** 3D の 中の 物が 出して いる 物（カレンダーの 日・目覚ましの 時刻。src/stages/play-store.ts の probes）。 */
      probes: () => ({ ...probes }),
      layout: () => useLayout.getState(),
      player,
      /** いま 出て いる 町の 場所の 札（WhySpot）。 */
      bashoTags: () => [...visibleBashoTags].sort(),
      /** 3D の位置 → 画面の位置（px）。テストで目印をクリックするのに使う。 */
      project: (x: number, y: number, z: number) => {
        const cam = liveCamera.current;
        const el = document.querySelector("[data-testid=world] canvas");
        if (!cam || !el) return null;
        const v = new THREE.Vector3(x, y, z).project(cam);
        const r = el.getBoundingClientRect();
        return {
          x: r.left + ((v.x + 1) / 2) * r.width,
          y: r.top + ((1 - v.y) / 2) * r.height,
          z: v.z,
        };
      },
      ...playActions,
    };
    return () => {
      delete w.__quest;
    };
  }, [fast]);

  if (!stage || hidden) return null;
  if (!gl) {
    return (
      <main className="grid h-full place-items-center p-6 text-center text-xl font-bold">
        <RubyText text={t("webgl.error")} />
      </main>
    );
  }
  return (
    <main className="relative h-full w-full overflow-hidden bg-[#dff3fa]">
      <SceneLoadBoundary
        key={JSON.stringify([route, attempt])}
        onFailure={(cause) => setError({ route, cause })}
      >
        <World pendingFrame={frame === drawn ? null : frame} onReady={setDrawn} />
      </SceneLoadBoundary>
      <div className="contents" inert={!!currentError && !locked}>
        <Hud />
      </div>
      {!currentError && <QualityCard />}
      {!locked &&
        (currentError ? (
          <SceneLoadRecovery
            onRetry={() => {
              clearFailedSceneAsset(currentError);
              setDrawn(null);
              setError(null);
              setAttempt((n) => n + 1);
            }}
            onExit={() => navigate("/stages")}
          />
        ) : (
          <LoadingCover pending={!frame || frame !== drawn} />
        ))}
    </main>
  );
}
