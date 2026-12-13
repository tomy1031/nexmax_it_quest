import { useFrame } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import { usePlay, type Line } from "@/stages/play-store";
import type { Shot, V3 } from "@/three/layout";

/**
 * カメラが ゆっくり 動く 演出（ビルを 見上げる・窓の 外を 見る）。
 * カメラは 台本の focus（アップ）と 同じ しくみで 動かす: 場面の shots に 動く アップを 1つ 置き、その 位置を 毎フレーム 書きかえる
 * （CameraRig が 毎フレーム shots を 読んで、なめらかに 追う）。
 *
 * 動き おわったら、その ときに 出て いる セリフが 次へ 進むまで 待ってから、ふつうの カメラに もどす（focus を null）。
 * 台本が とちゅうで 別の アップに した ときは、何も しないで やめる。
 * アップの 間は 自分が 歩けない ので、もどし わすれが ない ように、長くても HOLD_MAX 秒で もどす。
 */

export interface CineKey {
  /** はじめからの 秒。 */
  t: number;
  pos: V3;
  look: V3;
  fov?: number;
}

const HOLD_MAX = 14;

function smooth(k: number): number {
  return k * k * (3 - 2 * k);
}

/** keys の 時刻 t の カメラを shot に 書く。 */
export function writeShot(shot: Shot, keys: CineKey[], t: number): void {
  const last = keys[keys.length - 1]!;
  let a = keys[0]!;
  let b = last;
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (t >= keys[i]!.t && t <= keys[i + 1]!.t) {
      a = keys[i]!;
      b = keys[i + 1]!;
      break;
    }
  }
  if (t >= last.t) a = b = last;
  const span = b.t - a.t;
  const k = span > 0 ? smooth(Math.min(1, Math.max(0, (t - a.t) / span))) : 1;
  for (let i = 0; i < 3; i += 1) {
    shot.pos[i] = a.pos[i]! + (b.pos[i]! - a.pos[i]!) * k;
    shot.look[i] = a.look[i]! + (b.look[i]! - a.look[i]!) * k;
  }
  const fa = a.fov ?? 55;
  const fb = b.fov ?? 55;
  shot.fov = fa + (fb - fa) * k;
}

/** 動く アップの 形（はじめの 位置）。場面の shots に 入れる。 */
export function cineShot(keys: CineKey[]): Shot {
  const k = keys[0]!;
  return { pos: [...k.pos], look: [...k.look], fov: k.fov ?? 55 };
}

/**
 * 演出を 動かす 部品の 中身。play(name, keys) で 始める。
 * name は shots の 名前（その shot を 書きかえる）。
 */
export function useCinematic(shots: Record<string, Shot>) {
  const run = useRef<{
    name: string;
    keys: CineKey[];
    t: number;
    holding: boolean;
    held: number;
    line: Line | null;
  } | null>(null);

  useFrame((_, rawDt) => {
    const r = run.current;
    if (!r) return;
    const play = usePlay.getState();
    // 台本が ほかの アップに した・アップを やめた
    if (play.focus !== r.name) {
      run.current = null;
      return;
    }
    const shot = shots[r.name];
    if (!shot) return;
    const dt = Math.min(rawDt, 0.05);
    r.t += dt;
    writeShot(shot, r.keys, r.t);
    const end = r.keys[r.keys.length - 1]!.t;
    if (r.t < end) return;
    if (!r.holding) {
      r.holding = true;
      r.line = play.line;
    }
    r.held += dt;
    // 動き おわった ときの セリフが 次へ 進んだら（または セリフが 無ければ）、ふつうの カメラに もどす
    if (play.line !== r.line || !r.line || r.held > HOLD_MAX) {
      run.current = null;
      usePlay.setState({ focus: null });
    }
  });

  return useCallback(
    (name: string, keys: CineKey[]) => {
      const shot = shots[name];
      if (!shot) return;
      writeShot(shot, keys, 0);
      run.current = { name, keys, t: 0, holding: false, held: 0, line: null };
      usePlay.setState({ focus: name });
    },
    [shots],
  );
}
